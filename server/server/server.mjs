// Servidor dedicado y autoritativo (Hito 5). Node + WebSocket, varias salas.
// Arranque:  node server/server.mjs --port=9080
// El mazo, la semilla y las manos ajenas NUNCA salen del servidor.
//
// Sirve ademas el juego por el mismo puerto, asi que basta con abrir
// http://localhost:9080 para jugar: ni servidor estatico aparte ni direcciones
// que no coincidan. Como la pagina y el socket comparten origen, poner esto
// detras de un proxy con certificado deja los dos en https/wss de una vez.
// Con --sin-web solo queda el socket, por si se prefiere servir la web aparte.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { GameSession } from '../src/game_session.js';
import { RuleSettings } from '../src/rule_settings.js';
import { Phase } from '../src/game_state.js';
import { public_state, redact, restore } from '../src/public_view.js';
import { shipped_files } from '../tools/files.mjs';

// El puerto lo manda el alojamiento (Render, Fly, Railway…) por PORT; el
// argumento manda sobre el, para poder fijarlo a mano en local.
const PORT = Number((process.argv.find((a) => a.startsWith('--port=')) || '').split('=')[1])
  || Number(process.env.PORT) || 3000;
const SIN_WEB = process.argv.includes('--sin-web');
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const RECONNECT_MS = 60_000;
const EMPTY_ROOM_MS = 60_000;

/** @type {Map<string, Room>} */
const rooms = new Map();

function new_code() {
  let c;
  do { c = Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join(''); }
  while (rooms.has(c));
  return c;
}

class Room {
  constructor(code) {
    this.code = code;
    this.seats = [];        // { token, peer, name, is_bot, connected, disconnect_at }
    this.host = 0;
    this.rules = RuleSettings.classic();
    this.session = null;
    this.seq = 0;
    this.started = false;
    this.empty_since = Date.now();
  }

  seat_of(peer) { return this.seats.findIndex((s) => s && s.peer === peer); }

  broadcast(method, payload) {
    for (const s of this.seats) if (s && s.connected && s.peer) send(s.peer, method, payload);
  }

  lobby_dict() {
    return {
      code: this.code, host: this.host, started: this.started,
      rules: this.rules.to_dict(),
      seats: this.seats.map((s) => ({ name: s.name, is_bot: s.is_bot, connected: s.connected })),
    };
  }

  sync_lobby() { this.broadcast('rpc_sync_lobby', this.lobby_dict()); }

  /**
   * Devuelve la sala al vestibulo conservando el codigo y las reglas.
   * Quita los bots y los asientos desconectados de la partida terminada para
   * que puedan entrar nuevos amigos sin abrir otra sala.
   */
  return_to_lobby() {
    const prev_host = this.seats[this.host];
    const kept = this.seats.filter((s) => s && !s.is_bot && s.connected && s.peer);
    this.seats = kept.length ? kept : this.seats.filter((s) => s && !s.is_bot);
    const next_host = prev_host ? this.seats.indexOf(prev_host) : -1;
    this.host = next_host >= 0 ? next_host : Math.max(0, this.seats.findIndex((s) => s.connected));
    this.session = null;
    this.started = false;
    this.seq = 0;
    this.empty_since = Date.now();
    for (let i = 0; i < this.seats.length; i++) {
      const s = this.seats[i];
      if (s && s.connected && s.peer) {
        send(s.peer, 'rpc_room_token', { token: s.token, code: this.code, seat: i });
      }
    }
    this.broadcast('rpc_return_lobby', this.lobby_dict());
  }

  /**
   * Cada tanda lleva un seq_id incremental por sala, para que el cliente note
   * si se ha perdido algo y pida el estado entero.
   *
   * Lo que sale de aqui ya va censurado: `redact` aparta la semilla del mazo y
   * la carta robada, y a cada asiento se le devuelve solo lo suyo. Como cada
   * jugador tiene su propio socket, no hace falta cifrar nada: basta con no
   * escribir en el cable lo que ese jugador no debe leer.
   */
  push_events(events) {
    if (!events.length) return;
    const seq = ++this.seq;
    const { pub, secrets } = redact(events);
    const estado = public_state(this.session);
    for (let i = 0; i < this.seats.length; i++) {
      const s = this.seats[i];
      if (!s || !s.connected || !s.peer) continue;
      // Todo en un mismo aviso: los eventos que ese asiento puede ver, el
      // estado que deja la jugada y su mano. Si fueran mensajes sueltos, el
      // espejo pintaria una tanda con la mano de la tanda anterior.
      send(s.peer, 'rpc_sync_events', {
        seq_id: seq,
        events: restore(pub, secrets[i] || []),
        state: estado,
        hand: this.session.state.hands[i].map((c) => c.to_dict()),
      });
    }
    if (this.session && (this.session.state.phase === Phase.ROUND_OVER
      || this.session.state.phase === Phase.GAME_OVER)) this.started = false;
  }

  send_private_hand(seat) {
    const s = this.seats[seat];
    if (!s || !s.connected || !s.peer || !this.session) return;
    send(s.peer, 'rpc_sync_private_hand', {
      seat, hand: this.session.state.hands[seat].map((c) => c.to_dict()), seq_id: this.seq,
    });
  }

  send_full_state(seat) {
    const s = this.seats[seat];
    if (!s || !s.peer || !this.session) return;
    send(s.peer, 'rpc_sync_full_state', {
      seq_id: this.seq,
      state: public_state(this.session),
      hand: this.session.state.hands[seat].map((c) => c.to_dict()),
      names: this.seats.map((x) => x.name),
      rules: this.rules.to_dict(),
      seat,
    });
  }

  tick(dt) {
    if (!this.session || !this.started) return;
    // Un bot juega por el asiento desconectado.
    for (let i = 0; i < this.seats.length; i++) {
      const s = this.seats[i];
      if (!s) continue;
      // set_bot, y no bot_seats a pelo, para que el relevo sea inmediato
      // aunque el asiento se vacie justo en su turno.
      if (!s.is_bot && !this.session.is_afk(i)) this.session.set_bot(i, !s.connected);
    }
    this.push_events(this.session.tick(dt));
  }
}

function send(peer, method, payload) {
  if (peer.readyState === 1) peer.send(JSON.stringify({ method, payload }));
}
function error(peer, code, message) { send(peer, 'rpc_sync_error', { code, message }); }

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
};

/**
 * Lo unico que se sirve es el juego, y la lista no se escribe aqui: sale de
 * tools/files.mjs, la misma que arma el service worker y los empaquetados.
 *
 * Es una lista blanca a proposito, no un filtro de rutas raras. Comprobar que
 * la ruta no se escapa de la carpeta tapa el `..` de toda la vida, pero deja
 * servir cualquier cosa que haya dentro: .git entero, node_modules, un .env
 * que alguien olvidara. Con lista blanca, lo que no es del juego no existe.
 */
const PERMITIDOS = new Set([...shipped_files(RAIZ).map((f) => f.split(path.sep).join('/')), 'sw.js']);

/**
 * Senal de vida para el alojamiento. Render y compania piden una direccion que
 * conteste 200 para dar el servicio por sano; de paso sirve para ver de un
 * vistazo cuantas salas hay abiertas sin entrar en ninguna. No dice quien juega
 * ni a que: solo cuantas y desde cuando esta en pie.
 */
function salud(res) {
  const cuerpo = JSON.stringify({
    estado: 'en pie',
    salas: rooms.size,
    en_pie_desde_hace_s: Math.round(process.uptime()),
  });
  res.writeHead(200, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    // Abierta a cualquier origen: la pagina puede estar publicada en otro
    // dominio (Vercel) y necesita poder llamar aqui para despertar el servicio.
    // No hay nada que proteger: dice cuantas salas hay, no quien juega.
    'access-control-allow-origin': '*',
  });
  res.end(cuerpo);
}

function servir_web(req, res) {
  let rel = decodeURIComponent((req.url || '/').split('?')[0].split('#')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  rel = rel.replace(/^\/+/, '');
  if (!PERMITIDOS.has(rel)) { res.writeHead(404).end('No está'); return; }
  const abs = path.join(RAIZ, rel);
  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404).end('No está'); return; }
    // La portada sale marcada: asi la pagina sabe que quien la sirve es un
    // servidor con sala, y no un alojamiento de archivos como Vercel o Pages,
    // donde la misma direccion no responderia a un socket.
    if (rel === 'index.html') {
      const html = fs.readFileSync(abs, 'utf8').replace('<meta charset="utf-8">',
        '<meta charset="utf-8">\n<meta name="cartas-locas-servidor" content="1">');
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, { 'content-type': TIPOS['.html'], 'content-length': buf.length, 'cache-control': 'no-cache' });
      res.end(buf);
      return;
    }
    res.writeHead(200, {
      'content-type': TIPOS[path.extname(abs).toLowerCase()] || 'application/octet-stream',
      'content-length': st.size,
      'cache-control': 'no-cache',
    });
    fs.createReadStream(abs).pipe(res);
  });
}

const http_srv = http.createServer((req, res) => {
  const ruta = (req.url || '/').split('?')[0];
  if (ruta === '/salud') return salud(res);
  if (SIN_WEB) { res.writeHead(404).end('Aquí solo hay sala; la web se sirve aparte.'); return; }
  return servir_web(req, res);
});
const wss = new WebSocketServer({ server: http_srv });
http_srv.listen(PORT, '0.0.0.0', () => {
  console.log(`[servidor] escuchando en ws://0.0.0.0:${PORT}`);
  if (!SIN_WEB) console.log(`[servidor] juego en http://localhost:${PORT}`);
});

wss.on('connection', (peer) => {
  peer.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    handle(peer, msg.method, msg.payload || {});
  });
  peer.on('close', () => {
    for (const room of rooms.values()) {
      const i = room.seat_of(peer);
      if (i < 0) continue;
      room.seats[i].connected = false;
      room.seats[i].peer = null;
      room.seats[i].disconnect_at = Date.now();
      if (i === room.host) {
        const next = room.seats.findIndex((s) => s.connected && !s.is_bot);
        if (next >= 0) room.host = next;       // otro humano hereda el rol
      }
      room.sync_lobby();
    }
  });
});

function handle(peer, method, p) {
  // El servidor identifica al emisor por su conexion: nunca confia en un indice del cliente.
  switch (method) {
    case 'rpc_request_create_room': {
      const room = new Room(new_code());
      rooms.set(room.code, room);
      room.seats.push({ token: crypto.randomUUID(), peer, name: String(p.name || 'Anfitrion').slice(0, 16), is_bot: false, connected: true });
      room.host = 0;
      send(peer, 'rpc_sync_lobby', room.lobby_dict());
      send(peer, 'rpc_room_token', { token: room.seats[0].token, code: room.code, seat: 0 });
      return;
    }
    case 'rpc_request_join_room': {
      const room = rooms.get(String(p.code || '').toUpperCase());
      if (!room) return error(peer, 'no_room', 'Esa sala no existe.');
      if (room.started) return error(peer, 'started', 'La partida ya ha empezado.');
      if (room.seats.length >= 4) return error(peer, 'full', 'La sala esta llena.');
      const seat = room.seats.length;
      room.seats.push({ token: crypto.randomUUID(), peer, name: String(p.name || `Jugador ${seat + 1}`).slice(0, 16), is_bot: false, connected: true });
      send(peer, 'rpc_room_token', { token: room.seats[seat].token, code: room.code, seat });
      room.sync_lobby();
      return;
    }
    case 'rpc_request_reconnect': {
      const room = rooms.get(String(p.code || '').toUpperCase());
      if (!room) return error(peer, 'no_room', 'Esa sala no existe.');
      const i = room.seats.findIndex((s) => s.token === p.token);
      if (i < 0) return error(peer, 'no_seat', 'Token invalido.');
      if (Date.now() - (room.seats[i].disconnect_at || 0) > RECONNECT_MS) return error(peer, 'expired', 'Se agoto el tiempo para volver.');
      room.seats[i].peer = peer;
      room.seats[i].connected = true;
      if (room.session?.is_afk(i)) room.push_events(room.session.resume_human(i));
      // Se le recuerda en que asiento estaba. Quien vuelve no ha pasado por el
      // vestibulo en esta conexion: sin esto, lo primero que recibe es la lista
      // de la sala y montaria su espejo sin saber cual de las manos es la suya.
      send(peer, 'rpc_room_token', { token: room.seats[i].token, code: room.code, seat: i });
      room.sync_lobby();
      room.send_full_state(i);
      room.send_private_hand(i);
      return;
    }
    default: break;
  }

  // El resto exige estar sentado en una sala.
  let room = null, seat = -1;
  for (const r of rooms.values()) { const i = r.seat_of(peer); if (i >= 0) { room = r; seat = i; break; } }
  if (!room) return error(peer, 'no_seat', 'No estas en ninguna sala.');

  switch (method) {
    case 'rpc_request_set_rules':
      if (seat !== room.host || room.started) return;     // solo el anfitrion edita
      room.rules = RuleSettings.from_dict(p.rules);
      room.sync_lobby();
      return;
    case 'rpc_request_start': {
      if (seat !== room.host || room.started) return;
      // Quien manda elige cuantos se sientan; los huecos los llenan bots, igual
      // que en la sala del navegador.
      const n = Math.max(2, Math.min(4, (p.player_count | 0) || room.seats.length));
      if (room.seats.length < 1) return error(peer, 'too_few', 'Hacen falta al menos 2 participantes.');
      const bot_names = ['Nina', 'Teo', 'Lia'];
      while (room.seats.length < n) {
        room.seats.push({
          token: crypto.randomUUID(), peer: null, is_bot: true, connected: false,
          name: bot_names[room.seats.length - 1] || `Bot ${room.seats.length}`,
        });
      }
      room.seats.length = Math.max(n, room.seats.length);
      room.session = new GameSession({
        player_count: room.seats.length,
        rules: room.rules,
        names: room.seats.map((s) => s.name),
        bot_seats: room.seats.map((s) => !!s.is_bot || !s.connected),
        auto_bot_on_timeout: true,
      });
      room.started = true;
      room.seq = 0;
      room.sync_lobby();
      room.push_events(room.session.start_round());
      return;
    }
    case 'rpc_request_next_round': {
      // La ronda siguiente la lanza quien manda, nadie mas.
      if (seat !== room.host || !room.session) return;
      const ev = room.session.next_round();
      if (!ev.length) return;
      room.started = true;
      room.sync_lobby();
      room.push_events(ev);
      return;
    }
    case 'rpc_request_return_lobby': {
      // Solo quien manda puede devolver a toda la sala al vestibulo, y solo
      // cuando la partida no esta en curso.
      if (seat !== room.host || room.started) return;
      room.return_to_lobby();
      return;
    }
    case 'rpc_request_jump_in': return room.push_events(room.session?.jump_in(seat, String(p.card_id)) || []);
    case 'rpc_request_play_card': return room.push_events(room.session?.play_card(seat, String(p.card_id)) || []);
    case 'rpc_request_draw': return room.push_events(room.session?.draw(seat) || []);
    case 'rpc_request_pass': return room.push_events(room.session?.pass_turn(seat) || []);
    case 'rpc_request_choose_color': return room.push_events(room.session?.choose_color(seat, p.color | 0) || []);
    case 'rpc_request_swap_target': return room.push_events(room.session?.choose_swap_target(seat, p.target | 0) || []);
    case 'rpc_request_challenge': return room.push_events(room.session?.resolve_challenge(seat, !!p.challenge) || []);
    case 'rpc_request_call_uno': return room.push_events(room.session?.call_uno(seat) || []);
    case 'rpc_request_catch_uno': return room.push_events(room.session?.catch_uno(seat, p.target | 0) || []);
    case 'rpc_request_resume_play': return room.push_events(room.session?.resume_human(seat) || []);
    case 'rpc_request_full_state': return room.send_full_state(seat);
    case 'rpc_request_leave': {
      room.seats[seat].connected = false;
      room.seats[seat].peer = null;
      // Hay que apuntar la hora tambien aqui. Si no, el cierre ordenado (que es
      // el normal: el navegador avisa al cerrar la pestana) deja el asiento sin
      // fecha, el socket se cierra despues con el peer ya a null, y al volver
      // el servidor cree que la espera venia de 1970 y lo da por caducado.
      room.seats[seat].disconnect_at = Date.now();
      room.sync_lobby();
      return;
    }
    default: return error(peer, 'unknown', `Metodo desconocido: ${method}`);
  }
}

// Reloj de salas: 20 Hz.
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = (now - last) / 1000;
  last = now;
  for (const [code, room] of rooms) {
    room.tick(dt);
    const humans = room.seats.filter((s) => s.connected && !s.is_bot).length;
    if (humans === 0) {
      if (now - room.empty_since > EMPTY_ROOM_MS) { rooms.delete(code); console.log(`[servidor] sala ${code} cerrada`); }
    } else room.empty_since = now;
  }
}, 50);
