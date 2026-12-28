const bedrock = require('bedrock-protocol')
const path = require('path')
const { EventEmitter } = require('events')
const C = require('./config')
const cheats = require('./cheats')

const SKIP_UP = new Set(['login', 'client_to_server_handshake', 'request_network_settings', 'network_settings'])
const SKIP_DOWN = new Set(['login', 'play_status', 'network_settings', 'request_network_settings'])

class Session extends EventEmitter {
  constructor (opts) {
    super()
    this.opts = opts
    this.state = {
      pos: null,
      lastClientPos: null,
      rot: { yaw: 0, pitch: 0 },
      entities: new Map(),
      flags: {},
      breaks: [],
      seen: new Set(),
      buffer: null,
      ejected: false,
      reach: 6,
      hitbox: { axis: 'w', value: 1 },
      speed: 1,
      cps: 10,
      spamMsg: '',
      lastSpam: 0,
      lastClick: 0,
      startBreak: 0,
      stopBreak: 2,
      flyY: null,
      jetY: null,
      lastAuth: null,
      off: { x: 0, z: 0 },
      nudged: false,
      dropMove: false,
      invOpen: false,
      runtimeId: 0
    }
    this.up = null
    this.down = null
    this.player = null
    this.timer = null
  }

  say (msg) { this.popup(msg); this.log(msg.replace(/§./g, '')) }

  popup (msg) {
    if (!this.player) return
    this.player.queue('text', {
      type: 'popup', needs_translation: false, source_name: '',
      message: msg, parameters: [], xuid: '', platform_chat_id: '', filtered_message: ''
    })
  }

  log (msg) { this.emit('log', msg) }

  chat (msg) {
    if (!this.up) return
    this.up.queue('text', {
      type: 'chat', needs_translation: false, source_name: this.opts.account.name,
      message: msg, parameters: [], xuid: '', platform_chat_id: '', filtered_message: ''
    })
  }

  effect (id, amp, add) {
    if (!this.player) return
    this.player.queue('mob_effect', {
      runtime_entity_id: this.state.runtimeId || 1,
      event_id: add ? 'add' : 'remove',
      effect_id: id, amplifier: amp, particles: false,
      duration: add ? 999999 : 0, tick: 0
    })
  }

  send (name, data) {
    if (!this.up) return
    this.up.queue(name, data)
  }

  flush () {
    if (!this.state.buffer) return
    for (const [n, d] of this.state.buffer) this.up.queue(n, d)
    this.state.buffer = null
  }

  resetOffset () {
    this.state.off.x = 0
    this.state.off.z = 0
  }

  nudge (target, extra) {
    if (extra <= 0 || !this.state.pos || !this.state.lastAuth) return
    const p = this.state.pos
    const dx = target.x - p.x
    const dy = target.y - p.y
    const dz = target.z - p.z
    const dist = Math.hypot(dx, dy, dz)
    if (dist <= C.BASE_REACH) return
    const k = Math.min((dist - C.BASE_REACH + 0.4) / dist, 0.9)
    this.sendMove({ x: p.x + dx * k, y: p.y + dy * k, z: p.z + dz * k }, Number(this.state.lastAuth.tick))
    this.state.nudged = true
  }

  sendMove (pos, tick) {
    const t = structuredClone(this.state.lastAuth)
    t.tick = tick
    t.position = pos
    t.delta = { x: 0, y: 0, z: 0 }
    this.send('player_auth_input', t)
  }

  breakBlock (b) {
    if (!this.state.lastAuth) return
    const id = this.state.runtimeId || 1
    this.send('player_action', {
      runtime_entity_id: id, action: this.state.startBreak,
      position: b, result_position: b, face: 1
    })
    this.send('player_action', {
      runtime_entity_id: id, action: this.state.stopBreak,
      position: b, result_position: b, face: 1
    })
  }

  onClient (name, data) {
    const s = this.state
    if (name === 'player_auth_input') {
      s.lastAuth = data
      if (data.position) {
        if (s.lastClientPos) {
          const jump = Math.hypot(
            data.position.x - s.lastClientPos.x,
            data.position.y - s.lastClientPos.y,
            data.position.z - s.lastClientPos.z
          )
          if (jump > 8) this.resetOffset()
        }
        s.lastClientPos = { ...data.position }
        s.pos = { ...data.position }
      }
      s.rot = { yaw: data.yaw, pitch: data.pitch }
      if (data.block_action && data.block_action.action !== undefined) s.startBreak = Number(data.block_action.action)
      this.movement(data)
    } else if (name === 'move_player') {
      if (data.position) {
        s.pos = { ...data.position }
        s.lastClientPos = { ...data.position }
      }
      s.rot = { yaw: data.yaw, pitch: data.pitch }
    } else if (name === 'player_action') {
      if (data.runtime_entity_id) s.runtimeId = data.runtime_entity_id
    } else if (name === 'interact') {
      s.runtimeId = s.runtimeId || data.runtime_entity_id
    } else if (name === 'add_player' || name === 'add_entity') {
      if (data.position) s.entities.set(String(data.runtime_id ?? data.entity_id), { ...data.position })
    } else if (name === 'move_entity') {
      const e = s.entities.get(String(data.runtime_id))
      if (e && data.position) {
        e.x += data.position.x; e.y += data.position.y; e.z += data.position.z
      }
    } else if (name === 'remove_entity') {
      s.entities.delete(String(data.entity_id ?? data.runtime_id))
    }
  }

  movement (data) {
    const s = this.state
    if (!data.position) return
    const inp = data.input_data || {}
    const up = inp.jumping === true || data.pitch > 35
    const down = inp.sneaking === true || data.pitch < -35

    if (s.flags.fly && s.flyY !== null) {
      if (up) s.flyY += 0.32
      if (down) s.flyY -= 0.32
      data.position.y = s.flyY + Math.sin(Date.now() / 420) * 0.04
      data.delta = { ...data.delta, y: 0 }
      data.on_ground = false
      data.vertical_collision = false
    }

    if (s.flags.jetpack && s.jetY !== null) {
      s.jetY += down ? -0.28 : 0.4
      data.position.y = s.jetY
      data.delta = { ...data.delta, y: down ? -0.28 : 0.4 }
      data.on_ground = false
      data.vertical_collision = false
    }

    if (!s.flags.jetpack) s.jetY = data.position.y

    const mult = s.flags.phase ? Math.max(s.speed, 3.6) : s.speed
    const dx = data.delta ? data.delta.x : 0
    const dz = data.delta ? data.delta.z : 0

    if (Math.hypot(dx, dz) < 0.004) {
      s.off.x *= 0.55
      s.off.z *= 0.55
      if (Math.abs(s.off.x) < 0.03) s.off.x = 0
      if (Math.abs(s.off.z) < 0.03) s.off.z = 0
    } else if (mult > 1) {
      s.off.x += dx * (mult - 1)
      s.off.z += dz * (mult - 1)
    }

    data.position.x += s.off.x
    data.position.z += s.off.z

    if (Math.abs(s.off.x) > 30 || Math.abs(s.off.z) > 30) this.resetOffset()
    if (s.nudged) {
      data.tick = Number(data.tick) + 1
      s.nudged = false
    }
  }

  async start () {
    this.up = bedrock.createClient({
      host: this.opts.host,
      port: this.opts.port,
      version: C.VERSION,
      raknetBackend: 'jsp-raknet',
      username: this.opts.account.id,
      authTitle: 'MinecraftNintendoSwitch',
      profilesFolder: this.opts.profilesDir,
      connectTimeout: 25000,
      onMsaCode: d => this.emit('msa', d)
    })

    this.up.on('error', e => this.emit('error', e.message))
    this.up.on('kick', p => this.emit('error', 'kick: ' + (p.message || '')))
    this.up.on('packet', (data, meta) => {
      if (!this.player) return
      const n = meta.name
      if (SKIP_DOWN.has(n)) return
      if (n === 'start_game' && data.runtime_entity_id) this.state.runtimeId = data.runtime_entity_id
      if (n === 'container_open') this.state.invOpen = true
      if (n === 'container_close') this.state.invOpen = false
      if (n === 'move_player' && this.state.dropMove) {
        this.state.dropMove = false
        return
      }
      cheats.onServer(this, n, data)
      this.player.queue(n, data)
    })

    this.down = bedrock.createServer({
      host: '0.0.0.0',
      port: C.PORT_LOCAL,
      version: C.VERSION,
      raknetBackend: 'jsp-raknet',
      offline: true,
      maxPlayers: 1
    })

    this.down.on('connect', player => {
      this.player = player
      player.on('packet', (data, meta) => {
        const n = meta.name
        if (SKIP_UP.has(n)) return
        const copy = structuredClone(data)
        this.onClient(n, copy)
        if (!cheats.onClient(this, n, copy)) return
        if (this.state.buffer) {
          if (this.state.buffer.length < 4000) this.state.buffer.push([n, copy])
          return
        }
        this.up.queue(n, copy)
      })
    })

    this.timer = setInterval(() => {
      cheats.tick(this)
      if (this.state.breaks.length) {
        for (const b of this.state.breaks.splice(0, 10)) this.breakBlock(b)
      }
    }, 50)

    this.emit('ready')
  }

  stop () {
    clearInterval(this.timer)
    this.timer = null
    try { this.player && this.player.close() } catch (e) {}
    try { this.down && this.down.close() } catch (e) {}
    try { this.up && this.up.disconnect('deconnecte') } catch (e) {}
    this.player = null
    this.up = null
    this.down = null
  }
}

module.exports = Session
