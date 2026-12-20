// Pruebas del protocolo de sala en linea. Ejecutar: node tests/run_net_tests.mjs
//
// No hay navegador: se inyecta un transporte falso con la misma interfaz que
// `room`, de modo que se prueba el protocolo entero (vestibulo, reparto,
// redaccion, manos cifradas, espejo y resincronizacion) sin pintar nada.

import { set_transport_factory } from '../src/net_room.js';
import { NetworkManager, redact, restore, MirrorSession } from '../src/network_manager.js';
import { RuleSettings } from '../src/rule_settings.js';
import { Phase } from '../src/game_state.js';

let pass = 0, fail = 0;
const failures = [];
async function test(name, fn) {
  try { await fn(); pass++; }
  catch (e) { fail++; failures.push(`${name}: ${e.message}`); }
}
function ok(c, m) { if (!c) throw new Error(m || 'esperaba verdadero'); }
function eq(a, b, m) { if (a !== b) throw new Error(`${m || ''} esperaba ${b}, obtuve ${a}`); }
const tick = (n = 4) => new Promise((r) => setTimeout(r, n));

// --------------------------------------------------- transporte de mentira
class Hub {
  constructor() { this.nodes = []; this.sent = 0; this.drop = null; }
  make(name) {
    const t = new FakeTransport(this, name);
    this.nodes.push(t);
    this.announce();
    return t;
  }
  announce() {
    const list = this.nodes.map((n) => ({ id: n.id, name: n.pres.name || '', pub: n.pres.pub || null }));
    for (const n of this.nodes) n._peers(list.map((p) => ({ ...p, you: p.id === n.id })));
  }
  deliver(from, topic, data) {
    this.sent += 1;
    if (this.drop && this.drop(topic, this.sent)) return;      // perdida simulada
    const copy = JSON.parse(JSON.stringify(data));             // el canal serializa
    for (const n of this.nodes) if (n.id !== from) n._in(topic, copy, from);
  }
  remove(id) { this.nodes = this.nodes.filter((n) => n.id !== id); this.announce(); }
}

class FakeTransport {
  constructor(hub, id) {
    this.kind = 'fake'; this.hub = hub; this.id = id;
    this.handlers = new Map(); this.peer_cbs = new Set(); this.pres = {}; this.list = [];
  }
  emit(topic, data) { this.hub.deliver(this.id, topic, data); }
  on(topic, fn) {
    if (!this.handlers.has(topic)) this.handlers.set(topic, new Set());
    this.handlers.get(topic).add(fn);
    return () => this.handlers.get(topic).delete(fn);
  }
  presence(patch) { Object.assign(this.pres, patch); this.hub.announce(); }
  onPeers(fn) { this.peer_cbs.add(fn); fn(this.list); return () => this.peer_cbs.delete(fn); }
  peers() { return this.list; }
  leave() { this.hub.remove(this.id); }
  _in(topic, data, from) { for (const fn of this.handlers.get(topic) || []) fn(data, from); }
  _peers(list) { this.list = list; for (const fn of this.peer_cbs) fn(list); }
}

function spy(label) {
  const log = { lobby: [], start: [], events: [], state: 0, errors: [] };
  return {
    log,
    cb: {
      on_lobby: (i) => log.lobby.push(i),
      on_start: (i) => log.start.push(i),
      // Copia la invariante de main.js: lo que el anfitrion aplica, lo publica.
      on_events: (ev) => { log.events.push(...ev); if (log.host && ev.length) log.host.broadcast(ev); },
      on_state: () => { log.state += 1; },
      on_error: (t) => log.errors.push(`${label}: ${t}`),
    },
  };
}

/** Monta una sala: un anfitrion y `guests` invitados, ya dentro. */
async function room(guests, rules = RuleSettings.classic()) {
  const hub = new Hub();
  let next = 0;
  const names = ['Ana', 'Bruno', 'Cris', 'Dani'];
  set_transport_factory(() => hub.make(`p${next++}`));
  const sp = [spy('Ana')];
  const host = new NetworkManager(sp[0].cb);
  sp[0].log.host = host;
  await host.create(names[0], rules);
  const clients = [];
  for (let i = 1; i <= guests; i++) {
    const s = spy(names[i]);
    sp.push(s);
    const c = new NetworkManager(s.cb);
    await c.join(host.code, names[i]);
    clients.push(c);
    await tick();
  }
  await tick(20);
  return { hub, host, clients, spies: sp };
}

// ======================================================= 1. redaccion pura
await test('redact quita la semilla y la carta robada', () => {
  const ev = [
    { type: 'round_started', seed: 12345, first_card: { id: 'c1' } },
    { type: 'card_drawn', player: 2, card: { id: 'c9' } },
    { type: 'turn_changed', player: 3 },
  ];
  const { pub, secrets } = redact(ev);
  eq(pub[0].seed, undefined, 'la semilla sale en claro');
  eq(pub[0].first_card.id, 'c1', 'la primera carta si es publica');
  eq(pub[1].card, undefined, 'la carta robada sale en claro');
  eq(secrets[2].length, 1, 'el secreto no va al asiento que roba');
  eq(secrets[2][0].card.id, 'c9');
  eq(pub[2].player, 3, 'los eventos publicos se mantienen');
  eq(ev[0].seed, 12345, 'redact no debe tocar el original');
});

await test('restore devuelve solo lo que me tocaba', () => {
  const ev = [{ type: 'card_drawn', player: 1 }, { type: 'card_drawn', player: 2 }];
  const back = restore(ev, [{ i: 1, card: { id: 'c9' } }]);
  eq(back[0].card, undefined, 'no deberia rellenar la ajena');
  eq(back[1].card.id, 'c9');
});

// ======================================================== 2. vestibulo
await test('el invitado entra y recibe asiento, reglas y lista', async () => {
  const { host, clients, spies } = await room(2);
  eq(host.seats.length, 3, 'sillas en el anfitrion');
  eq(clients[0].me_seat, 1, 'asiento del primer invitado');
  eq(clients[1].me_seat, 2, 'asiento del segundo invitado');
  eq(clients[1].seats[0].name, 'Ana', 'el invitado ve al anfitrion');
  ok(spies[2].log.errors.length === 0, 'errores: ' + spies[2].log.errors.join('; '));
  ok(clients[0].host_id === host.transport.id, 'el invitado no identifico al anfitrion');
});

await test('las reglas del anfitrion llegan a los invitados', async () => {
  const { host, clients } = await room(1);
  const r = RuleSettings.no_mercy();
  host.set_rules(r);
  await tick(20);
  eq(clients[0].rules.deck_type, r.deck_type, 'tipo de baraja');
  eq(clients[0].rules.preset_name, 'No Mercy');
});

await test('la sala llena rechaza a quien sobra', async () => {
  const hub = new Hub();
  let next = 0;
  set_transport_factory(() => hub.make(`q${next++}`));
  const host = new NetworkManager(spy('Ana').cb);
  await host.create('Ana', RuleSettings.classic());
  const made = [];
  for (const n of ['B', 'C', 'D']) {
    const c = new NetworkManager(spy(n).cb);
    await c.join(host.code, n);
    made.push(c);
    await tick();
  }
  const s = spy('E');
  const extra = new NetworkManager(s.cb);
  await extra.join(host.code, 'E');
  await tick(30);
  eq(host.seats.length, 4, 'el anfitrion acepto mas de cuatro');
  ok(s.log.errors.some((t) => t.includes('llena')), 'no aviso de sala llena: ' + s.log.errors.join('; '));
});

// ======================================================= 3. partida en linea
await test('reparto: el espejo del invitado cuadra con el anfitrion', async () => {
  const { host, clients, spies } = await room(2);
  host.start(4);                                  // 3 personas + 1 bot
  await tick(20);
  eq(host.session.state.player_count, 4, 'sillas');
  eq(host.session.bot_seats.filter(Boolean).length, 1, 'bots');
  ok(spies[1].log.start.length === 1, 'el invitado no arranco');

  const ev = host.session.start_round();
  await host.broadcast(ev);
  await tick(30);

  const c = clients[0];
  const mine = c.mirror.state.hands[c.me_seat];
  eq(mine.length, 7, 'mi mano');
  eq(mine[0].id, host.session.state.hands[1][0].id, 'mi mano no coincide con la real');
  eq(c.mirror.state.hands[0].length, 7, 'cuenta ajena');
  ok(c.mirror.state.hands[0].every((x) => x.id.startsWith('h')), 'identidad de cartas ajenas filtrada');
  ok(c.mirror.state.deck.every((x) => x.id.startsWith('h')), 'identidad del mazo filtrada');
  eq(c.mirror.state.top.id, host.session.state.top.id, 'carta superior');
  eq(c.mirror.state.phase, host.session.state.phase, 'fase');
  eq(c.mirror.state.current, host.session.state.current, 'turno');
  eq(c.mirror.state.seed, 0, 'la semilla llego al cliente');
  const started = spies[1].log.events.find((e) => e.type === 'round_started');
  ok(started, 'no llego round_started');
  eq(started.seed, undefined, 'la semilla viajo dentro del evento');
});

await test('un invitado no puede abrir la mano de otro', async () => {
  const { host, clients } = await room(2);
  host.start(3);
  await host.broadcast(host.session.start_round());
  await tick(30);
  // Cris intenta leer el sobre dirigido a Bruno.
  const sealed = await host._seal_hands();
  const para_bruno = sealed[host.seats[1].id];
  ok(para_bruno && para_bruno.box, 'la mano no viajo cifrada');
  const { unseal } = await import('../src/secret_hand.js');
  const robado = await unseal(clients[1].keys, clients[1].host_pub, para_bruno);
  eq(robado, null, 'Cris pudo abrir la mano de Bruno');
});

await test('una intencion del invitado la aplica el anfitrion', async () => {
  const { host, clients } = await room(1);
  host.start(2);
  await host.broadcast(host.session.start_round());
  await tick(30);
  const st = host.session.state;
  // Fuerza el turno del invitado para que su intencion sea valida.
  st.current = 1;
  st.has_drawn = false;
  const antes = st.hands[1].length;
  clients[0].send_intent('draw', {});
  await tick(30);
  eq(host.session.state.hands[1].length, antes + 1, 'el anfitrion no aplico el robo');
  eq(clients[0].mirror.state.hands[1].length, antes + 1, 'el espejo no se entero');
});

await test('una intencion desde el asiento equivocado se ignora', async () => {
  const { host, clients } = await room(1);
  host.start(2);
  await host.broadcast(host.session.start_round());
  await tick(30);
  const st = host.session.state;
  st.current = 0;                                  // le toca al anfitrion
  const antes = JSON.stringify(st.hands.map((h) => h.length));
  clients[0].send_intent('draw', {});              // el invitado roba fuera de turno
  await tick(30);
  eq(JSON.stringify(host.session.state.hands.map((h) => h.length)), antes, 'robo fuera de turno');
});

await test('un intento de suplantar otro asiento no cuela', async () => {
  const { host, clients } = await room(2);
  host.start(3);
  await host.broadcast(host.session.start_round());
  await tick(30);
  const st = host.session.state;
  st.current = 1;                                  // le toca a Bruno
  const antes = st.hands[1].length;
  // Cris manda la intencion diciendo que es Bruno.
  clients[1].transport.emit('intent', { to: host.transport.id, from: host.seats[1].id, kind: 'draw' });
  await tick(30);
  eq(host.session.state.hands[1].length, antes, 'el anfitrion creyo el remitente falso');
});

await test('un lote perdido provoca resincronizacion', async () => {
  const { hub, host, clients } = await room(1);
  host.start(2);
  await host.broadcast(host.session.start_round());
  await tick(30);
  const seq0 = clients[0].seq;
  hub.drop = (topic) => topic === 'events';        // se cae el siguiente lote
  host.session.state.current = 0;
  await host.broadcast(host.session.draw(0));
  await tick(20);
  eq(clients[0].seq, seq0, 'el cliente aplico un lote que no recibio');
  hub.drop = null;
  host.session.state.current = 0;
  await host.broadcast(host.session.draw(0));
  await tick(40);                                   // pide full y se pone al dia
  eq(clients[0].seq, host.seq, 'el cliente no se puso al dia');
  eq(clients[0].mirror.state.hands[0].length, host.session.state.hands[0].length, 'cuentas tras resincronizar');
  eq(clients[0].mirror.state.top.id, host.session.state.top.id, 'descarte tras resincronizar');
});

await test('quien se va deja su silla a un bot', async () => {
  const { host, clients } = await room(2);
  host.start(3);
  await host.broadcast(host.session.start_round());
  await tick(20);
  eq(host.session.bot_seats.filter(Boolean).length, 0, 'empieza sin bots');
  clients[1].close();
  await tick(30);
  ok(host.session.bot_seats[2], 'la silla de Cris no la cubrio un bot');
  ok(host.seats[2].bot, 'el vestibulo no marca la silla como bot');
});

await test('el fin de ronda llega al invitado y solo el anfitrion sigue', async () => {
  const r = RuleSettings.classic();
  r.win_points = 500;                              // asi hay ronda siguiente
  const { host, clients, spies } = await room(1, r);
  host.start(2);
  await host.broadcast(host.session.start_round());
  await tick(30);
  // Deja al anfitrion con una sola carta y hazle ganar la ronda.
  const st = host.session.state;
  st.current = 0;
  st.has_drawn = false;
  st.drawn_card_id = null;
  const keep = st.hands[0][0];
  keep.color = st.active_color;
  keep.type = 0;
  keep.value = st.top.is_number ? st.top.value : 5;
  if (!st.top.is_number) { st.discard[st.discard.length - 1].type = 0; st.discard[st.discard.length - 1].value = 5; }
  st.hands[0] = [keep];
  const ev = host.session.play_card(0, keep.id);
  ok(ev.some((e) => e.type === 'round_over'), 'no hubo fin de ronda: ' + ev.map((e) => e.type).join(','));
  await host.broadcast(ev);
  await tick(30);
  const over = spies[1].log.events.find((e) => e.type === 'round_over');
  ok(over, 'el invitado no recibio round_over');
  eq(over.winner, 0, 'ganador');
  // Un invitado no puede empezar la ronda siguiente.
  eq(host.session.state.phase, Phase.ROUND_OVER, 'deberia quedar ronda por jugar');
  const ronda = host.session.state.round_number;
  clients[0].send_intent('next_round', {});
  await tick(30);
  eq(host.session.state.round_number, ronda, 'un invitado lanzo la ronda siguiente');
  // El anfitrion si puede.
  await host.broadcast(host.session.next_round());
  await tick(30);
  eq(host.session.state.round_number, ronda + 1, 'el anfitrion no pudo seguir');
  eq(clients[0].mirror.state.round_number, ronda + 1, 'el espejo no vio la ronda nueva');
  eq(clients[0].mirror.state.hands[1].length, 7, 'el invitado no recibio mano nueva');
});

await test('el espejo interpola el reloj pero no inventa eventos', () => {
  const m = new MirrorSession(2, RuleSettings.classic(), ['Ana', 'Bruno'], 1);
  m.apply_public({ phase: Phase.PLAYING, current: 0, counts: [7, 7], deck_count: 10, timer: 20, timer_total: 20, bots: [false, false] });
  eq(m.tick(1).length, 0, 'el espejo genero eventos');
  eq(Math.round(m.timer), 19, 'el reloj no bajo');
  m.set_paused(true);
  m.tick(5);
  eq(Math.round(m.timer), 19, 'el reloj corrio en pausa');
  eq(m.is_bot(0), false);
});

// ============================================================= Informe
console.log('');
if (failures.length) { console.log('FALLOS:'); for (const f of failures) console.log('  x ' + f); console.log(''); }
console.log(`${pass} pruebas de red OK, ${fail} fallos`);
process.exit(fail === 0 ? 0 : 1);
