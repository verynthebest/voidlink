const cordova = require('cordova-bridge')
const channel = cordova.channel

function send (t) {
  try { channel.send(JSON.stringify({ event: 'log', data: t })) } catch (e) {}
}

send('jalon 1 demarrage')

try {
  require('./store')
  send('jalon 2 store ok')
} catch (e) {
  send('ECHEC store : ' + e.message)
}

try {
  require('bedrock-protocol')
  send('jalon 3 bedrock ok')
} catch (e) {
  send('ECHEC bedrock : ' + e.message)
}

try {
  require('./proxy')
  send('jalon 4 proxy ok')
} catch (e) {
  send('ECHEC proxy : ' + e.message)
}

try {
  require('prismarine-auth')
  send('jalon 5 auth ok')
} catch (e) {
  send('ECHEC auth : ' + e.message)
}

send('fin des jalons')
