# Progreso

## Hito 0 — Inspeccion · HECHO
- 75 SVG presentes, ninguno usa `<text>`. No falta ningun asset del manifiesto.
- Riesgo detectado y resuelto: Godot + `godot-mcp` descartado (ver `decisions.md`, D-01).

## Hito 1 — Configuracion, datos y mazos · HECHO
- `src/card_data.js`, `src/rule_settings.js`, `src/deck_builder.js`, `src/rng.js`.
- Pruebas: 108 y 160 cartas, composicion por color, rutas de textura existentes,
  ids unicos, `to_dict`/`from_dict` con validacion de rangos.

## Hito 2 — Motor, sesion y bots · HECHO
- `src/game_state.js`, `src/rules_engine.js`, `src/bot_ai.js`, `src/game_session.js`.
- 61 pruebas en verde, seccion 13 cubierta.
- 1000 partidas Clasico (max 241 pasos), 1000 No Mercy (max 466) y 1000 con reglas
  aleatorias; 1 de las 3000 alcanza el limite de 5000 turnos. Invariante de cartas
  comprobado en cada paso de cada partida.

## Hito 3 — Mesa 3D, cartas, asientos y animaciones · HECHO
- `src/table3d.js`: mesa, aro de turno, mazo con grosor proporcional, descarte,
  rivales boca abajo, vuelo en arco, particulas y sacudida de camara.
- Verificado con 2, 3 y 4 asientos, en 1280x720 y en 844x390 (movil horizontal).

## Hito 4 — Menu, reglas, HUD y un jugador · HECHO
- `index.html`, `styles.css`, `src/hud.js`, `src/main.js`, `src/audio_manager.js`.
- Partidas completas en Clasico, No Mercy y Personalizado contra 1, 2 o 3 bots.

## Hito 5 — Servidor, salas, sincronizacion y reconexion · HECHO
- `server/server.mjs`, servidor autoritativo con salas, RPC de la seccion 10.2,
  `seq_id`, manos privadas, bots por asiento desconectado, herencia de anfitrion,
  reconexion de 60 s y cierre de sala vacia. Para quien se lo monte en su maquina.
- `src/net_room.js`, transporte sobre la capacidad `room` del artefacto, con
  codigos de sala de 6 caracteres, `?room=CODIGO` y un transporte de pruebas por
  `BroadcastChannel` (`?net=local`) para abrir varios clientes en la misma maquina.
- `src/secret_hand.js`, manos privadas con ECDH P-256 + AES-GCM.
- `src/network_manager.js`, el protocolo: vestibulo, intenciones, eventos con
  `seq`, redaccion de la semilla y de la carta robada, espejo del estado en el
  cliente, resincronizacion, bots que cubren sillas y herencia de sala.
- Vestibulo completo: nombre, crear, unirse por codigo o enlace, lista de
  jugadores con quien esta conectado, sillas de 2 a 4, reglas del anfitrion y
  "Copiar invitacion" (con enlace seleccionable si no hay portapapeles).
- Decision de arquitectura en D-12: el anfitrion es la autoridad, porque dentro
  de un artefacto no hay servidor. Manos privadas en D-13.

## Hito 6 — Audio, efectos y exportaciones · HECHO
- Audio generado por script, particulas, sacudida de camara.
- Web instalable: `manifest.webmanifest`, `sw.js` generado por
  `tools/build_sw.mjs` (102 archivos) y boton "Instalar en este dispositivo".
  Probado: se recarga y se juega una partida entera sin conexion.
- Android: `packaging/android`, Capacitor + Gradle. APK de 16 MB compilado, con
  permiso `INTERNET`, horizontal, pantalla completa inmersiva, iconos propios,
  `minSdk 23` / `targetSdk 35`. Sin emulador aqui: ver D-15.
- Escritorio: `packaging/desktop`, Electron. AppImage y tar.gz de Linux
  compilados y ejecutados; instaladores de Windows y macOS se generan en su
  propio sistema.
- Las tres parten de `tools/build_dist.mjs`, que copia solo lo que se publica.
  Instrucciones completas en `packaging/README.md`.
- Aviso de fallo visible y copiable (D-16), para poder diagnosticar en un movil
  donde no hay consola. El APK de depuracion se abre desde `chrome://inspect`.

## Errores conocidos
- 1 de cada ~1000 partidas con reglas aleatorias llega al limite de 5000 turnos.
  No es un bloqueo: son combinaciones sin Piedad y sin robo forzado en las que los
  bots reciclan el mazo muchas veces. Queda registrado, como pide la seccion 13.
- En la sala «aqui mismo» (dentro de Claude), si quien la creo cierra la pestana
  con la partida empezada, nadie puede continuarla: el estado privado se va con
  el. Los demas reciben el aviso y vuelven al menu. En el vestibulo si hay
  herencia de sala. Con «mi servidor» esto no pasa: ver D-17.
- La sala «aqui mismo» necesita que todos tengan permiso de edicion sobre la
  pagina: la capacidad `room` no deja emitir a un lector. Sin eso, el vestibulo
  lo dice. Con «mi servidor» no hace falta ningun permiso.
- El servidor no se despliega solo: hay que levantarlo en una maquina que acepte
  conexiones permanentes. GitHub Pages sirve el juego, pero no el servidor.
- El servidor no guarda nada entre arranques: las salas viven en memoria y una
  sala vacia se borra al minuto.
- El APK compila pero no se ha ejecutado en un movil de verdad: este contenedor
  no tiene KVM y no hay emulador. Detalle en D-15.

## Como probarlo
```
cd uno3d
npm install                     # ws, solo para el servidor
node tests/run_tests.mjs        # 61 pruebas + 3000 partidas de bots
node tests/run_net_tests.mjs    # 14 pruebas de la sala en el navegador
node tests/run_server_tests.mjs # 28 pruebas contra el servidor de verdad
node server/server.mjs --port=9080   # servidor dedicado, para jugar fuera de Claude
node tools/build_sw.mjs        # regenera la cache sin conexion tras cambiar algo
python3 -m http.server 8080     # o cualquier servidor estatico
```
Y abrir `http://localhost:8080`.
