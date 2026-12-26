const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

let BASE
try {
  BASE = require('cordova-bridge').app.datadir()
} catch (e) {
  BASE = path.join(__dirname, '..', '..')
}

const DATA = path.join(BASE, 'data')
fs.mkdirSync(DATA, { recursive: true })

const FILE = path.join(DATA, 'settings.json')

function load () {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch (e) { return {} }
}

let data = load()

function save () {
  try { fs.writeFileSync(FILE, JSON.stringify(data, null, 2)) } catch (e) {}
}

if (!data.installId) {
  data.installId = crypto.randomBytes(12).toString('hex')
  save()
}

module.exports = {
  DATA,
  get installId () { return data.installId },
  accounts () { return data.accounts || [] },
  setAccounts (list) { data.accounts = list; save() },
  servers () { return data.servers || [] },
  setServers (list) { data.servers = list; save() },
  spoofs () { return data.spoofs || [] },
  setSpoofs (list) { data.spoofs = list; save() },
  activeSpoof () { return data.activeSpoof || null },
  setActiveSpoof (id) { data.activeSpoof = id; save() },
  profilesDir () {
    const d = path.join(DATA, 'profiles')
    fs.mkdirSync(d, { recursive: true })
    return d
  }
}
