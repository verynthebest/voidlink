const C = require('../config')

function num (v) { return parseFloat(String(v || '').replace(',', '.')) }

function toggle (ctx, flag, label, on, off) {
  const s = ctx.state.flags
  s[flag] = !s[flag]
  if (s[flag] && on) on(ctx)
  if (!s[flag] && off) off(ctx)
  ctx.say(label + ' ' + (s[flag] ? '§aon' : '§coff'))
}

function level (ctx, raw, max) {
  const v = parseInt(raw, 10)
  if (!v || v < 1 || v > max) { ctx.say('§c1 a ' + max); return null }
  return v
}

module.exports = {
  reach: {
    id: 'reach',
    usage: '<blocs>',
    run (ctx, a) {
      const v = num(a[0])
      if (!(v >= 1 && v <= 20)) return ctx.say('§c.reach <1-20>')
      ctx.state.reach = v
      ctx.say('reach §f' + v + ' §7blocs')
    },
    client (ctx, name, data) {
      if (name === 'player_action' && data.position) ctx.nudge(data.position, ctx.state.reach - C.BASE_REACH)
      else if (name === 'interact' && data.position) ctx.nudge(data.position, ctx.state.reach - C.BASE_REACH)
    }
  },

  hitbox: {
    id: 'hitbox',
    usage: '<w|h> <0.1-10>',
    run (ctx, a) {
      const axis = String(a[0] || '').toLowerCase()
      if (axis !== 'w' && axis !== 'h') return ctx.say('§c.hitbox <w|h> <0.1-10>')
      const v = num(a[1])
      if (!(v >= 0.1 && v <= 10)) return ctx.say('§c0.1 a 10 max')
      ctx.state.hitbox = { axis, value: v }
      ctx.say('hitbox §f' + axis + ' x' + v)
    },
    client (ctx, name, data) {
      if (name !== 'interact' || Number(data.action_id) !== 2) return
      const e = ctx.state.entities.get(String(data.target_entity_id))
      if (e) ctx.nudge(e, (ctx.state.hitbox.value - 1) * 1.6)
    }
  },

  fly: {
    id: 'fly',
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'fly', 'fly',
        c => { c.state.flyY = c.state.pos ? c.state.pos.y : 64 },
        c => { c.state.flyY = null })
    }
  },

  jetpack: {
    id: 'jetpack',
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'jetpack', 'jetpack',
        c => { c.state.jetY = c.state.pos ? c.state.pos.y : 64 },
        c => { c.state.jetY = null })
    }
  },

  speed: {
    id: 'speed',
    usage: '<on|off> <1-10>',
    run (ctx, a) {
      const lvl = level(ctx, a[1], 10)
      if (!lvl) return
      ctx.state.speed = 1 + (lvl - 1) * 0.34
      toggle(ctx, 'speed', 'speed x' + lvl, null, c => { c.state.speed = 1 })
    }
  },

  phase: {
    id: 'phase',
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'phase', 'phase')
    },
    server (ctx, name, data) {
      if (!ctx.state.flags.phase || name !== 'move_player' || !ctx.state.pos || !data.position) return
      const d = Math.hypot(data.position.x - ctx.state.pos.x, data.position.y - ctx.state.pos.y, data.position.z - ctx.state.pos.z)
      if (d < 5) ctx.state.dropMove = true
    }
  },

  nv: {
    id: 'nv',
    aliases: ['nightvision'],
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'nv', 'nightvision',
        c => c.effect(16, 0, true),
        c => c.effect(16, 0, false))
    }
  },

  haste: {
    id: 'haste',
    usage: '<on|off> <1-10>',
    run (ctx, a) {
      const lvl = level(ctx, a[1], 10)
      if (!lvl) return
      ctx.state.haste = lvl - 1
      toggle(ctx, 'haste', 'haste ' + lvl,
        c => c.effect(3, c.state.haste, true),
        c => c.effect(3, 0, false))
    }
  },

  nuke: {
    id: 'nuke',
    usage: '<1-5>',
    run (ctx, a) {
      const lvl = level(ctx, a[0], 5)
      if (!lvl) return
      if (!ctx.state.pos) return ctx.say('§cposition inconnue')
      const size = 3 + (lvl - 1) * 2
      const half = (size - 1) / 2
      const p = ctx.state.pos
      const ox = Math.round(p.x)
      const oy = Math.round(p.y)
      const oz = Math.round(p.z)
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -half; dx <= half; dx++) {
          for (let dz = -half; dz <= half; dz++) {
            ctx.state.breaks.push({ x: ox + dx, y: oy + dy, z: oz + dz })
            n++
          }
        }
      }
      ctx.say('nuke §f' + lvl + ' §7(' + n + ' blocs)')
    }
  },

  instantbreak: {
    id: 'instantbreak',
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'instantbreak', 'instantbreak')
    },
    client (ctx, name, data) {
      if (!ctx.state.flags.instantbreak || name !== 'player_action') return
      if (Number(data.action) !== ctx.state.startBreak) return
      ctx.send('player_action', {
        runtime_entity_id: data.runtime_entity_id,
        action: ctx.state.stopBreak,
        position: data.position,
        result_position: data.position,
        face: data.face
      })
    }
  },

  automine: {
    id: 'automine',
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'automine', 'automine')
    },
    tick (ctx) {
      if (!ctx.state.flags.automine || !ctx.state.pos) return
      const p = ctx.state.pos
      const r = ctx.state.rot
      const yaw = r.yaw * Math.PI / 180
      const pitch = r.pitch * Math.PI / 180
      const dir = { x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) }
      for (let d = 1; d <= 5; d++) {
        const b = {
          x: Math.floor(p.x + dir.x * d),
          y: Math.floor(p.y + 1.62 + dir.y * d),
          z: Math.floor(p.z + dir.z * d)
        }
        const k = b.x + ':' + b.y + ':' + b.z
        if (ctx.state.seen.has(k)) continue
        ctx.state.seen.add(k)
        if (ctx.state.seen.size > 60) ctx.state.seen.clear()
        ctx.breakBlock(b)
      }
    }
  },

  autoclick: {
    id: 'autoclick',
    usage: '<on|off> <cps>',
    run (ctx, a) {
      const cps = parseInt(a[1], 10)
      if (cps && cps >= 1 && cps <= 30) ctx.state.cps = cps
      toggle(ctx, 'autoclick', 'autoclick ' + ctx.state.cps + ' cps')
    },
    tick (ctx) {
      const s = ctx.state
      if (!s.flags.autoclick) { s.aim = null; return }
      if (s.invOpen) { s.aim = null; return }
      if (!s.pos) return
      const now = Date.now()
      const p = s.pos
      const yaw = s.rot.yaw * Math.PI / 180
      const pitch = s.rot.pitch * Math.PI / 180
      const dir = {
        x: -Math.sin(yaw) * Math.cos(pitch),
        y: Math.sin(pitch),
        z: Math.cos(yaw) * Math.cos(pitch)
      }
      const radius = 0.65 * (s.hitbox.axis === 'w' ? s.hitbox.value : 1)
      let best = null
      let bestD = 99
      for (const [id, e] of s.entities) {
        const vx = e.x - p.x
        const vy = (e.y + 0.9) - (p.y + 1.62)
        const vz = e.z - p.z
        const d = Math.hypot(vx, vy, vz)
        if (d > s.reach || d < 0.05) continue
        const dot = (vx * dir.x + vy * dir.y + vz * dir.z) / d
        if (dot <= 0.2) continue
        const perp = d * Math.sqrt(Math.max(0, 1 - dot * dot))
        if (perp > radius) continue
        if (d < bestD) { bestD = d; best = id }
      }
      if (best) {
        s.aim = best
        s.aimAt = now
      } else if (now - (s.aimAt || 0) > 140) {
        s.aim = null
      }
      if (!s.aim) return
      if (now - s.lastClick < 1000 / s.cps) return
      s.lastClick = now
      ctx.send('interact', { action_id: 2, target_entity_id: s.aim, position: p, face: 0 })
    }
  },

  spam: {
    id: 'spam',
    usage: '<on|off> <message>',
    run (ctx, a) {
      if (a[0] !== 'on' && a[0] !== 'off') {
        if (a.length) ctx.state.spamMsg = a.join(' ')
        return ctx.say('§c.spam on|off <message>')
      }
      if (a.length > 1) ctx.state.spamMsg = a.slice(1).join(' ')
      toggle(ctx, 'spam', 'spam', null, null)
      ctx.say('§7message : §f' + ctx.state.spamMsg)
    },
    tick (ctx) {
      if (!ctx.state.flags.spam || !ctx.state.spamMsg) return
      const now = Date.now()
      if (now - ctx.state.lastSpam < 1400) return
      ctx.state.lastSpam = now
      ctx.chat(ctx.state.spamMsg)
    }
  },

  lag: {
    id: 'lag',
    usage: '<on|off>',
    run (ctx) {
      toggle(ctx, 'lag', 'lag', c => { c.state.buffer = [] }, c => c.flush())
    }
  },

  eject: {
    id: 'eject',
    usage: '',
    run (ctx) {
      ctx.state.ejected = true
      ctx.flush()
      ctx.state.flags = {}
      ctx.state.breaks.length = 0
      ctx.state.flyY = null
      ctx.state.jetY = null
      ctx.resetOffset()
      ctx.popup(' ')
      ctx.log('proxy ejecte, toujours connecte')
    }
  }
}
