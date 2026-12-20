// Transporte de la sala en linea.
//
// El runtime de artefactos no permite un servidor dedicado como el de la
// seccion 10.1, asi que el canal es `room`: llega a quien tiene la pagina
// abierta ahora mismo. Nada persiste y los mensajes se pueden perder, asi que
// el protocolo (network_manager.js) manda siempre estado absoluto y numera los
// eventos.
//
// Dos implementaciones con la misma interfaz:
//   - RoomTransport:  capacidad `room` del artefacto (lo real).
//   - LocalTransport: BroadcastChannel, solo con ?net=local, para probar varios
//                     clientes en la misma maquina.
//
// Interfaz:
//   id            identificador propio, estable mientras dure la pestana
//   emit(t, d)    envia a todos los de la sala (a mi no)
//   on(t, fn)     escucha; devuelve una funcion para dejar de escuchar
//   presence(p)   publica mi estado (nombre, clave publica)
//   onPeers(fn)   lista completa de presentes cada vez que cambia
//   leave()       sale de la sala
//   kind          'room' | 'local'

/** Los temas que usa el protocolo. Hay que declararlos en el artefacto. */
export const TOPICS = ['hello', 'lobby', 'intent', 'events', 'full'];

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** Codigo de sala de 6 caracteres del alfabeto de la seccion 10.4. */
export function new_room_code() {
  const a = new Uint32Array(6);
  (globalThis.crypto || {}).getRandomValues?.(a);
  let out = '';
  for (let i = 0; i < 6; i++) {
    const n = a[i] || Math.floor(Math.random() * 0xffffffff);
    out += ALPHABET[n % ALPHABET.length];
  }
  return out;
}

/** Acepta un codigo suelto o un enlace con ?room=CODIGO. */
export function parse_room_code(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  let code = raw;
  const m = raw.match(/[?&]room=([^&#\s]+)/i);
  if (m) code = decodeURIComponent(m[1]);
  code = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return null;
  for (const c of code) if (!ALPHABET.includes(c)) return null;
  return code;
}

/** Enlace de invitacion a esta misma pagina. */
export function invite_url(code) {
  const u = new URL(location.href);
  u.searchParams.set('room', code);
  u.hash = '';
  return u.toString();
}

let rand_id = null;
function my_id() {
  if (!rand_id) rand_id = 'p' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return rand_id;
}

// --------------------------------------------------------------- room real
class RoomTransport {
  constructor(sub, id) {
    this.kind = 'room';
    this.sub = sub;
    this.id = id;
    this.handlers = new Map();
    this._peers = [];
    this._peer_cbs = new Set();
    for (const t of TOPICS) {
      this.sub.on?.(t, (data, meta) => this._deliver(t, data, meta));
    }
    this.sub.onPeers?.((list) => {
      this._peers = normalize_peers(list, id);
      for (const cb of this._peer_cbs) cb(this._peers);
    });
  }

  _deliver(topic, data, meta) {
    // Lo que llega es de otro: nunca se trata como HTML ni como autoridad.
    const from = pick_id(meta) || pick_id(data) || null;
    if (from && from === this.id) return;
    for (const fn of this.handlers.get(topic) || []) fn(data, from);
  }

  emit(topic, data) { try { this.sub.emit?.(topic, data); } catch (e) { /* sin sala */ } }

  on(topic, fn) {
    if (!this.handlers.has(topic)) this.handlers.set(topic, new Set());
    this.handlers.get(topic).add(fn);
    return () => this.handlers.get(topic).delete(fn);
  }

  presence(patch) { try { this.sub.presence?.(patch); } catch (e) { /* ignora */ } }

  onPeers(fn) { this._peer_cbs.add(fn); fn(this._peers); return () => this._peer_cbs.delete(fn); }

  peers() { return this._peers; }

  leave() { try { this.sub.leave?.(); } catch (e) { /* ignora */ } }
}

/** Los objetos de presencia no tienen una forma garantizada: se normalizan. */
function normalize_peers(list, me) {
  if (!Array.isArray(list)) return [];
  return list.map((p) => {
    const st = (p && (p.presence || p.state || p.data)) || p || {};
    const id = pick_id(p) || pick_id(st) || null;
    return {
      id,
      you: !!(p && (p.you || p.self || p.isYou)) || (id != null && id === me),
      name: typeof st.name === 'string' ? st.name : '',
      pub: typeof st.pub === 'string' ? st.pub : null,
      seat: Number.isInteger(st.seat) ? st.seat : -1,
    };
  }).filter((p) => p.id);
}

function pick_id(o) {
  if (!o || typeof o !== 'object') return null;
  for (const k of ['id', 'peerId', 'peer_id', 'clientId', 'client_id', 'from', 'sender']) {
    if (typeof o[k] === 'string' && o[k]) return o[k];
  }
  return null;
}

// --------------------------------------------- transporte local de pruebas
class LocalTransport {
  constructor(code, id) {
    this.kind = 'local';
    this.id = id;
    this.code = code;
    this.ch = new BroadcastChannel('cartas-locas-3d:' + code);
    this.handlers = new Map();
    this._peers = [];
    this._peer_cbs = new Set();
    this._mine = { id, name: '', pub: null, seat: -1 };
    this._seen = new Map();                       // id -> {estado, visto}
    this.ch.onmessage = (ev) => {
      const m = ev.data;
      if (!m || m.from === this.id) return;
      if (m.t === '__presence') { this._note(m.from, m.d); this._announce(); return; }
      if (m.t === '__bye') { this._seen.delete(m.from); this._push(); return; }
      for (const fn of this.handlers.get(m.t) || []) fn(m.d, m.from);
    };
    this._note(id, this._mine);
    this._timer = setInterval(() => { this._announce(); this._sweep(); }, 900);
    this._announce();
  }

  _note(id, state) { this._seen.set(id, { state: { ...state, id }, seen: Date.now() }); }

  _sweep() {
    let changed = false;
    for (const [id, e] of this._seen) {
      if (id !== this.id && Date.now() - e.seen > 3500) { this._seen.delete(id); changed = true; }
    }
    if (changed) this._push();
  }

  _announce() {
    this._note(this.id, this._mine);
    this.ch.postMessage({ t: '__presence', from: this.id, d: this._mine });
    this._push();
  }

  _push() {
    this._peers = [...this._seen.values()].map((e) => ({
      id: e.state.id, you: e.state.id === this.id,
      name: e.state.name || '', pub: e.state.pub || null,
      seat: Number.isInteger(e.state.seat) ? e.state.seat : -1,
    }));
    for (const cb of this._peer_cbs) cb(this._peers);
  }

  emit(topic, data) { this.ch.postMessage({ t: topic, from: this.id, d: data }); }

  on(topic, fn) {
    if (!this.handlers.has(topic)) this.handlers.set(topic, new Set());
    this.handlers.get(topic).add(fn);
    return () => this.handlers.get(topic).delete(fn);
  }

  presence(patch) { Object.assign(this._mine, patch); this._announce(); }

  onPeers(fn) { this._peer_cbs.add(fn); fn(this._peers); return () => this._peer_cbs.delete(fn); }

  peers() { return this._peers; }

  leave() {
    clearInterval(this._timer);
    try { this.ch.postMessage({ t: '__bye', from: this.id }); this.ch.close(); } catch (e) { /* ignora */ }
  }
}

/**
 * Abre la sala `code`. Devuelve el transporte o `{ error }` con un motivo ya
 * redactado para el jugador.
 */
/**
 * Las pruebas de protocolo (tests/run_tests.mjs) no tienen navegador: inyectan
 * aqui un transporte propio. En el juego nunca se llama.
 */
let test_factory = null;
export function set_transport_factory(fn) { test_factory = fn; }

export async function open_room(code) {
  if (test_factory) return { transport: test_factory(code) };
  const id = my_id();
  const local = new URLSearchParams(location.search).get('net') === 'local';
  if (local) {
    if (typeof BroadcastChannel !== 'function') return { error: 'Este navegador no admite el modo de prueba local.' };
    return { transport: new LocalTransport(code, id) };
  }
  const use = globalThis.claude && globalThis.claude.use;
  if (typeof use !== 'function') {
    return { error: 'Aquí no hay canal de Claude: esta página no es el artefacto. Abre el enlace del artefacto, o usa «Mi servidor» con la dirección del tuyo.' };
  }
  let room = null;
  try { room = await globalThis.claude.use('room'); } catch (e) { room = null; }
  if (!room) {
    return { error: 'No se pudo abrir el canal de la sala. Suele faltar permiso de edición en el artefacto.' };
  }
  let sub = room;
  try {
    if (typeof room.join === 'function') sub = await room.join('sala-' + code);
  } catch (e) {
    return { error: 'No se pudo entrar en la sala ' + code + '.' };
  }
  if (!sub || typeof sub.emit !== 'function' || typeof sub.on !== 'function') {
    return { error: 'El canal de la sala no responde como se esperaba.' };
  }
  return { transport: new RoomTransport(sub, id) };
}
