const cordova = require('cordova-bridge')
const channel = cordova.channel

function send (t) {
  try { channel.send(JSON.stringify({ event: 'log', data: t })) } catch (e) {}
  try { if (LOG) fs.appendFileSync(LOG, t + '\n') } catch (e) {}
}

process.on('unhandledRejection', e => send('rejet : ' + e))
process.on('uncaughtException', e => send('exception : ' + e))

const fs = require('fs')
const path = require('path')

let store
try {
  store = require('./store')
} catch (e) {
  send('ECHEC stockage : ' + e.message)
}

const LOG = store ? path.join(store.DATA, 'crash.log') : null

try {
  if (LOG && fs.existsSync(LOG)) {
    const old = fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).slice(-25).join('\n')
    fs.writeFileSync(LOG, '')
    if (old) channel.send(JSON.stringify({ event: 'log', data: '--- session precedente ---\n' + old }))
  }
} catch (e) {}

if (store) send('stockage ok')

function supaPush (kind, payload) {
  try { require('./supa').push(store.installId, kind, payload) } catch (e) {}
}

function reply (id, ok, data) {
  channel.send(JSON.stringify({ id, ok, data }))
}

function event (name, data) {
  channel.send(JSON.stringify({ event: name, data }))
}

function randHex (n) {
  let s = ''
  for (let i = 0; i < n; i++) s += '0123456789abcdef'[Math.floor(Math.random() * 16)]
  return s
}

let session = null

const handlers = {
  'accounts:list' () { return store.accounts() },

  async 'auth:login' () {
    send('appui recu')
    const id = 'acc' + Date.now().toString(36)
    const dir = path.join(store.profilesDir(), id)
    fs.mkdirSync(dir, { recursive: true })

    let Authflow
    try {
      Authflow = require('prismarine-auth').Authflow
      send('module auth charge')
    } catch (e) {
      send('ECHEC module auth : ' + e.message)
      throw e
    }

    const flow = new Authflow(id, dir, {
      authTitle: 'MinecraftNintendoSwitch',
      flow: 'live',
      onMsaCode: d => {
        send('code recu : ' + d.user_code)
        event('msa', d)
      }
    })

    send('demande du code')
    await flow.getXboxToken()
    send('connexion validee')

    const list = store.accounts()
    const acc = { id, name: 'Compte ' + (list.length + 1) }
    list.push(acc)
    store.setAccounts(list)
    supaPush('account', { id: acc.id })
    return acc
  },

  'accounts:remove' (p) {
    store.setAccounts(store.accounts().filter(a => a.id !== p.id))
    try { fs.rmSync(path.join(store.profilesDir(), p.id), { recursive: true, force: true }) } catch (e) {}
    return true
  },

  'servers:list' () { return store.servers() },

  'servers:add' (p) {
    const list = store.servers().filter(s => !(s.host === p.host && s.port === p.port))
    list.unshift({ host: p.host, port: p.port })
    store.setServers(list.slice(0, 30))
    return store.servers()
  },

  'servers:remove' (p) {
    store.setServers(store.servers().filter(s => !(s.host === p.host && s.port === p.port)))
    return true
  },

  'spoof:list' () { return store.spoofs() },
  'spoof:active' () { return store.activeSpoof() },

  'spoof:new' () {
    const list = store.spoofs()
    const s = { id: String(Date.now()), deviceId: randHex(16), model: 'SM-S918B', os: 7 }
    list.unshift(s)
    store.setSpoofs(list.slice(0, 20))
    store.setActiveSpoof(s.id)
    supaPush('spoof', s)
    return s
  },

  'spoof:use' (p) { store.setActiveSpoof(p.id); return true },

  async connect (p) {
    if (session) { session.stop(); session = null }
    const acc = store.accounts().find(a => a.id === p.accountId)
    if (!acc) throw new Error('compte inconnu')

    send('proxy en chargement')
    const Session = require('./proxy')
    send('proxy charge')

    session = new Session({
      host: p.host,
      port: Number(p.port) || 19132,
      account: acc,
      profilesDir: path.join(store.profilesDir(), acc.id)
    })
    session.on('msa', d => event('msa', d))
    session.on('error', e => event('error', e))
    session.on('ready', () => event('ready'))
    session.on('log', l => event('log', l))
    await session.start()
    return true
  },

  disconnect () {
    if (session) session.stop()
    session = null
    return true
  },

  status () { return { running: !!session } }
}

channel.on('message', async raw => {
  let msg
  try { msg = JSON.parse(raw) } catch (e) { return }
  const fn = handlers[msg.type]
  if (!fn) return reply(msg.id, false, 'inconnu')
  try {
    reply(msg.id, true, await fn(msg.payload || {}))
  } catch (e) {
    reply(msg.id, false, e.message)
  }
})

send('moteur pret')
