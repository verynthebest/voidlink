// Injecte le service de premier plan, l'interface de secours et les icones.
const fs = require('fs')
const path = require('path')

const SERVICE = `package com.veryn.voidlink;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

public class VoidlinkService extends Service {
    private static final String CHAN = "voidlink";
    private static final int ID = 4242;

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            NotificationChannel c = new NotificationChannel(CHAN, "Proxy", NotificationManager.IMPORTANCE_LOW);
            c.setShowBadge(false);
            nm.createNotificationChannel(c);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String txt = intent != null && intent.getStringExtra("text") != null
                ? intent.getStringExtra("text") : "Proxy actif";

        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent pi = PendingIntent.getActivity(this, 0, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);

        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHAN) : new Notification.Builder(this);
        b.setContentTitle("Voidlink")
         .setContentText(txt)
         .setSmallIcon(android.R.drawable.stat_sys_upload)
         .setOngoing(true)
         .setContentIntent(pi);

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(ID, b.build(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(ID, b.build());
        }
        return START_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
`

const PLUGIN = `package com.veryn.voidlink;

import android.content.Intent;
import android.os.Build;
import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaPlugin;

public class VoidlinkFG extends CordovaPlugin {
    @Override
    public boolean execute(String action, org.json.JSONArray args, CallbackContext cb) {
        Intent i = new Intent(cordova.getActivity(), VoidlinkService.class);
        if (action.equals("start")) {
            try { i.putExtra("text", args.getString(0)); } catch (Exception ignored) {}
            if (Build.VERSION.SDK_INT >= 26) cordova.getActivity().startForegroundService(i);
            else cordova.getActivity().startService(i);
            cb.success();
            return true;
        }
        if (action.equals("stop")) {
            cordova.getActivity().stopService(i);
            cb.success();
            return true;
        }
        return false;
    }
}
`

const INDEX = String.raw`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0c10">
<title>Voidlink</title>
<link rel="stylesheet" href="css/app.css">
</head>
<body>

<header>
  <img src="img/logo.svg" alt="">
  <h1>Voidlink<small>proxy bedrock</small></h1>
  <span class="pill" id="state">arret</span>
</header>

<main>
  <section class="tab on" id="t-serveur">
    <div class="card">
      <h2>Connexion</h2>
      <label>adresse du serveur</label>
      <input id="host" autocapitalize="off" autocorrect="off">
      <label>port</label>
      <input id="port" value="19132" inputmode="numeric">
      <label>compte</label>
      <select id="acc"></select>
      <div style="height:14px"></div>
      <button class="primary" id="go">Demarrer le proxy</button>
      <div style="height:10px"></div>
      <button class="danger" id="stop" disabled>Arreter</button>
    </div>
    <div class="card">
      <h2>Journal</h2>
      <pre id="log">pret.</pre>
    </div>
  </section>

  <section class="tab" id="t-comptes">
    <div class="card">
      <h2>Comptes Microsoft</h2>
      <div id="acc-list"></div>
      <div style="height:12px"></div>
      <button id="acc-add">Ajouter un compte</button>
      <p style="font-size:11.5px;color:#7b8199;line-height:1.6;margin:12px 0 0">
        La connexion ouvre la vraie page Microsoft. Le code s'affiche dans le journal, a saisir sur le site.
      </p>
    </div>
  </section>

  <section class="tab" id="t-spoof">
    <div class="card">
      <h2>Identites d'appareil</h2>
      <div id="spoof-list"></div>
      <div style="height:12px"></div>
      <button id="spoof-new">Nouvelle identite</button>
      <p style="font-size:11.5px;color:#7b8199;line-height:1.6;margin:12px 0 0">
        Change l'identite envoyee au serveur. A utiliser apres un bannissement.
      </p>
    </div>
  </section>

  <section class="tab" id="t-aide">
    <div class="card">
      <h2>Commandes en jeu</h2>
      <pre id="help"></pre>
    </div>
  </section>
</main>

<nav>
  <a href="#" class="on" data-tab="serveur">Serveur</a>
  <a href="#" data-tab="comptes">Comptes</a>
  <a href="#" data-tab="spoof">Spoofer</a>
  <a href="#" data-tab="aide">Aide</a>
</nav>

<script src="cordova.js"></script>
<script src="js/app.js"></script>
</body>
</html>
`

const CSS = String.raw`:root {
  --bg: #0b0c10;
  --card: #14161f;
  --line: #232634;
  --txt: #eef0f7;
  --dim: #7b8199;
  --acc: #8f6bff;
  --acc2: #35e8b4;
}
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
body {
  margin: 0; background: var(--bg); color: var(--txt);
  font-family: -apple-system, "Segoe UI", Roboto, sans-serif;
  padding-bottom: 92px; overflow-x: hidden;
}
header {
  padding: 26px 20px 18px; display: flex; align-items: center; gap: 14px;
  border-bottom: 1px solid var(--line);
}
header img { width: 44px; height: 44px; border-radius: 13px; }
h1 { font-size: 19px; margin: 0; letter-spacing: .4px; }
header small { display: block; color: var(--dim); font-size: 11.5px; font-weight: 400; margin-top: 2px; }
main { padding: 18px 16px; }
.card {
  background: var(--card); border: 1px solid var(--line);
  border-radius: 18px; padding: 16px; margin-bottom: 14px;
}
.card h2 { font-size: 12px; text-transform: uppercase; letter-spacing: 1.2px; color: var(--dim); margin: 0 0 12px; }
label { display: block; font-size: 11.5px; color: var(--dim); margin: 10px 0 6px; letter-spacing: .3px; }
input, select {
  width: 100%; background: #0e1017; border: 1px solid var(--line); color: var(--txt);
  border-radius: 12px; padding: 13px 14px; font-size: 15px; outline: none;
}
input:focus { border-color: var(--acc); }
button {
  border: 0; border-radius: 14px; padding: 15px; font-size: 15px; font-weight: 600;
  background: var(--line); color: var(--txt); width: 100%;
}
button.primary { background: linear-gradient(120deg, var(--acc), #6b4bff); color: #fff; }
button.danger { background: #2a1620; color: #ff7b93; }
button:disabled { opacity: .45; }
.item {
  display: flex; align-items: center; justify-content: space-between;
  padding: 13px 0; border-bottom: 1px solid var(--line); font-size: 14px;
}
.item:last-child { border-bottom: 0; }
.item small { color: var(--dim); display: block; font-size: 11px; margin-top: 3px; }
.mini { background: transparent; color: var(--dim); font-size: 12px; width: auto; padding: 6px 10px; }
nav {
  position: fixed; bottom: 0; left: 0; right: 0; display: flex;
  background: rgba(11,12,16,.94); backdrop-filter: blur(14px);
  border-top: 1px solid var(--line); padding: 10px 8px 16px;
}
nav a {
  flex: 1; text-align: center; font-size: 11px; color: var(--dim);
  text-decoration: none; padding: 6px 0; letter-spacing: .3px;
}
nav a.on { color: var(--acc); }
.tab { display: none; }
.tab.on { display: block; }
pre {
  background: #0e1017; border: 1px solid var(--line); border-radius: 12px;
  padding: 12px; font-size: 11px; color: var(--dim); overflow: auto; max-height: 210px;
  white-space: pre-wrap; margin: 0;
}
.pill {
  display: inline-block; font-size: 10.5px; padding: 4px 10px; border-radius: 99px;
  background: #1c2030; color: var(--dim); letter-spacing: .4px; margin-left: auto;
}
.pill.on { background: #14312a; color: var(--acc2); }
`

const APP = String.raw`const $ = s => document.querySelector(s)
const waiters = new Map()
let seq = 0

document.addEventListener('deviceready', boot, false)

function boot () {
  document.querySelectorAll('nav a').forEach(a => {
    a.onclick = e => {
      e.preventDefault()
      document.querySelectorAll('nav a').forEach(x => x.classList.remove('on'))
      document.querySelectorAll('.tab').forEach(x => x.classList.remove('on'))
      a.classList.add('on')
      $('#t-' + a.dataset.tab).classList.add('on')
    }
  })

  $('#host').value = localStorage.getItem('host') || ''
  $('#port').value = localStorage.getItem('port') || '19132'

  $('#go').onclick = start
  $('#stop').onclick = () => rpc('disconnect').then(refresh)
  $('#acc-add').onclick = addAccount
  $('#spoof-new').onclick = newSpoof

  nodejs.channel.on('message', onNode)
  nodejs.start('main.js')

  rpc('status').then(refresh).catch(() => {})
  loadAccounts()
  loadSpoofs()

  $('#help').textContent =
    '.reach <blocs>\n.fly on|off\n.nuke <1-5>\n.hitbox <w|h> <0.1-10>\n' +
    '.autoclick on|off <cps>\n.nv on|off\n.speed on|off <1-10>\n.phase on|off\n' +
    '.jetpack on|off\n.haste on|off <1-10>\n.eject\n.spam on|off <message>\n' +
    '.automine on|off\n.instantbreak on|off\n.lag on|off'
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
  if (m.event === 'msa') {
    log('code Microsoft : ' + m.data.user_code + ' sur ' + m.data.verification_uri)
    return
  }
  if (m.event === 'error') { log('erreur : ' + m.data); return }
  if (m.event === 'ready') { log('proxy pret sur 127.0.0.1:19132'); return }
  if (m.event === 'log') { log(m.data); return }
  const w = waiters.get(m.id)
  if (!w) return
  waiters.delete(m.id)
  m.ok ? w.res(m.data) : w.rej(new Error(m.data))
}

function fgStart (t) { cordova.exec(null, null, 'VoidlinkFG', 'start', [t]) }
function fgStop () { cordova.exec(null, null, 'VoidlinkFG', 'stop', []) }

function log (t) {
  const el = $('#log')
  el.textContent = ('[' + new Date().toLocaleTimeString() + '] ' + t + '\n' + el.textContent).slice(0, 4000)
}

async function start () {
  const host = $('#host').value.trim()
  if (!host) return log('adresse manquante')
  const accountId = $('#acc').value
  if (!accountId) return log('aucun compte')
  localStorage.setItem('host', host)
  localStorage.setItem('port', $('#port').value)
  $('#go').disabled = true
  log('connexion a ' + host + '...')
  try {
    await rpc('connect', { host, port: $('#port').value, accountId })
    fgStart(host)
    $('#stop').disabled = false
    $('#state').textContent = 'actif'
    $('#state').classList.add('on')
    log('connecte le jeu a 127.0.0.1:19132')
  } catch (e) {
    log('echec : ' + e.message)
    $('#go').disabled = false
  }
}

function refresh (st) {
  if (!st) return
  $('#go').disabled = st.running
  $('#stop').disabled = !st.running
  $('#state').textContent = st.running ? 'actif' : 'arret'
  $('#state').classList.toggle('on', st.running)
  if (!st.running) fgStop()
}

async function loadAccounts () {
  const list = await rpc('accounts:list').catch(() => [])
  $('#acc').innerHTML = ''
  $('#acc-list').innerHTML = ''
  if (!list.length) {
    $('#acc-list').innerHTML = '<div class="item"><span>aucun compte<small>ajoute-en un</small></span></div>'
    return
  }
  list.forEach(a => {
    const o = document.createElement('option')
    o.value = a.id
    o.textContent = a.name
    $('#acc').appendChild(o)

    const d = document.createElement('div')
    d.className = 'item'
    const t = document.createElement('span')
    t.innerHTML = a.name + '<small>' + (a.mail || 'compte microsoft') + '</small>'
    const b = document.createElement('button')
    b.className = 'mini'
    b.textContent = 'retirer'
    b.onclick = () => rpc('accounts:remove', { id: a.id }).then(loadAccounts)
    d.appendChild(t)
    d.appendChild(b)
    $('#acc-list').appendChild(d)
  })
}

function addAccount () {
  const name = prompt('Pseudo Minecraft du compte')
  if (!name) return
  const mail = prompt('Adresse mail (optionnel)') || ''
  rpc('accounts:add', { name, mail }).then(loadAccounts)
}

async function loadSpoofs () {
  const list = await rpc('spoof:list').catch(() => [])
  const el = $('#spoof-list')
  el.innerHTML = ''
  if (!list.length) {
    el.innerHTML = '<div class="item"><span>aucune identite<small>cree-en une</small></span></div>'
    return
  }
  list.forEach(s => {
    const d = document.createElement('div')
    d.className = 'item'
    const t = document.createElement('span')
    t.innerHTML = s.label + '<small>' + s.model + ' - ' + s.deviceId + '</small>'
    const b = document.createElement('button')
    b.className = 'mini'
    b.textContent = 'utiliser'
    b.onclick = () => rpc('spoof:use', { id: s.id }).then(() => log('identite : ' + s.label))
    d.appendChild(t)
    d.appendChild(b)
    el.appendChild(d)
  })
}

function newSpoof () {
  const label = prompt('Nom du profil') || ''
  rpc('spoof:new', { label }).then(loadSpoofs)
}
`

const plat = path.join(process.cwd(), 'platforms', 'android')
if (!fs.existsSync(plat)) {
  console.log('plateforme android absente')
  process.exit(1)
}

const main = path.join(plat, 'app', 'src', 'main')
const javaDir = path.join(main, 'java', 'com', 'veryn', 'voidlink')
fs.mkdirSync(javaDir, { recursive: true })
fs.writeFileSync(path.join(javaDir, 'VoidlinkService.java'), SERVICE)
fs.writeFileSync(path.join(javaDir, 'VoidlinkFG.java'), PLUGIN)

const assets = path.join(main, 'assets', 'www')
fs.mkdirSync(path.join(assets, 'css'), { recursive: true })
fs.mkdirSync(path.join(assets, 'js'), { recursive: true })
fs.mkdirSync(path.join(assets, 'img'), { recursive: true })

const fallbacks = [
  ['index.html', INDEX],
  [path.join('css', 'app.css'), CSS],
  [path.join('js', 'app.js'), APP]
]
for (const [rel, content] of fallbacks) {
  const target = path.join(assets, rel)
  if (fs.existsSync(target) && fs.statSync(target).size > 200) continue
  fs.writeFileSync(target, content)
  console.log('interface de secours : ' + rel)
}

if (!fs.existsSync(path.join(assets, 'index.html'))) {
  console.log('index.html absent des assets')
  process.exit(1)
}

const manPath = path.join(main, 'AndroidManifest.xml')
let man = fs.readFileSync(manPath, 'utf8')
const perms = ['INTERNET', 'ACCESS_NETWORK_STATE', 'ACCESS_WIFI_STATE',
  'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'POST_NOTIFICATIONS', 'WAKE_LOCK']
for (const p of perms) {
  if (!man.includes('android.permission.' + p)) {
    man = man.replace('<application', '<uses-permission android:name="android.permission.' + p + '" />\n    <application')
  }
}
if (!man.includes('VoidlinkService')) {
  man = man.replace('</application>',
    '  <service android:name=".VoidlinkService" android:exported="false" android:foregroundServiceType="specialUse">\n' +
    '      <property android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE" android:value="proxy_reseau_local" />\n' +
    '    </service>\n  </application>')
}
fs.writeFileSync(manPath, man)

const cfgPath = path.join(main, 'res', 'xml', 'config.xml')
let cfg = fs.readFileSync(cfgPath, 'utf8')
if (!cfg.includes('VoidlinkFG')) {
  cfg = cfg.replace('</widget>',
    '  <feature name="VoidlinkFG">\n' +
    '    <param name="android-package" value="com.veryn.voidlink.VoidlinkFG" />\n' +
    '  </feature>\n</widget>')
}
fs.writeFileSync(cfgPath, cfg)

console.log('service, manifeste et feature injectes')
console.log('assets www : ' + fs.readdirSync(assets).join(' '))

;(async () => {
  try {
    const sharp = require('sharp')
    const sizes = {
      'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96,
      'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192
    }
    const src = path.join(process.cwd(), 'www', 'img', 'logo.svg')
    if (!fs.existsSync(src)) throw new Error('logo absent')
    for (const [dir, size] of Object.entries(sizes)) {
      const out = path.join(main, 'res', dir)
      fs.mkdirSync(out, { recursive: true })
      const buf = await sharp(src, { density: 600 }).resize(size, size).png().toBuffer()
      fs.writeFileSync(path.join(out, 'ic_launcher.png'), buf)
      fs.writeFileSync(path.join(out, 'ic_launcher_round.png'), buf)
    }
    console.log('icones ok')
  } catch (e) {
    console.log('icones ignorees : ' + e.message)
  }
})()
