const cordova = require('cordova-bridge')
cordova.channel.send(JSON.stringify({ event: 'log', data: 'test node ok' }))
