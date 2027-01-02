const fs = require('fs')
const path = require('path')

function w (p, c) { fs.writeFileSync(p, c) }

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
import android.widget.Toast;
import java.io.File;
import java.io.FileWriter;
import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaInterface;
import org.apache.cordova.CordovaPlugin;
import org.apache.cordova.CordovaWebView;

public class VoidlinkFG extends CordovaPlugin {
    public static void trace (android.content.Context c, String t) {
        try { Toast.makeText(c, t, Toast.LENGTH_LONG).show(); } catch (Exception e) {}
        try {
            File f = new File(c.getExternalFilesDir(null), "trace.txt");
            FileWriter fw = new FileWriter(f, true);
            fw.write(System.currentTimeMillis() + " " + t + "\\n");
            fw.close();
        } catch (Exception e) {}
    }

    @Override
    public void initialize (CordovaInterface c, CordovaWebView w) {
        super.initialize(c, w);
        trace(c.getActivity(), "0 plugin initialise");
    }

    @Override
    public boolean execute(String action, org.json.JSONArray args, CallbackContext cb) {
        Intent i = new Intent(cordova.getActivity(), VoidlinkService.class);
        if (action.equals("open")) {
            try {
                Intent v = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(args.getString(0)));
                v.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                cordova.getActivity().startActivity(v);
            } catch (Exception ignored) {}
            cb.success();
            return true;
        }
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

const ACTIVITY = `package com.veryn.voidlink;

import android.content.Context;
import android.os.Bundle;
import android.os.Environment;
import android.widget.Toast;
import java.io.File;
import java.io.FileWriter;
import java.io.PrintWriter;
import java.io.StringWriter;
import org.apache.cordova.CordovaActivity;

public class MainActivity extends CordovaActivity {
    static void writeTo (File base, String t) {
        try {
            if (base == null) return;
            File d = new File(base, "voidlink");
            d.mkdirs();
            FileWriter w = new FileWriter(new File(d, "trace.txt"), true);
            w.write(t + "\\n");
            w.close();
        } catch (Exception e) {}
    }

    private void write (String t) {
        try { Toast.makeText(this, t, Toast.LENGTH_SHORT).show(); } catch (Exception e) {}
        writeTo(getExternalFilesDir(null), t);
        writeTo(getFilesDir(), t);
        writeTo(getExternalMediaDirs().length > 0 ? getExternalMediaDirs()[0] : null, t);
        writeTo(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), t);
    }

    @Override
    protected void attachBaseContext (Context base) {
        super.attachBaseContext(base);
        write("--- lancement ---");
        final MainActivity self = this;
        final Thread.UncaughtExceptionHandler def = Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler(new Thread.UncaughtExceptionHandler() {
            public void uncaughtException (Thread th, Throwable ex) {
                StringWriter sw = new StringWriter();
                ex.printStackTrace(new PrintWriter(sw));
                self.write("CRASH\\n" + sw.toString());
                if (def != null) def.uncaughtException(th, ex);
            }
        });
    }

    @Override
    public void onCreate (Bundle savedInstanceState) {
        write("1 ecran cree");
        super.onCreate(savedInstanceState);
        write("2 cordova initialise");
        Bundle extras = getIntent().getExtras();
        if (extras != null && extras.getBoolean("cdvStartInBackground", false)) {
            moveTaskToBack(true);
        }
        loadUrl(launchUrl);
        write("3 page chargee");
    }
}
`

const plat = path.join(process.cwd(), 'platforms', 'android')
if (!fs.existsSync(plat)) {
  console.log('plateforme android absente')
  process.exit(1)
}

const main = path.join(plat, 'app', 'src', 'main')
const manPath0 = path.join(main, 'AndroidManifest.xml')
const pkgMatch = fs.readFileSync(manPath0, 'utf8').match(/package="([^"]+)"/)
const PKG = pkgMatch ? pkgMatch[1] : 'com.veryn.voidlink'
console.log('PAQUET REEL : ' + PKG)
const javaDir = path.join(main, 'java', ...PKG.split('.'))
fs.mkdirSync(javaDir, { recursive: true })
const fix = c => c.replace(/^package .*;$/m, 'package ' + PKG + ';')
w(path.join(javaDir, 'VoidlinkService.java'), fix(SERVICE))
w(path.join(javaDir, 'VoidlinkFG.java'), fix(PLUGIN))
w(path.join(javaDir, 'MainActivity.java'), fix(ACTIVITY))

const srcWww = path.join(process.cwd(), 'www')
const assets = path.join(main, 'assets', 'www')

function copyDir (from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    if (e.name === 'nodejs-project') continue
    const a = path.join(from, e.name)
    const b = path.join(to, e.name)
    if (e.isDirectory()) copyDir(a, b)
    else fs.copyFileSync(a, b)
  }
}
copyDir(srcWww, assets)

for (const f of ['index.html', 'js/app.js', 'css/app.css', 'img/logo.svg']) {
  if (!fs.existsSync(path.join(assets, f))) {
    console.log('MANQUANT dans les assets : ' + f)
    process.exit(1)
  }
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
    '    <param name="android-package" value="' + PKG + '.VoidlinkFG" />\n' +
    '  </feature>\n</widget>')
}
fs.writeFileSync(cfgPath, cfg)

console.log('injection terminee')

;(async () => {
  try {
    const sharp = require('sharp')
    const sizes = {
      'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96,
      'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192
    }
    const buf = fs.readFileSync(path.join(srcWww, 'img', 'logo.svg'))
    for (const [dir, size] of Object.entries(sizes)) {
      const out = path.join(main, 'res', dir)
      fs.mkdirSync(out, { recursive: true })
      const png = await sharp(buf, { density: 600 }).resize(size, size).png().toBuffer()
      fs.writeFileSync(path.join(out, 'ic_launcher.png'), png)
      fs.writeFileSync(path.join(out, 'ic_launcher_round.png'), png)
    }
    console.log('icones ok')
  } catch (e) {
    console.log('icones ignorees : ' + e.message)
  }
})()
