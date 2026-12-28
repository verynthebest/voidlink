const $ = s => document.querySelector(s)
const waiters = new Map()
let seq = 0
let msaUrl = 'https://www.microsoft.com/link'
const START_NODE = false

document.addEventListener('deviceready', boot, false)

function persist (t) {
  try {
    const prev = localStorage.getItem('runlog') || ''
    localStorage.setItem('runlog', (prev + '\n' + t).slice(-2000))
  } catch (e) {}
}

function banner (t) {
  persist('ERREUR ' + t)
  const b = document.getElementById('err')
  if (!b) return
  b.style.display = 'block'
  b.textContent = String(t)
}

window.onerror = function (m, src, line) { banner(m + ' ligne ' + line); return false }
window.addEventListener('unhandledrejection', function (e) { banner('promesse : ' + e.reason) })

function boot () {
  persist('boot')
  try { bootInner() } catch (e) { banner('demarrage : ' + e.message) }
}

function bootInner () {
  try {
    const prev = (localStorage.getItem('runlog') || '').slice(-900)
    localStorage.setItem('runlog', '')
    const el = document.getElementById('log')
    if (el && prev) el.textContent = '--- session precedente ---' + prev + '\n--- session en cours ---'
    if (prev) {
      const b = document.getElementById('err')
      if (b) {
        b.style.display = 'block'
        b.textContent = 'SESSION PRECEDENTE :' + prev
      }
    }
  } catch (e) {}

  document.querySelectorAll('nav a').forEach(a => {
    a.onclick = e => { e.preventDefault(); show(a.dataset.tab) }
  })

  $('#host').value = localStorage.getItem('host') || ''
  $('#port').value = localStorage.getItem('port') || '19132'

  $('#go').onclick = start
  $('#stop').onclick = () => rpc('disconnect').then(refresh)
  $('#acc-add').onclick = login
  $('#msa-open').onclick = () => openUrl(msaUrl)
  $('#msa-copy').onclick = () => copyText($('#msa-code').textContent)
  $('#spoof-new').onclick = spoof
  $('#srv-add').onclick = saveServer
  $('#go-discord').onclick = () => openUrl('https://discord.gg/EnTeNSVrj')
  $('#go-mail').onclick = () => openUrl('mailto:pro.lunarisminecraft@gmail.com')

  try { nodejs.channel.on('message', onNode) } catch (e) { banner('canal : ' + e.message) }

  rpc('status').then(refresh).catch(() => {})
  loadAccounts()
  loadServers()
  loadSpoofs()

  $('#help').textContent =
    '.reach <blocs>\n.fly on|off\n.nuke <1-5>\n.hitbox <w|h> <0.1-10>\n' +
    '.autoclick on|off <cps>\n.nv on|off\n.speed on|off <1-10>\n.phase on|off\n' +
    '.jetpack on|off\n.haste on|off <1-10>\n.eject\n.spam on|off <message>\n' +
    '.automine on|off\n.instantbreak on|off\n.lag on|off'

  persist('avant moteur')
  if (!START_NODE) { log('moteur desactive (test)'); return }
  log('demarrage du moteur dans 2 s')
  setTimeout(function () {
    persist('lancement moteur')
    try {
      nodejs.start('main.js', function (err) {
        if (err) { persist('moteur erreur ' + err); banner('moteur : ' + err) }
        else { persist('moteur demarre'); log('moteur demarre') }
      }, { redirectOutputToLogcat: true })
    } catch (e) {
      persist('moteur exception ' + e.message)
      banner('moteur : ' + e.message)
    }
  }, 2500)
}

function show (tab) {
  document.querySelectorAll('nav a').forEach(x => x.classList.toggle('on', x.dataset.tab === tab))
  document.querySelectorAll('.tab').forEach(x => x.classList.remove('on'))
  $('#t-' + tab).classList.add('on')
}

function rpc (type, payload) {
  return new Promise((res, rej) => {
    const id = ++seq
    waiters.set(id, { res, rej })
    nodejs.channel.post('message', JSON.stringify({ id, type, payload }))
  })
}

function onNode (raw) {
  let m
  try { m = JSON.parse(raw) } catch (e) { return }
  if (m.event === 'msa') return onMsa(m.data)
  if (m.event === 'error') { persist('erreur ' + m.data); return log('erreur : ' + m.data) }
  if (m.event === 'ready') return log('proxy pret sur 127.0.0.1:19132')
  if (m.event === 'log') { persist(m.data); return log(m.data) }
  const w = waiters.get(m.id)
  if (!w) return
  waiters.delete(m.id)
  m.ok ? w.res(m.data) : w.rej(new Error(m.data))
}

function fgStart (t) { try { cordova.exec(null, null, 'VoidlinkFG', 'start', [t]) } catch (e) { log('service : ' + e.message) } }
function fgStop () { try { cordova.exec(null, null, 'VoidlinkFG', 'stop', []) } catch (e) {} }

function openUrl (u) {
  try { cordova.exec(null, null, 'VoidlinkFG', 'open', [u]) } catch (e) { log('lien : ' + u) }
}

function copyText (t) {
  const ta = document.createElement('textarea')
  ta.value = t
  document.body.appendChild(ta)
  ta.select()
  try { document.execCommand('copy') } catch (e) {}
  ta.remove()
  log('code copie')
}

function log (t) {
  const el = $('#log')
  el.textContent = ('[' + new Date().toLocaleTimeString() + '] ' + t + '\n' + el.textContent).slice(0, 4000)
}

async function start () {
  const host = $('#host').value.trim()
  if (!host) return log('adresse manquante')
  const accountId = localStorage.getItem('accountId')
  if (!accountId) { show('comptes'); return log('choisis un compte') }
  localStorage.setItem('host', host)
  localStorage.setItem('port', $('#port').value)
  $('#go').disabled = true
  log('connexion a ' + host + '...')
  try {
    await rpc('connect', { host, port: $('#port').value, accountId })
    fgStart(host)
    $('#stop').disabled = false
    log('connecte le jeu a 127.0.0.1:19132')
  } catch (e) {
    log('echec : ' + e.message)
    $('#go').disabled = false
  }
}

function refresh (st) {
  if (!st) return
  const was = !$('#stop').disabled
  $('#go').disabled = st.running
  $('#stop').disabled = !st.running
  if (!st.running && was) fgStop()
}

function onMsa (d) {
  if (d.verification_uri) msaUrl = d.verification_uri
  if (d.user_code) $('#msa-code').textContent = d.user_code
  $('#msa-state').textContent = 'en attente de validation...'
}

async function login () {
  $('#msa-card').style.display = 'block'
  $('#msa-code').textContent = '------'
  $('#msa-state').textContent = 'preparation...'
  $('#acc-add').disabled = true
  try {
    const acc = await rpc('auth:login')
    $('#msa-state').textContent = 'connecte'
    log('compte ajoute')
    localStorage.setItem('accountId', acc.id)
    setTimeout(() => { $('#msa-card').style.display = 'none' }, 1200)
    loadAccounts()
  } catch (e) {
    $('#msa-state').textContent = 'echec : ' + e.message
  }
  $('#acc-add').disabled = false
}

async function loadAccounts () {
  const list = await rpc('accounts:list').catch(() => [])
  const cur = localStorage.getItem('accountId')
  $('#acc-list').innerHTML = ''
  $('#active-acc').textContent = 'aucun compte selectionne'
  if (!list.length) {
    $('#acc-list').innerHTML = '<div class="item"><span>aucun compte<small>connecte-toi avec Microsoft</small></span></div>'
    return
  }
  list.forEach(a => {
    const d = document.createElement('div')
    d.className = 'item' + (a.id === cur ? ' sel' : '')
    const t = document.createElement('span')
    t.textContent = a.name + (a.id === cur ? ' ✓' : '')
    if (a.id === cur) $('#active-acc').textContent = 'compte : ' + a.name
    const b = document.createElement('button')
    b.className = 'mini'
    b.textContent = a.id === cur ? 'actif' : 'choisir'
    b.onclick = () => { localStorage.setItem('accountId', a.id); loadAccounts() }
    const x = document.createElement('button')
    x.className = 'mini'
    x.textContent = 'retirer'
    x.onclick = () => {
      if (localStorage.getItem('accountId') === a.id) localStorage.removeItem('accountId')
      rpc('accounts:remove', { id: a.id }).then(loadAccounts)
    }
    d.appendChild(t)
    d.appendChild(b)
    d.appendChild(x)
    $('#acc-list').appendChild(d)
  })
}

async function loadServers () {
  const list = await rpc('servers:list').catch(() => [])
  const el = $('#srv-list')
  el.innerHTML = ''
  if (!list.length) {
    el.innerHTML = '<div class="item"><span>aucun serveur<small>saisis une adresse puis enregistre</small></span></div>'
    return
  }
  list.forEach(s => {
    const d = document.createElement('div')
    d.className = 'item'
    const t = document.createElement('span')
    t.innerHTML = s.host + '<small>port ' + s.port + '</small>'
    const x = document.createElement('button')
    x.className = 'mini'
    x.textContent = 'retirer'
    x.onclick = e => { e.stopPropagation(); rpc('servers:remove', s).then(loadServers) }
    d.onclick = () => {
      $('#host').value = s.host
      $('#port').value = s.port
      log('adresse chargee : ' + s.host + ':' + s.port)
      show('serveur')
    }
    d.appendChild(t)
    d.appendChild(x)
    el.appendChild(d)
  })
}

function saveServer () {
  const host = $('#host').value.trim()
  const port = $('#port').value.trim() || '19132'
  if (!host) return log('adresse manquante')
  rpc('servers:add', { host, port }).then(loadServers)
}

async function loadSpoofs () {
  const list = await rpc('spoof:list').catch(() => [])
  const active = await rpc('spoof:active').catch(() => null)
  $('#spoof-current').textContent = active || 'aucun identifiant actif'
  const el = $('#spoof-list')
  el.innerHTML = ''
  if (!list.length) {
    el.innerHTML = '<div class="item"><span>aucun identifiant<small>appuie sur le bouton ci-dessus</small></span></div>'
    return
  }
  list.forEach(s => {
    const d = document.createElement('div')
    d.className = 'item' + (s.id === active ? ' sel' : '')
    const t = document.createElement('span')
    t.innerHTML = s.deviceId + '<small>' + s.model + '</small>'
    const b = document.createElement('button')
    b.className = 'mini'
    b.textContent = s.id === active ? 'actif' : 'utiliser'
    b.onclick = () => rpc('spoof:use', { id: s.id }).then(loadSpoofs)
    d.appendChild(t)
    d.appendChild(b)
    el.appendChild(d)
  })
}

async function spoof () {
  const s = await rpc('spoof:new').catch(() => null)
  if (!s) return log('spoof impossible')
  log('ID de l\'appareil change')
  loadSpoofs()
}
