const modules = require('./modules')

function find (name) {
  const k = name.toLowerCase()
  for (const m of Object.values(modules)) {
    if (m.id === k) return m
    if (m.aliases && m.aliases.includes(k)) return m
  }
  return null
}

function exec (ctx, line) {
  const parts = line.slice(1).trim().split(/\s+/)
  const name = parts.shift()
  if (!name) return
  const mod = find(name)
  if (!mod) return ctx.say('§7commande inconnue : §f' + name)
  try {
    mod.run(ctx, parts)
  } catch (e) {
    ctx.say('§cerreur : ' + e.message)
  }
}

function onClient (ctx, name, data) {
  if (ctx.state.ejected) return true
  if (name === 'text' && data.type === 'chat' && typeof data.message === 'string' && data.message.startsWith('.')) {
    exec(ctx, data.message)
    return false
  }
  for (const m of Object.values(modules)) {
    if (m.client && m.client(ctx, name, data) === false) return false
  }
  return true
}

function onServer (ctx, name, data) {
  if (ctx.state.ejected) return
  for (const m of Object.values(modules)) {
    if (m.server) m.server(ctx, name, data)
  }
}

function tick (ctx) {
  if (ctx.state.ejected) return
  for (const m of Object.values(modules)) {
    if (m.tick) m.tick(ctx)
  }
}

module.exports = { exec, onClient, onServer, tick }
