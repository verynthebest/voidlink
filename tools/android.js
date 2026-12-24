// Injecte le service de premier plan dans le projet Android genere.
const fs = require('fs')
const path = require('path')

const plat = path.join(process.cwd(), 'platforms', 'android')
if (!fs.existsSync(plat)) {
  console.log('plateforme android absente')
  process.exit(1)
}

const main = path.join(plat, 'app', 'src', 'main')
const javaDir = path.join(main, 'java', 'com', 'veryn', 'voidlink')
fs.mkdirSync(javaDir, { recursive: true })

for (const f of ['VoidlinkService.java', 'VoidlinkFG.java']) {
  fs.copyFileSync(path.join(process.cwd(), 'local-plugins', 'foreground', 'src', 'android', f), path.join(javaDir, f))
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

console.log('service et feature injectes')
