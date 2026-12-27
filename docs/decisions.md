# Decisiones

Registro de decisiones tomadas donde el documento maestro dejaba margen, o donde
la plataforma elegida obligaba a traducir un concepto de Godot.

## D-01 · Motor: Three.js en navegador en lugar de Godot 4.3
El documento describe Godot + `godot-mcp`. Se cambia a **Three.js (WebGL 2, r171)
sobre un servidor estatico**, por peticion explicita del usuario: el flujo con
`godot-mcp` consumia demasiados tokens y acumulaba errores del binario C++.
Todo lo demas del documento se respeta. Equivalencias aplicadas:

| Documento (Godot) | Implementacion (web) |
|---|---|
| `gl_compatibility` | WebGL 2 (`WebGLRenderer`, sin sombras) |
| Viewport 1280x720, `canvas_items`, `expand` | Canvas a pantalla completa + HUD DOM que escala con `clamp()` |
| `emulate_mouse_from_touch` | Pointer Events unificados (raton y tactil en el mismo camino) |
| Autoloads (`GameManager`, `AudioManager`) | Modulos ES singleton (`main.js`, `audio_manager.js`) |
| `RefCounted` para logica pura | Clases JS sin dependencias de DOM ni de three.js |
| `CylinderMesh`, `PlaneMesh`, `QuadMesh` | `CylinderGeometry`, `PlaneGeometry` |
| `ALPHA_SCISSOR = 0.5` | `alphaTest: 0.5` |
| `CPUParticles3D` | `THREE.Points` con velocidades por particula |
| `AudioStreamWAV` generado por script | WebAudio: osciladores y buffers de ruido generados por script |
| `--headless -s res://tests/run_tests.gd` | `node tests/run_tests.mjs` (sin DOM, sin three.js, salida 0/1) |
| `WebSocketMultiplayerPeer` + servidor Godot headless | `ws` + servidor Node headless, misma arquitectura autoritativa y mismos nombres de RPC |

## D-02 · Importacion de SVG
Godot necesita `svg/scale = 2.5`. En navegador el SVG se usa como textura
vectorial directa, asi que no hay escala de importacion: la carta se rasteriza
al tamano que pida la GPU. Se verifico que ninguno de los 75 SVG usa `<text>`.

## D-03 · Toque en el mazo
Se implementa tal como pide la seccion 8.2: rayo de la camara cortado contra el
plano de la cara superior del mazo y comprobacion de rectangulo. Sin colisionadores.

## D-04 · Banner de turno ajeno
La seccion 9.2 lista tres textos de banner. Se anade un cuarto, `TURNO DE <NOMBRE>`,
porque sin el la pantalla queda sin indicacion de a quien le toca cuando no es
el turno local. Es puramente informativo.

## D-05 · Respuesta automatica a la acumulacion
La seccion 6.6 dice que quien no tiene respuesta roba el total. Se resuelve en el
motor: si al llegarle la acumulacion el jugador no tiene ninguna carta de robo
valida, roba automaticamente y pierde el turno, sin esperar a que toque el mazo.

## D-06 · Reversa +4 con dos jugadores
La seccion 6.4 dice que REVERSE con 2 jugadores activos equivale a SKIP, y el
ejemplo de la 6.4 exige que con reversa +4 el turno vuelva al lanzador. Se aplica
por tanto la misma equivalencia a `WILD_REVERSE_DRAW_FOUR`. Cubierto por prueba.

## D-07 · Titulo del juego
`GAME_TITLE` vive en `src/config.js`. Valor actual: `CARTAS LOCAS 3D`. El nombre
"UNO" es marca registrada de Mattel, asi que no se usa como titulo del producto.

## D-08 · Camara
La camara es fija en `(0, 8.0, 6.5)` con FOV 42, como pide la seccion 8.1. Solo
se aleja (y se desplaza con `setViewOffset`) cuando la mesa no cabria: encaje
horizontal (en vertical el FOV horizontal es estrecho), aspecto menor que 1.5, o
banda libre entre el banner y la mano demasiado baja (moviles 20:9 en
horizontal). Es el ajuste que la propia seccion 8.1 autoriza. La niebla de la
escena se calcula desde la distancia real de la camara, no con valores fijos: con
valores fijos, al alejarse en vertical la mesa entera quedaba dentro de la
niebla y la pantalla salia practicamente negra.

## D-09 · Online
El servidor dedicado existe y es autoritativo (`server/server.mjs`), con los
mismos nombres de RPC de la seccion 10.2, codigos de sala de 6 caracteres del
alfabeto indicado, `seq_id` por sala, manos privadas y reconexion de 60 s. El
**cliente** online todavia no esta conectado a esa capa: es el Hito 5.

## D-10 · Pulido 3D y animaciones
- Reparto animado al empezar la ronda: las 7 cartas de cada jugador salen del
  mazo, asiento por asiento, y el mazo adelgaza carta a carta. Una espera por
  vuelta (no por carta) para que con 4 jugadores dure lo mismo que con 2.
- Las cartas en vuelo hacia la mano local eligen su distancia a la camara para
  verse del mismo tamano que la carta 2D de la mano (`screen_to_world_sized`):
  antes se fijaba a 3,4 unidades y salian enormes.
- Las cartas de los rivales se dibujan al 62 % y casi planas: de frente competian
  con el descarte.
- El aro de sentido se abrio a 6,0 unidades para rodear mazo y descarte en vez
  de cruzarlos, y bajo opacidad.
- Geometrias y materiales de carta se comparten en cache por ruta de textura.
- Sombras falsas (quad con degradado radial) bajo mazo, descarte, abanicos y
  cada carta en vuelo; sin shadow maps, como pide la seccion 8.

## D-11 · Mano: estado visual en CSS, no en linea
`--lift`, `--sc` y el `z-index` de cada carta viven ahora en la hoja de estilos
(`.pcard`, `.pcard:hover` dentro de `@media (hover:hover)`, `.pcard.sel`). Antes
se escribian como estilo en linea desde `render_hand`, y el estilo en linea gana
a las reglas de la hoja: la carta levantada por el raton volvia a bajar en cada
sincronizacion, y ni el hover ni la seleccion conseguian ponerla por delante de
sus vecinas. El orden base del abanico viaja en `--z`.

Ademas, la banda de la mano usa `overflow:visible`. Tenia `overflow-x:auto` con
`overflow-y:visible`, pero en CSS basta que un eje no sea `visible` para que el
otro deje de serlo: la carta elegida, que sube 30 px y crece un 15 %, se cortaba
por arriba. El desplazamiento horizontal no hacia falta, porque `render_hand` ya
ajusta el solape para que el abanico entre siempre en el ancho disponible.

Una jugada invalida ya no solo suena: la carta se sacude (`.pcard.nope`).

## D-12 · Sala online: el anfitrion es la autoridad, no un servidor
La seccion 10.1 pide un servidor dedicado y autoritativo. Dentro de un artefacto
de Claude no hay donde alojarlo: la unica via de comunicacion entre quienes
tienen la pagina abierta es la capacidad `room`, una emision a todos los
presentes, sin servidor ni persistencia. Decision: **el anfitrion es un
navegador autoritativo**. Quien crea la sala ejecuta el `GameSession` real y
aplica las reglas; los demas solo mandan intenciones y pintan lo que reciben.

Lo demas de la seccion 10 se mantiene tal cual: nombres de RPC como temas del
canal (`hello`, `lobby`, `intent`, `events`, `full`), `seq_id` por sala, codigos
de 6 caracteres del alfabeto sin ambiguedades, manos privadas, bots que cubren
la silla de quien se va, herencia de anfitrion y plazo de vuelta de 60 s.

El servidor dedicado sigue en `server/server.mjs` y no se ha tocado: quien
prefiera la arquitectura original lo arranca y juega contra el. Son dos
transportes del mismo protocolo, no dos juegos.

Consecuencias que el jugador nota, y que el vestibulo dice:
- Quien crea la sala no puede cerrar la pestana: si se va con la partida
  empezada, nadie puede continuarla (el estado privado se va con el). En el
  vestibulo, en cambio, la sala la hereda el humano conectado mas antiguo.
- Los temas de evento de `room` son solo para administradores salvo que se
  declaren como `"interact"`, y aun asi **un lector no puede emitir**: todos los
  participantes necesitan permiso de edicion sobre la pagina.

## D-13 · Manos privadas sobre un canal de emision
El canal llega a todos, asi que mandar la mano de cada uno en claro seria
ensenarsela a la mesa entera. `src/secret_hand.js` acuerda una clave por pareja
con ECDH P-256 y cierra cada mano con AES-GCM: los demas ven el sobre, no el
contenido. Ademas, antes de emitir, `redact()` saca de los eventos la semilla
del mazo (`round_started.seed`, que permitiria reconstruir el orden entero de la
baraja) y la carta robada (`card_drawn`, `drawn_playable`), que viaja solo
dentro del sobre de quien la roba. El estado publico lleva numeros de cartas, no
identidades: en el espejo del cliente las manos ajenas y el mazo son cartas
anonimas.

El anfitrion conoce todas las manos por fuerza: es quien aplica las reglas. Eso
no se puede evitar sin servidor dedicado.

Dos cosas que las pruebas encontraron y conviene no repetir:
- La cache de claves compartidas estaba indexada solo por la clave publica del
  otro, asi que un tercero que derivase contra la misma clave del anfitrion
  reutilizaba la clave AES y abria el sobre ajeno. Ahora la cache cuelga de un
  `WeakMap` con mi propia clave.
- El anfitrion se fiaba del remitente escrito dentro del mensaje (`d.from`) en
  vez del que informa el transporte. Con eso, cualquiera podia mandar una
  intencion en nombre de otro, y peor: declarar en `hello` el id de otro jugador
  junto a su propia clave publica, y conseguir que el anfitrion le cifrase a el
  la mano de esa persona. Ahora manda siempre el remitente del transporte.

## D-14 · Empaquetado: una web, tres instalaciones
La seccion 12 pide Web, Android y escritorio. El juego es una pagina, asi que
las tres salen de los mismos archivos en vez de mantener tres proyectos:
`tools/build_dist.mjs` copia a una carpeta exactamente lo que se publica y de
ahi comen Capacitor y Electron. No hay ninguna lista de archivos escrita a mano:
`tools/files.mjs` recorre el proyecto y de ahi salen tanto el `dist` como la
cache del service worker, para que no puedan separarse.

**Web.** Manifiesto + service worker: el navegador instala el juego sin tienda,
con su icono, a pantalla completa y jugable sin conexion. La seccion 12 pedia la
exportacion web "sin hilos" para no depender de las cabeceras COOP/COEP; aqui no
aplica, porque no se usa ni `SharedArrayBuffer` ni ningun worker: la pagina se
sirve con cabeceras normales desde cualquier sitio.

**Android.** Capacitor (WebView de Chrome). Se eligio frente a una aplicacion
nativa porque el juego ya es WebGL: el WebView es el mismo motor que el
navegador, asi que lo que se prueba en el escritorio es lo que corre en el
movil. Horizontal, pantalla completa inmersiva, pantalla que no se apaga y solo
el permiso `INTERNET`.

**Escritorio.** Electron, por lo mismo. La ventana carga la pagina sin Node,
aislada y en sandbox, y cualquier enlace sale al navegador del sistema.

El service worker **no** viaja dentro del APK ni de Electron (`SIN_SW=1`): ahi
los archivos ya son locales y una cache a medias solo estorba. Registrarlo
ademas imprimia un error en Electron, donde la pagina se abre con `file://` y
los service workers no existen.

## D-15 · Lo que no se pudo comprobar aqui, y por que
El encargo dice que si faltan SDK o firma hay que decirlo, no simularlo.

- **El APK se compila** (16 MB, `minSdk 23`, `targetSdk 35`, solo `INTERNET`,
  `screenOrientation=sensorLandscape`), pero **no se ha ejecutado en un movil**:
  este contenedor no tiene KVM, asi que no hay emulador. Lo que si se hizo:
  descomprimir el APK y jugar una partida con toques reales sobre los bytes de
  `assets/public/` que lleva dentro, en Chromium con pantalla y agente de un
  Android. Es el mismo motor que el WebView, pero no es un movil: eso queda por
  probar en uno de verdad.
- **El APK de publicacion sale sin firmar** a proposito. Firmar con una clave de
  mentira impide actualizar despues la aplicacion, asi que la clave la crea
  quien publique (`packaging/README.md`), y `keystore.properties` esta en
  `.gitignore`.
- **Windows y macOS no se compilaron**: cada sistema se empaqueta en el suyo.
  Aqui se compilo y se ejecuto el AppImage de Linux.
- Para bajar el SDK de Android hubo que permitir `dl.google.com` en la red de
  esta sesion; es de donde Google sirve el SDK y el plugin de Gradle.

## D-16 · Un aviso que se pueda leer y copiar
En el movil no hay consola. Si algo falla dentro del APK, lo unico que se ve es
una pantalla negra, y "no funciona" no es un informe de fallo. `index.html`
instala, **en linea y antes del modulo**, un guardian que escucha `error` y
`unhandledrejection` y pinta un panel con el mensaje, la pila, el navegador y la
resolucion, con un boton para copiarlo (y, si no hay portapapeles, lo deja
seleccionado). Va en linea a proposito: si `src/main.js` no llega a cargarse,
cualquier aviso que viviera dentro de el tampoco se cargaria.

Lo que no tapa la pantalla: un recurso que no carga. Esos eventos llegan sin
mensaje, no tumban la partida, y esconder la mesa por una carta que falta seria
peor que la falta. Solo se muestra el primer fallo; a partir de ahi, los errores
suelen ser consecuencia del primero.

Comprobado con cinco casos: partida normal (no aparece), excepcion lanzada
(aparece con pila), promesa rechazada (aparece), imagen que falta (no aparece) y
`getContext('webgl2')` devolviendo `null`, que da el mensaje concreto de WebGL
en vez de uno generico.

Ademas, `webContentsDebuggingEnabled` se quito de `capacitor.config.json`: estaba
fijado a `false` y eso apagaba la inspeccion tambien en las compilaciones de
depuracion. Sin esa linea, Capacitor hace lo correcto solo — el APK de
depuracion se puede abrir desde `chrome://inspect` y el de publicacion no.

## D-17 · La sala tambien funciona fuera de Claude

Hasta aqui la sala en linea vivia sobre el canal `room` del artefacto de Claude.
Eso tiene dos pegas que no se arreglan ajustando codigo: fuera del artefacto el
canal no existe, asi que en GitHub Pages o en cualquier dominio propio el boton
de sala no haria nada; y dentro del artefacto manda una pestana, de modo que si
quien abrio la sala la cierra, la partida muere.

Ahora hay dos caminos y el jugador elige en el vestibulo:

- **Aqui mismo.** Lo de antes. Cero instalacion, y a cambio manda una pestana y
  todos necesitan permiso de edicion sobre la pagina.
- **Mi servidor.** `server/server.mjs`, que ya existia desde el Hito 5 y estaba
  escrito pero sin cliente. Hay que levantarlo, y a cambio la partida aguanta
  que se vaya cualquiera, incluido quien la creo.

### Por que un servidor con autoridad y no un simple repetidor

Lo facil habria sido un repetidor tonto que reparta mensajes, dejando el mando
en una pestana. Se escribe en una tarde y no habria tocado nada del cliente.
Pero eso solo mueve el problema de sitio: el repetidor sobrevive, la partida no.
El servidor que ya estaba escrito guarda el mazo, reparte, cronometra y resuelve
las jugadas, asi que la mesa es suya y no de nadie que pueda cerrar una ventana.

Ademas se gana algo que el canal del artefacto no podia dar: como cada jugador
tiene su propio cable, las manos no necesitan cifrarse una a una. Por el socket
de cada cual solo viaja lo suyo. El cifrado ECDH sigue en su sitio para el modo
«aqui mismo», donde el canal lo oye todo el mundo y hace falta de verdad.

### Como encaja sin duplicar el juego

`src/server_room.js` ofrece a `src/main.js` exactamente la misma superficie que
`src/network_manager.js`, asi que el juego no sabe cual tiene delante. Las dos
reutilizan el mismo espejo.

Para no mantener dos versiones de «lo que un jugador puede ver», se saco a
`src/public_view.js`: lo usan el anfitrion del navegador y el servidor. Si cada
uno tuviera la suya, bastaria con que una creciera un campo para que el espejo
del otro dejara de cuadrar, y eso no se nota hasta que alguien juega.

Tambien hubo que separar dos ideas que antes eran una sola. `is_host` era a la
vez «aplico las reglas» y «mando en el vestibulo». Con servidor son cosas
distintas: manda el servidor, pero las reglas, las sillas y la salida siguen
siendo de quien abrio la sala. Ahora eso es `is_leader`, y la corona de la lista
lo sigue, de modo que si el creador se va, la corona cambia de sitio.

### Tres fallos que salieron al probarlo

1. **Volver tras una caida no funcionaba nunca.** El cierre ordenado — el
   normal: el navegador avisa al cerrar la pestana — no apuntaba la hora de
   salida. El socket se cerraba despues con el asiento ya desligado, asi que la
   fecha quedaba sin poner y al volver el servidor creia que la espera venia de
   1970 y lo daba por caducado.
2. **Quien volvia no sabia en que asiento se sentaba.** Lo primero que recibe
   es la lista de la sala, y montaba su espejo antes de que llegara el estado
   con su numero de asiento: veia cuantas cartas tenia cada cual, pero ninguna
   mano era la suya. El servidor le recuerda ahora el asiento al reconectar.
3. **La mesa se quedaba parada 20 segundos si alguien se iba en su propio
   turno.** El motor solo rearmaba el reloj al cambiar de turno, asi que un
   asiento que pasaba a bot a mitad de turno seguia esperando a una persona que
   ya no estaba hasta agotar el tiempo. Se arreglo en `GameSession.set_bot`,
   que es de los dos mundos: el mismo paron existia en la sala del navegador.

### Lo que se comprobo

28 pruebas de servidor (`tests/run_server_tests.mjs`) levantan el servidor de
verdad y le conectan clientes reales por WebSocket: privacidad de manos y mazo,
que la semilla no viaja, que fuera de turno no pasa nada, que una carta
inventada no cuela, que quien no manda no da la salida, que la sala se llena a
los cuatro, que el asiento vacio lo juega un bot y que se puede volver tras una
caida con la mano entera.

Y con dos navegadores de verdad contra un servidor de verdad: reparto en las dos
pantallas, manos ajenas anonimas, los dos espejos identicos tras 31 eventos, y
la prueba que importa — se cierra la pestana de quien creo la sala y la partida
no solo sigue, sino que termina y da ganador. Cero errores de consola.

### Lo que sigue sin estar

El servidor no se despliega solo. Hay que levantarlo en algun sitio que acepte
conexiones permanentes: GitHub Pages no sirve, porque solo entrega archivos.
Tampoco hay cuentas ni partidas guardadas: una sala vacia se borra al minuto.

### Anadido: el servidor sirve tambien el juego

Al ir a probarlo en local salieron dos pasos donde deberia haber uno: levantar
el servidor y, aparte, un servidor estatico para la pagina, con dos puertos que
hay que cuadrar a mano. Ahora el mismo puerto entrega las dos cosas, asi que
basta con abrir `http://localhost:9080`, y el vestibulo se rellena solo porque
la direccion del servidor es la de la propia pagina.

De paso resuelve el lio de los certificados: como pagina y socket comparten
origen, un proxy con TLS delante deja `https` y `wss` cubiertos de una vez, en
vez de tener que certificar dos sitios.

Lo que se sirve es una lista blanca, la de `tools/files.mjs`, no «todo lo que
no se escape de la carpeta». La diferencia importa: la primera version
comprobaba el `..` de toda la vida y aun asi entregaba `/.git/config` con un
200. Un `.git` publicado da la historia entera del proyecto y, si el remoto
lleva token en la URL, tambien el token. Con lista blanca, lo que no es del
juego simplemente no existe. Comprobado: `.git`, `node_modules`, `docs`,
`package.json` y el propio `server/` devuelven 404.

### Anadido: publicar el juego y la sala por separado

Vercel admite WebSockets desde octubre de 2026, asi que la primera idea fue
poner las dos cosas alli. No encaja: cada conexion muere cuando la funcion
agota su duracion maxima — 300 segundos en el plan gratuito — y el estado de
las salas vive en la memoria de una instancia que no esta garantizado que sea
la misma al volver. Un servidor con autoridad necesita justo lo contrario: un
proceso que siga en pie y recuerde la partida.

Asi que van separados. El juego es estatico y se publica donde sea (`vercel.json`
deja el repositorio listo para importar sin tocar ajustes); la sala pide un
proceso permanente en otro sitio.

De paso salio un fallo propio. Para que abrir `http://localhost:9080` dejara el
vestibulo listo, la pagina adivinaba la direccion del servidor mirando su propio
origen. En un alojamiento de archivos eso proponia como servidor a quien solo
sirve archivos: el vestibulo venia relleno con una direccion que nunca iba a
responder. Ahora no se adivina: el servidor marca el `index.html` que entrega
con `<meta name="cartas-locas-servidor">`, y sin esa marca la casilla sale vacia.

Comprobado sirviendo `dist/` como archivos estaticos, que es lo que hara Vercel:
el modo sale en «mi servidor» con la casilla vacia, «aqui mismo» explica que esa
pagina no es el artefacto, la partida contra bots reparte 7/7/7 con las 108
cartas en su sitio y el service worker se registra. Cero errores de consola.

### Anadido: alojar la sala, y el servidor que duerme

El juego y la sala van a sitios distintos porque necesitan cosas distintas: el
juego, un alojamiento de archivos; la sala, un proceso que siga en pie. Vercel
para lo primero, Render para lo segundo, con `render.yaml` para no rellenar
formularios.

Lo interesante fue el plan gratuito de Render: duerme el servicio a los 15
minutos y tarda cerca de medio minuto en levantarlo. Tal como estaba, el primero
en entrar a jugar habria visto «no se pudo conectar» y habria dado por roto algo
que solo estaba dormido. Ahora, si el socket no entra a la primera, se llama a
la puerta por HTTP (`/salud`) durante hasta 75 segundos y se avisa de que se
esta despertando — en gris, no en rojo, porque no es un fallo. Comprobado
apuntando a un puerto apagado y encendiendo el servidor a mitad de espera: entro
solo, tres segundos despues.

Ese mismo ensayo destapo un fallo que no tenia nada que ver y que era peor.
Quien abria una sala y esperaba no veia nunca su propio codigo: el servidor
manda la lista de la sala antes que el aviso con el asiento, asi que cuando
llegaba la lista todavia no habia codigo y el vestibulo se quedaba en el
formulario de entrada. Con mas gente dentro llegan mas listas y se arreglaba
solo, por eso no salio antes: las pruebas de dos navegadores lo tapaban. Pero
el caso normal — abro sala, copio el enlace, lo mando — estaba roto. Se repinta
tambien al recibir el asiento.

### Comprobado en produccion

Partida completa con la pagina servida desde Vercel y la sala en Render, por
`wss://`, con dos navegadores:

- sala creada en 1,1 s y codigo a la vista de quien la abrio;
- reparto de 7 a cada uno en las dos pantallas;
- en el cliente invitado, 14 cartas ajenas anonimas, mazo anonimo, semilla 0 y
  la mano propia entera;
- 35 eventos pintados en cada lado y los dos espejos identicos (mismo turno,
  sentido, color, carta de arriba, cuentas y mazo);
- cerrada la pestana de quien creo la sala, la partida siguio: de 37 a 79
  eventos.

Cero errores de consola en los dos navegadores.

## D-18 · Las cartas se arrastran, y la mesa responde al puntero

El juego se pilotaba con un clic (raton) o un deslizamiento hacia arriba
(tactil). Funcionaba, pero la carta no se movia hasta que ya estaba jugada: no
habia forma de cambiar de idea a medio gesto, ni de ver que carta llevabas.

Ahora la carta se coge y sigue al puntero, se endereza, se inclina hacia donde
va y el descarte enciende un halo mientras la llevas. Se suelta sobre la mesa y
se juega; se suelta en la mano y vuelve a su hueco.

Lo que no se ha tocado: el clic y el deslizamiento siguen haciendo exactamente
lo mismo que antes. Son tres caminos al mismo `cb.on_play`, que es el unico
sitio desde el que se juega una carta, local o en linea. Por eso el arrastre no
sabe nada de red: el embudo de intenciones de `main.js` ya decide si la jugada
se resuelve aqui o se manda al servidor.

**El transform en linea.** La primera version del arrastre no movia nada. La
carta lleva su `transform` escrito en el atributo `style` (lo calcula
`render_hand` para armar el abanico), y una regla de la hoja de estilos no
puede ganarle por mucho que se afine el selector. La solucion no fue pelear con
la especificidad sino dejar hueco: el `transform` en linea incluye ahora
`var(--dx,0px)` y `var(--dy,0px)`, que valen cero mientras nadie arrastre. El
mismo truco que ya usaba `--lift` para el realce del raton.

**Parallax y sacudida.** La camara sigue al raton de lejos. Antes la sacudida
escribia la posicion entera de la camara y al acabar volvia de golpe a casa, de
modo que no habia donde encajar nada mas; ahora las dos cosas se suman sobre la
posicion de reposo. En tactil no hay parallax: el dedo esta casi siempre sobre
una carta y la mesa bailaria sin que nadie lo pida. Quien pide menos movimiento
en su sistema (`prefers-reduced-motion`) tampoco lo lleva.

**Onda expansiva.** Las cartas que castigan o cortan el turno sueltan un anillo
que crece y se apaga desde el descarte. Cuesta un draw call y marca el sitio del
golpe, que es algo que mas particulas no hacen: llenan el aire, no senalan.

## D-19 · Identidad planetaria: la vista se tira entera y se rehace

El encargo fue claro: copiar el estilo grafico de un juego de referencia entero
(fondo, luz, brillo, animaciones de carta, rivales, entorno 3D y su selector de
escenarios) y conservar del nuestro solo cuatro cosas: la cantidad de jugadores,
las reglas, el multijugador y la forma de crear salas.

**Se borro `table3d.js` en vez de adaptarlo.** Eran 1295 lineas construidas
alrededor de una mesa plana vista desde arriba. La referencia juega sobre la
curva de un planeta de radio 12 cuyo centro esta bajo el tablero: cartas y
adornos se colocan por angulo sobre la esfera, no por coordenada en un plano. No
hay forma honesta de pasar de lo uno a lo otro editando; habria quedado una capa
de parches sobre una geometria que ya no servia. La logica (`rules_engine`,
`game_state`, `game_session`, `network_manager`, `server_room`, `secret_hand`)
no se toco ni una linea, y es la prueba de que valio la pena separarla en su
momento: 103 pruebas siguen pasando sin enterarse de que el juego cambio de
aspecto.

**La mano paso de DOM a 3D, y con ella se fue el arrastre de D-18.** En la
referencia el abanico son cartas de verdad, con grosor y bordes redondeados
(`ExtrudeGeometry`), que se levantan al pasar por encima. Se seleccionan con un
rayo desde la camara, no con eventos de raton sobre elementos. El arrastre que
describe D-18 ya no existe: se toca la carta y se juega. Lo que si se conservo
es su conclusion de fondo, que el gesto no sepa nada de red.

**Dos cosas que la referencia no resuelve y aqui si.** Llama a `addCloudTo` sin
definirla nunca, asi que sus nubes caian siempre al `catch`; aqui se
reconstruyo con cinco esferas de sombreado plano. Y su camara es fija, pensada
para una pantalla apaisada: en vertical los abanicos de los rivales se salian
por los lados. En vez de elegir un numero a ojo, `resize()` calcula a que
distancia hay que ponerse para que quepan los 6,9 de mundo que ocupan, y la mano
se aleja con la camara para quedarse siempre en el mismo sitio de la pantalla.

**El realce se perdia al redibujar.** Mientras el raton esta quieto sobre una
carta, un bot juega y `sync_hand` rehace los objetos de la mano. La carta
levantada era una malla ya desechada, y la nueva nacia en su sitio de reposo:
desde fuera parecia que el realce no funcionaba. `sync_hand` termina ahora
volviendo a preguntar que hay bajo el puntero, que no se ha movido.

## D-20 · El gesto vuelve: arrastrar la carta y girar la vista

D-18 describia un arrastre que vivia en el DOM. D-19 se llevo por delante esa
mano y con ella el arrastre: quedo solo el toque. Vuelve ahora, pero en 3D, y
con el movimiento de camara extendido al dedo.

**La carta se saca de la mano, no se mueve dentro de ella.** Al cogerla pasa al
`scene` con `attach`, que conserva su posicion en el mundo. Desde ahi se mueve
en coordenadas de mundo y no hay que pelearse con la inclinacion del abanico ni
con el orden de dibujo de las hermanas. Al soltarla vuelve del mismo modo. El
`attach` es la pieza clave: sin el habria que convertir a mano cada posicion
entre dos sistemas de coordenadas que ademas cambian de tamano con la ventana.

**Viaja por un plano, no por el aire.** Mientras se arrastra, la carta se
coloca donde el rayo del puntero corta un plano horizontal a y = 1.25. Asi va
siempre exactamente debajo del dedo en pantalla, sin hundirse en el planeta ni
alejarse por la perspectiva.

**Soltar es un gesto, no una punteria.** La jugada entra si la carta ha subido
mas de un 12 % del alto de la pantalla, no si cae dentro de una diana. Acertarle
al descarte con el pulgar en un movil seria pedir demasiado, y el unico sitio
al que puede ir una carta es el monton: no hay ambiguedad que resolver. El
descarte crece un 14 % en cuanto el gesto es suficiente, para que se vea antes
de soltar. Un toque seco sin arrastrar tambien juega: quien prefiera tocar no
tiene que aprender nada nuevo.

**Antes de soltar se pregunta, no se intenta.** `puede_jugar` repite la
comprobacion del motor sin ejecutar nada, porque al soltar hay que decidir si la
carta se va o vuelve a la mano *antes* de tocar el estado. Si entra, la malla se
esconde y vuelve a su hueco en el mismo fotograma, de modo que el repintado de
la mano la borra sin que se llegue a ver el salto; si no entra, vuelve y se
sacude.

**Y una red de seguridad**: si la mano se repinta en mitad de un arrastre
(porque un bot jugo, o porque llego un evento de la sala), la carta cogida
quedaria huerfana en la escena para siempre. `sync_hand` la borra antes de
rehacer nada.

**La camara con el dedo.** En raton la camara sigue al puntero de lejos, como
ya hacia. En tactil no hay puntero al que seguir, asi que arrastrar el fondo
—lo que no es ni carta ni mazo— gira la vista. El mismo gesto que en raton era
pasivo aqui es deliberado, que es justo lo que se quiere: el dedo esta casi
siempre sobre algo, y mover el mundo sin querer seria peor que no moverlo.
Quien pide menos movimiento en su sistema sigue sin llevar ninguno.

## D-21 · El tamaño de la mano se mide en pixeles, no en unidades de mundo

Las cartas de la mano se veian enormes en un monitor ancho: una ocupaba 293 px
de alto, el 41 % de la pantalla, cuando la del monton de descarte media 86. Tres
veces y media mas grandes, sin que nadie lo hubiera decidido.

La causa es la perspectiva, no un numero mal puesto. La mano esta a 8,8 de la
camara y la mesa a unos 15, asi que la misma carta sale al doble de tamano en
un sitio que en el otro. Encoger la geometria de la carta no arregla nada:
encoge tambien la del descarte y la de los rivales, y la proporcion entre ellas
se queda igual de mal.

Asi que el ajuste se hace donde se nota el problema, que es en pantalla.
`fit_hand` proyecta las cuatro esquinas de una carta y del abanico entero, mide
cuantos pixeles ocupan y escala la mano hasta que ninguna carta pase del 27 %
del alto ni el abanico del 92 % del ancho. En un monitor ancho manda el tope de
alto (la carta baja a 200 px, el 28 %); en un movil manda el de ancho, porque
una mano de siete cartas llega de lado a lado mucho antes de ser alta.

Dos detalles que parecian menores y no lo eran. Se miden las posiciones de
reposo guardadas, no las mallas: si se midiera la malla, realzar o arrastrar
una carta cambiaria la escala de toda la mano. Y en la cuenta entran el giro de
cada carta y su grosor, que es lo que separaba la medida de la realidad: sin
ellos el abanico se pasaba del tope un 8 % y en una pantalla estrecha eso son
los bordes cortados.

**La camara en vertical.** Se probaron tres distancias (2.0, 1.7 y 1.5 veces la
de reposo) y las tres dan practicamente la misma imagen, porque la separacion
de los rivales se recalcula sola y compensa. Al ser indiferente, se elige la mas
cercana de las tres que sigue cabiendo: 1.7, con la que la carta del descarte
se ve un 16 % mas grande y por tanto se lee mejor, que es lo unico que cambia.

## D-22 · La caché servía la versión anterior, y el abanico no era un abanico

Cinco arreglos de una tanda de pruebas en aparatos de verdad.

**El error que veían los invitados.** Quien entraba por el enlace se encontraba
`Cannot read properties of null (reading 'width')` en `table3d.js`, un archivo
que este proyecto borró hace tres commits. El servidor no tenía la culpa: ya
servía lo nuevo. La culpa era del service worker. La navegación iba por red, así
que el `index.html` llegaba nuevo; pero sus módulos salían de la caché, que
seguía teniendo el `main.js` anterior. HTML nuevo ejecutando código viejo, y ese
código buscaba un `<canvas id="canvas">` que ya no existe.

Lo que lo arregla es una regla: **el código de la aplicación va por red
primero**, la caché solo detrás por si no hay red. Es la única forma de que no
se mezclen dos versiones. Cuesta una ida y vuelta por archivo, que para 160 KB
de módulos es nada; las cartas, los iconos y three.js siguen yendo por caché
primero, que es donde está el peso de verdad.

Eso cura a quien entre a partir de ahora, pero no a quien ya tiene el service
worker anterior mandando: su siguiente carga todavía la sirve el viejo. Así que
el guardián de errores de `index.html` ahora **se repara solo**: si algo falla
*antes* de que la partida llegue a arrancar, borra las cachés, da de baja el
service worker y recarga. Una sola vez por pestaña, marcada en `sessionStorage`,
porque si el fallo no era ese, un bucle de recargas sería peor que el error. La
marca `window.__arrancado` distingue un fallo de arranque de uno posterior: un
error en mitad de una partida no borra nada, enseña el aviso de siempre.

**La carta que se quedaba flotando.** En el móvil, arrastrar una carta y
soltarla sin jugarla la dejaba en el aire. Los eventos del gesto se escuchaban
en el lienzo, y en un móvil el dedo se sale del lienzo o el navegador se lleva
el evento: el `pointerup` no llegaba nunca y el arrastre no terminaba. Ahora el
movimiento y el soltar se escuchan en la ventana, que siempre los recibe, y hay
dos redes más por debajo: `pointercancel`, y perder el foco o esconder la
pestaña. Comprobado soltando a medias, soltando sobre el borde de la pantalla y
cancelando el gesto: en los tres casos la carta vuelve a su hueco.

**El abanico.** Las cartas estaban casi en línea recta, con un giro de 0,12
radianes de punta a punta. Ahora giran de verdad alrededor de un eje a 7,4 por
debajo de la mano, como al sujetarlas con una sola mano. El paso entre cartas
se reparte y se limita, para que con quince cartas el abanico no se cierre sobre
sí mismo.

**Y el orden.** Robar una carta la metía donde cayera. Ahora la mano se ordena
por color y, dentro del color, por figura. Se ordena **una copia, solo para
verla**: el motor guarda las cartas en el orden en que llegaron y ese orden
importa para el reparto y para la sala, así que no se toca.

## D-23 · El tirón no estaba en el procesador, estaba en la tarjeta gráfica

El juego daba tirones al jugar o robar sin consumir apenas procesador ni
memoria, y al añadirse una carta no se veía entrar: había un corte y ya estaba
puesta. Las dos cosas eran el mismo fallo, y no se veía en ningún medidor de los
que se miran.

**`dispose_deep` destruía texturas que no eran suyas.** Al deshacerse de una
malla de carta liberaba su `map` si era un `CanvasTexture`, lo cual suena
prudente hasta que se recuerda que las caras de las cartas viven en una caché
compartida: la misma textura del cinco rojo la usan la mano, el abanico del
rival, el descarte y cada carta que vuela. Y el dorso lo comparten las ciento
ocho. Cada repintado de la mano las borraba de la memoria de vídeo, y al
fotograma siguiente había que volver a subirlas enteras.

Medido con las texturas vivas del renderizador: antes oscilaban entre 4 y 17 en
una misma partida —trece destruidas y resubidas—, ahora se quedan entre 14 y 16.
El peor fotograma pasó de 148 ms a 92, y el percentil 95 de 135 ms a 76. En un
ordenador sin tarjeta gráfica, que es donde se mide aquí; en uno normal el coste
era el mismo pero sobre 16 ms, que es exactamente la diferencia entre ir fluido
y dar tirones. Y no aparecía en el procesador ni en la memoria porque el trabajo
lo hacía la tarjeta.

Ahora las texturas compartidas se marcan al crearlas y `dispose_deep` las
respeta. Las del escenario, que sí son de usar y tirar, se siguen liberando al
cambiar de mapa.

**De paso pesan menos.** Se dibujan igual, en 512x768, pero se guardan a
320x480: la carta más grande que se llega a ver ocupa el 27 % del alto de la
pantalla, unos 700 píxeles físicos en un móvil de densidad 3, y el dibujo es
plano. Las 108 cartas bajan de 162 MB de memoria de vídeo a 66. Se escala el
lienzo y no las medidas: el dibujo sigue hablando en 512x768 y sale más pequeño.

**La mano ya no se tira y se rehace.** Cada cambio destruía las siete mallas y
construía siete nuevas, que es por lo que la carta robada aparecía en vez de
entrar. Ahora se reaprovechan por identificador: las que siguen ahí se deslizan
a su hueco nuevo, la que llega sube desde abajo creciendo, y solo se destruye la
que de verdad se fue.

**Y la carta suspendida.** Quedaba una forma de dejarla colgada que las redes
de D-22 no cubrían: apoyar un segundo dedo. El `pointerdown` nuevo empezaba otro
gesto, el de cámara, y el arrastre anterior se quedaba sin nadie que lo soltara.
Ahora el primer puntero manda hasta que levante y los demás se ignoran, con el
aviso de soltar atado a si hay arrastre vivo, no a quién lo encendió.

## D-24 · Todo el juego en un archivo, sin romper el de verdad

Hacía falta el código en un solo archivo para llevárselo a otro sitio.
`tools/build_single.mjs` lo genera: estilos, los 21 módulos, three.js y las
cuatro cartas del menú, dentro de un HTML que no pide nada por red y se abre
con doble clic. El proyecto sigue en archivos separados, que es como se trabaja;
el archivo único se genera y no se guarda en el repositorio.

Los módulos no se pueden pegar uno detrás de otro: varios declaran nombres
iguales (`$`, `wait`, `clamp`) porque cada uno tenía su propio ámbito. Así que
cada módulo entra en su propia función y deja lo que exporta en un registro, en
orden de dependencias. Es lo que hace un cargador de módulos, a mano y sin red.

Tres cosas salieron mal y merecen quedar escritas, porque las tres son trampas
que no se ven leyendo el código:

**`export{...}from"./core"`.** three.module.js vuelve a ofrecer medio core sin
llegar a declararlo. Quitando solo el `export{...}` quedaba un `from"./core";`
suelto, que es una cadena en mitad de la nada.

**`$&` dentro del código minificado.** Al meter el JavaScript con
`String.replace` y una cadena, `$&` significa «lo que acabas de encontrar»: la
etiqueta `<script>` entera apareció incrustada en mitad de un cálculo de
three.js. Se sustituye con una función, que no interpreta nada.

**Un `const` repetido.** `network_manager.js` importa `redact` y además lo
vuelve a ofrecer. Como módulo eso es correcto; metido todo en una función, es
declararlo dos veces.

Comprobado abriéndolo como archivo local: arranca, reparte, cambia de escenario
y juega una carta, con cero errores y cero peticiones de red. Lo que no funciona
igual son las invitaciones, porque el enlace saldría como `file://`, y el
servidor de salas, cuya dirección hay que escribir entera. Va dicho en una nota
dentro del propio archivo.
