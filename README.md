# Cartas Locas 3D

Juego de cartas 3D en navegador basado en UNO Clasico y UNO Show 'Em No Mercy.
Motor: **Three.js** (WebGL 2). Interfaz en espanol. Sin dependencias en tiempo de
ejecucion: `three` va incluido en `vendor/`.

## Jugar

```bash
python3 -m http.server 8080
```

Abrir `http://localhost:8080`. Requiere servirlo por HTTP (los modulos ES no
funcionan con `file://`).

## Pruebas

```bash
node tests/run_tests.mjs      # 61 pruebas de reglas + 3000 partidas de bots
node tests/run_net_tests.mjs  # 14 pruebas del protocolo de sala online
```

Las 3000 partidas (1000 Clasico, 1000 No Mercy, 1000 con reglas aleatorias)
comprueban el invariante de cartas en cada paso.

## Sala online

Dentro de un artefacto de Claude, el canal es la capacidad `room` y el anfitrion
es la autoridad: ver `docs/decisions.md` (D-12). Todos los participantes
necesitan permiso de edicion sobre la pagina.

Para probar varios clientes en la misma maquina, abrir cada pestana con
`?net=local` (usa `BroadcastChannel` en vez de la red).

Tambien se incluye un servidor dedicado, por si se prefiere esa arquitectura:

```bash
npm install ws
node server/server.mjs --port=9080
```

## Instalar

Se instala desde el propio navegador (icono, pantalla completa, sin conexion), y
hay proyectos de Android y escritorio. Instrucciones en `packaging/README.md`.

```bash
node tools/build_sw.mjs                    # tras cualquier cambio
cd packaging/android && npm install && npm run nativo && npm run apk
cd packaging/desktop && npm install && npm run dist:linux
```

El proyecto nativo de Android y los iconos de escritorio no estan en el
repositorio: se generan (`npm run nativo`, `tools/make_desktop_icons.mjs`).

## Estructura

```
src/
  card_data.js      definicion de carta y unica funcion de ruta de textura
  rule_settings.js  reglas, presets Clasico y No Mercy, validacion
  deck_builder.js   mazos de 108 y 160 cartas
  game_state.js     datos puros de una partida
  rules_engine.js   validacion de intenciones -> eventos
  bot_ai.js         bots
  game_session.js   partida completa: estado + reglas + temporizadores + bots
  table3d.js        vista 3D
  hud.js            HUD 2D
  main.js           pantallas y bucle
  net_room.js       transporte de la sala (capacidad `room` o BroadcastChannel)
  secret_hand.js    manos privadas: ECDH P-256 + AES-GCM
  network_manager.js protocolo de sala: vestibulo, intenciones, eventos, espejo
  pwa.js            instalacion y uso sin conexion
server/             servidor dedicado autoritativo (alternativa)
tools/              generadores: sw.js, dist/, iconos
packaging/          Android (Capacitor) y escritorio (Electron)
tests/              pruebas
docs/               progress.md y decisions.md
assets/             SVG originales e iconos de la aplicacion
```

La logica (`card_data`, `rule_settings`, `deck_builder`, `game_state`,
`rules_engine`, `bot_ai`, `game_session`, `rng`) no importa three.js ni toca el
DOM: corre igual en el navegador, en Node y en el servidor.
