# Cartas Locas 3D

Juego de cartas 3D en navegador basado en UNO Clasico y UNO Show 'Em No Mercy.
Se juega sobre la curva de un planeta, o dentro de una sala, a elegir entre 16
escenarios que se cambian en mitad de la partida sin perderla. Motor:
**Three.js** (WebGL 2). Interfaz en espanol. Sin dependencias en tiempo de
ejecucion: `three` va incluido en `vendor/`.

## Jugar

```bash
python3 -m http.server 8080
```

Abrir `http://localhost:8080`. Requiere servirlo por HTTP (los modulos ES no
funcionan con `file://`).

## Pruebas

```bash
npm install          # solo hace falta para el servidor y sus pruebas
npm run pruebas      # las tres tandas, una detras de otra
```

O por separado:

```bash
node tests/run_tests.mjs         # 61 pruebas de reglas + 3000 partidas de bots
node tests/run_net_tests.mjs     # 14 pruebas del protocolo de sala en el navegador
node tests/run_server_tests.mjs  # levanta el servidor y le conecta clientes de verdad
```

Las 3000 partidas (1000 Clasico, 1000 No Mercy, 1000 con reglas aleatorias)
comprueban el invariante de cartas en cada paso.

## Sala online

Hay dos sitios donde puede vivir una sala, y se elige en el vestibulo. El juego
es el mismo; cambia quien manda.

### Aqui mismo

Dentro de un artefacto de Claude, sobre la capacidad `room`. No hay nada que
instalar, y a cambio:

- manda una pestana, asi que si quien abrio la sala la cierra, la partida acaba;
- todos necesitan **permiso de edicion** sobre la pagina (con solo lectura el
  canal no deja enviar nada);
- las manos viajan cifradas una a una, porque el canal lo oye todo el mundo.

Detalles en `docs/decisions.md` (D-12 y D-13). Para probar varios clientes en la
misma maquina, abrir cada pestana con `?net=local`, que usa `BroadcastChannel`
en vez de la red.

### Mi servidor

Un servidor propio con autoridad. Aguanta que se vaya cualquiera, incluido quien
creo la sala: los asientos vacios los juegan bots y se puede volver en el minuto
siguiente a una caida. Es la unica forma de jugar en linea fuera de Claude —
desde GitHub Pages, por ejemplo.

```bash
npm install
npm run servidor
```

Y abrir **http://localhost:9080**. Nada mas: el servidor entrega tambien el
juego por ese mismo puerto, asi que el vestibulo ya viene con «Mi servidor»
elegido y su direccion puesta. El enlace de invitacion lleva el codigo y el
servidor, de modo que quien lo recibe no teclea nada.

Para jugar entre varias casas hace falta que esa maquina tenga direccion
publica. Si la pagina se sirve por `https`, el socket tiene que ser `wss://`:
un navegador en `https` no abre un socket sin cifrar. Como la pagina y el
socket comparten puerto, basta con poner un nginx o un Caddy con certificado
delante y quedan los dos cubiertos de una vez.

Solo se sirven los archivos del juego, segun la lista de `tools/files.mjs`.
El resto del repositorio — `.git`, `node_modules`, el propio servidor — no
existe para quien pida una URL.

Con `--sin-web` queda solo el socket, por si se prefiere servir la web aparte:

```bash
node server/server.mjs --port=9080 --sin-web
```

### Publicar el juego (Vercel, Pages…)

El juego es estatico, asi que vale cualquier alojamiento de archivos. Para
Vercel ya esta puesto `vercel.json`: al importar el repositorio no hay que
tocar ningun ajuste. Compila con `tools/build_sw.mjs` + `tools/build_dist.mjs`
y publica `dist/`, que lleva solo el juego — ni `server/`, ni `docs/`, ni
utilidades.

Ahi se juega contra bots, con el juego instalable y sin conexion. Para la sala
hace falta ademas un servidor, porque un alojamiento de archivos no mantiene
conexiones: en el vestibulo se escribe su direccion una vez y queda guardada.

**GitHub Pages y Vercel no valen para alojar el servidor**: entregan archivos,
no mantienen conexiones. (Vercel admite WebSockets desde octubre de 2026, pero
corta cada conexion al agotarse la duracion de la funcion —300 s en el plan
gratuito— y no garantiza volver a la misma instancia, que es justo lo que un
servidor con autoridad necesita.)

#### Alojar la sala en Render

`render.yaml` deja el repositorio listo: en Render, **New > Blueprint**, se elige
este repositorio y se despliega. Queda en
`https://<nombre>.onrender.com`, y esa es la direccion que se escribe en el
vestibulo, una sola vez.

El plan gratuito duerme el servicio a los 15 minutos sin visitas. El juego lo
tiene en cuenta: antes de rendirse llama a `/salud` y espera hasta 75 segundos,
avisando de que esta despertando. El primero en entrar espera medio minuto; los
demas no notan nada.

Si jugais desde Europa, conviene descomentar `region: frankfurt` en
`render.yaml`: en un juego en tiempo real la distancia se nota.

`/salud` devuelve `{estado, salas, en_pie_desde_hace_s}`. No dice quien juega ni
a que, solo cuantas salas hay abiertas.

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
  world3d.js        la escena entera: planeta, escenario, cartas y camara
  scenarios.js      los 16 escenarios y sus texturas de cielo y suelo
  card_tex.js       caras y reversos de carta pintados a canvas
  hud.js            lo que va encima en 2D: avatares, avisos y paneles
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
assets/             cartas en SVG para el menu e iconos de la aplicacion
```

La logica (`card_data`, `rule_settings`, `deck_builder`, `game_state`,
`rules_engine`, `bot_ai`, `game_session`, `rng`) no importa three.js ni toca el
DOM: corre igual en el navegador, en Node y en el servidor.

### Publicado

| | |
|---|---|
| Juego | <https://cartas-locas-3d.vercel.app/> |
| Sala  | `cartas-locas-sala.onrender.com` |

Se abre el juego, se pulsa **Sala online**, se escribe esa direccion una vez (se
queda guardada) y se crea la sala. El enlace de invitacion lleva ya el codigo y
el servidor, asi que a quien lo reciba no le hace falta escribir nada.

Contra bots se juega sin servidor ninguno, y tambien sin conexion.
