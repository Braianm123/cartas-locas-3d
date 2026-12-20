# Empaquetado

El juego es una pagina. De ahi salen las tres formas de instalarlo, y las tres
comen del mismo sitio: `tools/build_dist.mjs` copia a una carpeta exactamente
los archivos que se publican, ni uno mas. Si se anade una carta o un modulo, no
hay ninguna lista que actualizar a mano.

| | Que es | Firma | Probado aqui |
|---|---|---|---|
| Web / PWA | La propia pagina, instalable desde el navegador | no hace falta | si, incluido sin conexion |
| `packaging/android` | APK con Capacitor (WebView) | hace falta para publicar | APK compilado; no ejecutado en un movil |
| `packaging/desktop` | Windows, Linux y macOS con Electron | opcional | si, AppImage ejecutado |

---

## 1. Web, e instalable sin tienda

No hay nada que compilar. Se sirve la carpeta del proyecto por HTTPS y el
navegador ofrece instalar: queda con su icono, a pantalla completa y funciona
sin conexion.

```bash
node tools/build_sw.mjs     # tras cualquier cambio: regenera la lista de archivos
python3 -m http.server 8080
```

- `manifest.webmanifest` lleva nombre, iconos, color, horizontal y dos accesos
  directos (un jugador / sala online).
- `sw.js` se **genera**, no se escribe: `tools/build_sw.mjs` recorre el proyecto,
  lista los 102 archivos y calcula una version a partir del contenido, asi que
  el navegador cambia de cache sola cuando cambia algo.
- El boton "Instalar en este dispositivo" del menu solo aparece cuando el
  navegador lo ofrece de verdad.
- Hace falta HTTPS (o `localhost`). Con `file://` no hay service worker, y
  dentro de un artefacto tampoco: el juego funciona igual, solo que sin instalar.

## 2. Android (APK)

Necesita, **en la maquina de quien compile**:

- Java 17 o mas (aqui se uso OpenJDK 21).
- Android SDK con `platforms;android-35`, `build-tools;35.0.0` y `platform-tools`,
  y la variable `ANDROID_HOME` apuntando a su carpeta. Se instala con Android
  Studio, o con las herramientas de linea de comandos:

  ```bash
  export ANDROID_HOME=$HOME/android-sdk
  export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
  yes | sdkmanager --licenses
  sdkmanager "platform-tools" "platforms;android-35" "build-tools;35.0.0"
  ```

Compilar:

```bash
cd packaging/android
npm install
npm run nativo       # solo la primera vez: crea android/ y le aplica los ajustes
npm run apk          # android/app/build/outputs/apk/debug/app-debug.apk
```

La carpeta `android/` **no esta en el repositorio**: la genera Capacitor y son
cientos de archivos de Gradle que no hemos escrito. `npm run nativo` la crea y
le aplica encima lo del juego:

- `ajustes_nativos.mjs` — manifiesto, tema, actividad y firma. Se puede ejecutar
  las veces que haga falta; si ya esta puesto, no toca nada. Si algun dia
  Capacitor cambia su plantilla, el script **falla diciendo que texto no
  encuentra**, en vez de dejar el ajuste a medias sin avisar.
- `tools/make_android_res.mjs` (desde la raiz) — iconos y pantalla de arranque.

Despues, `npm run apk` copia la web a `www/`, sincroniza con `cap sync`, vuelve
a aplicar los ajustes y lanza Gradle. Para instalarlo en un movil conectado por
USB con depuracion activada:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Lo que ya viene puesto:

- Permiso `INTERNET` (seccion 12 del encargo), y ningun otro.
- `screenOrientation="sensorLandscape"`: horizontal, en los dos sentidos.
- Pantalla completa inmersiva y pantalla que no se apaga, en `MainActivity.java`.
  Un turno dura 20 s sin que nadie toque nada.
- `allowBackup="false"`: no hay nada que merezca viajar a la nube.
- Iconos y pantalla de arranque del juego, generados con
  `node tools/make_android_res.mjs` (se vuelve a ejecutar si cambia el arte).
- `minSdk 23` (Android 6) y `targetSdk 35`.

### Firmar para publicar

`npm run apk:release` sale **sin firmar** a proposito: firmar con una clave de
mentira impide actualizar la aplicacion despues. Para firmarla de verdad:

```bash
cd packaging/android/android
keytool -genkeypair -v -keystore cartas-locas.keystore \
        -alias cartas-locas -keyalg RSA -keysize 2048 -validity 10000
cp keystore.properties.ejemplo keystore.properties   # y rellenar
cd .. && npm run apk:release
```

`keystore.properties` y el `.keystore` estan en `.gitignore`. Esa clave no se
puede perder ni rehacer: sin ella, Google Play no acepta una actualizacion de la
misma aplicacion.

## 3. Escritorio (Windows, Linux, macOS)

```bash
cd packaging/desktop
npm install
node ../../tools/make_desktop_icons.mjs   # solo la primera vez
npm start            # abre el juego en una ventana, para probar
npm run dist:linux   # AppImage + tar.gz en salida/
npm run dist:win     # instalador NSIS + portable
npm run dist         # lo del sistema en el que se ejecute
```

- La ventana abre a 1280x720, sin barra de menus y con el fondo del juego, para
  que no parpadee en blanco al arrancar.
- La pagina va sin Node, aislada y en sandbox: solo dibuja. Si el juego ofrece
  un enlace, lo abre el navegador del sistema, no la ventana.
- `backgroundThrottling: false`: una partida con bots sigue corriendo aunque la
  ventana pierda el foco.
- Cada sistema se compila en el suyo. Un `.dmg` de macOS necesita macOS, y los
  instaladores de Windows firmados necesitan un certificado de firma de codigo.

---

## Donde se queda cada cosa

```
packaging/android/www/            copia de la web (generada, no se edita)
packaging/android/android/        proyecto nativo de Capacitor
packaging/desktop/app/            copia de la web (generada, no se edita)
packaging/desktop/salida/         AppImage, tar.gz, instaladores
```

Todas se regeneran solas y estan en `.gitignore`, igual que
`packaging/android/android/`, `packaging/desktop/iconos/` y cualquier `.keystore`.

El APK de depuracion se puede inspeccionar desde `chrome://inspect` con el movil
conectado por USB: dentro de la aplicacion no hay consola, pero ahi si.
