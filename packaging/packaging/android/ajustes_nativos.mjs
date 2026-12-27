// Ajustes del proyecto nativo de Android.
//
// `npx cap add android` genera el proyecto desde cero, con los valores de
// muestra de Capacitor. Este script le aplica encima lo que el juego necesita,
// y se puede ejecutar las veces que haga falta: si ya esta puesto, no toca nada.
// Asi el proyecto nativo entero se puede borrar y rehacer sin perder ajustes.
//
// Ejecutar desde packaging/android:  node ajustes_nativos.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, 'android/app/src/main');
if (!fs.existsSync(APP)) {
  console.error('no hay proyecto nativo. Ejecuta antes:  npx cap add android');
  process.exit(1);
}

let cambios = 0;
function escribir(rel, texto) {
  const file = path.join(HERE, rel);
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === texto) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, texto);
  cambios += 1;
  console.log('escrito', rel);
}
function sustituir(rel, pares) {
  const file = path.join(HERE, rel);
  let s = fs.readFileSync(file, 'utf8');
  const antes = s;
  for (const [viejo, nuevo] of pares) {
    if (s.includes(nuevo)) continue;              // ya aplicado
    if (!s.includes(viejo)) throw new Error(`no encuentro en ${rel}: ${viejo.slice(0, 50)}…`);
    s = s.replace(viejo, nuevo);
  }
  if (s !== antes) { fs.writeFileSync(file, s); cambios += 1; console.log('ajustado', rel); }
}

// 1. Manifiesto: horizontal, pantalla completa, sin copia de seguridad.
//    El permiso INTERNET ya lo pone Capacitor y es el unico que se usa.
sustituir('android/app/src/main/AndroidManifest.xml', [
  ['android:allowBackup="true"', 'android:allowBackup="false"'],
  [`            android:launchMode="singleTask"
            android:exported="true">`,
   `            android:launchMode="singleTask"
            android:screenOrientation="sensorLandscape"
            android:hardwareAccelerated="true"
            android:exported="true">`],
]);

// 2. Tema sin barras del sistema: el HUD del juego usa las esquinas.
sustituir('android/app/src/main/res/values/styles.xml', [
  [`        <item name="android:background">@null</item>
    </style>`,
   `        <item name="android:background">@null</item>
        <item name="android:windowTranslucentStatus">true</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>`],
]);

// 3. Actividad: pantalla completa inmersiva y pantalla que no se apaga.
escribir('android/app/src/main/java/com/cartaslocas/juego3d/MainActivity.java',
`package com.cartaslocas.juego3d;

import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

/**
 * Pantalla completa inmersiva y sin apagado de pantalla.
 *
 * El juego dibuja su propio HUD en las esquinas: las barras del sistema le
 * quitaban sitio al abanico de cartas y al boton de UNO. Vuelven a aparecer
 * deslizando desde el borde, como en cualquier juego.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Un turno puede durar 20 s sin que nadie toque la pantalla.
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    private void immersive() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        View decor = getWindow().getDecorView();
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), decor);
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
}
`);

// 4. Firma de publicacion leida de keystore.properties, que no esta en el
//    repositorio. Sin ese archivo, assembleRelease sale sin firmar: ver README.
sustituir('android/app/build.gradle', [
  [`apply plugin: 'com.android.application'

android {`,
   `apply plugin: 'com.android.application'

// Firma de publicacion. Las claves NO viven en el repositorio: se leen de
// keystore.properties, que cada quien crea en esta carpeta (ver
// packaging/README.md). Sin ese archivo, assembleRelease sale sin firmar y
// Android no lo instala: es a proposito, para no firmar con una clave de
// mentira que luego impide actualizar la aplicacion.
def keystoreFile = rootProject.file('keystore.properties')
def keystoreProps = new Properties()
if (keystoreFile.exists()) keystoreFile.withInputStream { keystoreProps.load(it) }

android {`],
  [`    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
        }
    }`,
   `    signingConfigs {
        if (keystoreProps['storeFile']) {
            release {
                storeFile rootProject.file(keystoreProps['storeFile'])
                storePassword keystoreProps['storePassword']
                keyAlias keystoreProps['keyAlias']
                keyPassword keystoreProps['keyPassword']
            }
        }
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'
            if (keystoreProps['storeFile']) signingConfig signingConfigs.release
        }
    }`],
]);

// 5. Plantilla de las claves de firma, para copiar y rellenar.
escribir('android/keystore.properties.ejemplo',
`# Copia este archivo como keystore.properties (en esta misma carpeta) y rellena
# los valores. NO lo subas a ningun repositorio: con esa clave se firma la
# aplicacion, y si se pierde no se puede volver a actualizar en Google Play.
#
# Para crear la clave (una sola vez):
#   keytool -genkeypair -v -keystore cartas-locas.keystore \\
#           -alias cartas-locas -keyalg RSA -keysize 2048 -validity 10000
#
storeFile=cartas-locas.keystore
storePassword=TU_CONTRASENA
keyAlias=cartas-locas
keyPassword=TU_CONTRASENA
`);

console.log(cambios ? `${cambios} archivos ajustados.` : 'ya estaba todo puesto.');
console.log('Los iconos y la pantalla de arranque se generan aparte, desde la raiz:');
console.log('  node tools/make_android_res.mjs');
