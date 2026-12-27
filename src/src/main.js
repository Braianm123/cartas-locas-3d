// Punto de entrada: pantallas, bucle de juego y traduccion de eventos a vista.
import { GAME_TITLE, GAME_SUBTITLE } from './config.js';
import { CardData, CardColor, CardType, COLOR_LABELS } from './card_data.js';
import { SCENARIOS, DEFAULT_SCENARIO, get_scenario } from './scenarios.js';
import { RuleSettings, DeckType, RULE_LABELS, PRESET_NO_MERCY, PRESET_CLASSIC } from './rule_settings.js';
import { GameSession, TURN_SECONDS, CHOICE_SECONDS } from './game_session.js';
import { Phase } from './game_state.js';
import { World3D } from './world3d.js';
import { Hud } from './hud.js';
import { AudioManager } from './audio_manager.js';
import { NetworkManager, parse_room_code, invite_url, MAX_SEATS } from './network_manager.js';
import { ServerRoom, server_url, server_invite_url } from './server_room.js';
import * as pwa from './pwa.js';

const $ = (id) => document.getElementById(id);
const LOCAL = 0;            // asiento por defecto en partida local

class Game {
  constructor() {
    this.world = new World3D($('webgl-container'));
    this.audio = new AudioManager();
    this.rules = RuleSettings.classic();
    this.session = null;
    this.queue = [];
    this.draining = false;
    this.bots = 1;
    this.me = LOCAL;          // asiento del jugador en la mesa (0 en local)
    this.online = null;       // NetworkManager cuando la partida es en linea
    this.rules_from = 'bots'; // de donde se abrio la pantalla de reglas
    this.scenario = DEFAULT_SCENARIO;
    this.seat_choice = 0;     // sillas elegidas por el anfitrion (0 = automatico)
    this.last_t = performance.now();

    this.hud = new Hud(this.world, {
      on_uno: () => this.press_uno(),
      on_pass: () => this.order('pass', {}, () => this.session.pass_turn(this.me)),
      on_color: (c) => this.pick_color(c),
      on_challenge: (v) => this.order('challenge', { value: v }, () => this.session.resolve_challenge(this.me, v)),
      on_stack: () => this.stack_in_challenge(),
      on_resume_play: () => this.order('resume_play', {}, () => this.session.resume_human(this.me)),
      on_avatar: (i) => this.pick_avatar(i),
    });

    $('title-main').textContent = GAME_TITLE;
    $('subtitle-main').textContent = GAME_SUBTITLE;
    document.title = GAME_TITLE;

    this.bind_ui();
    this.build_rule_selector();
    const relayout = () => { this.world.resize(); this.hud.layout_avatars(); this.sync_hud(); };
    window.addEventListener('resize', relayout);
    window.addEventListener('orientationchange', () => {
      relayout();
      setTimeout(relayout, 180);
      setTimeout(relayout, 450);
    });
    if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.addEventListener) {
      screen.orientation.addEventListener('change', () => {
        relayout();
        setTimeout(relayout, 180);
      });
    }
    this.bind_panels();
    // Orientacion guardada para movil: auto, vertical u horizontal.
    this.orientation = 'auto';
    try {
      const ori = localStorage.getItem('uno3d_orientacion');
      if (ori === 'portrait' || ori === 'landscape' || ori === 'auto') this.orientation = ori;
    } catch (err) { /* sin memoria */ }
    this.render_orientation();
    // El escenario elegido la ultima vez, si el navegador lo recuerda.
    let guardado = DEFAULT_SCENARIO;
    try { guardado = localStorage.getItem('uno3d_escenario') || DEFAULT_SCENARIO; } catch (err) { /* sin memoria */ }
    this.scenario = get_scenario(guardado).id;
    this.world.set_scenario(this.scenario);
    this.world_filter = 'all';
    this.drop_visible = false;
    this.render_worlds();
    window.addEventListener('pointermove', (e) => this.on_pointer(e), { passive: true });
    // Fuera de la ventana la camara vuelve al centro: si no, se queda torcida.
    window.addEventListener('pointerleave', () => {
      this.world.set_pointer(0, 0);
      this.world.set_hover_enabled(false);
    });
    // Quien pide menos movimiento en su sistema no lleva parallax.
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.world.set_parallax(!quieto.matches);
    $('set-parallax').checked = !quieto.matches;
    quieto.addEventListener?.('change', (ev) => this.world.set_parallax(!ev.matches));
    this.bind_canvas();
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: false });
    // Al cerrar la pestana se avisa: asi la silla pasa a un bot al momento y
    // no hay que esperar a que el canal note la ausencia.
    window.addEventListener('pagehide', () => { if (this.online) this.online.close(); });
    requestAnimationFrame(() => this.loop());
  }

  // ------------------------------------------------------------------ pantallas
  show(id) {
    for (const s of ['menu', 'bots', 'rules', 'lobby', 'result']) $(s).classList.toggle('hidden', s !== id);
    $('hud').classList.toggle('hidden', id !== null);
    if (id === null) $('hud').classList.remove('hidden');
    // Cambiar de pantalla cierra lo que hubiera encima: si no, los ajustes se
    // quedaban tapando el menu al que acababan de llevarte.
    for (const m of ['settings', 'worlds', 'color-pick', 'dialog']) $(m).classList.remove('open');
  }

  bind_ui() {
    $('btn-single').addEventListener('click', () => { this.audio.unlock(); this.audio.click(); this.leave_room(); this.show('bots'); });
    $('btn-online').addEventListener('click', () => { this.audio.unlock(); this.audio.click(); this.show('lobby'); });
    $('bots-back').addEventListener('click', () => this.show('menu'));
    $('lobby-back').addEventListener('click', () => { this.leave_room(); this.show('menu'); });
    $('rules-back').addEventListener('click', () => this.show(this.rules_from || 'bots'));
    for (const b of document.querySelectorAll('[data-bots]')) {
      b.addEventListener('click', () => {
        this.bots = parseInt(b.dataset.bots, 10); this.audio.click();
        this.rules_from = 'bots'; this.show('rules');
      });
    }
    $('rules-start').addEventListener('click', () => {
      if (this.rules_from === 'lobby') {           // el anfitrion solo las guarda
        if (this.online) this.online.set_rules(this.rules);
        this.show('lobby');
      } else this.start_game();
    });
    $('btn-menu').addEventListener('click', () => { this.leave_room(); this.session = null; this.show('menu'); });
    $('btn-tomenu').addEventListener('click', () => { this.leave_room(); this.session = null; this.show('menu'); });
    $('btn-to-lobby').addEventListener('click', () => {
      this.audio.click();
      if (!this.online) { this.show('menu'); return; }
      if (this.online.is_leader) {
        this.online.return_to_lobby();
      } else {
        // El invitado puede volver a la misma sala sin desconectarse mientras
        // quien la creo termina de mirar el resultado.
        this.back_to_lobby(this.online.lobby_info());
      }
    });
    $('btn-again').addEventListener('click', () => { this.leave_room(); this.start_game(); });
    $('btn-next').addEventListener('click', () => {
      $('result').classList.add('hidden');
      this.order('next_round', {}, () => this.session.next_round());
    });
    // Instalar: el boton solo aparece cuando el navegador lo ofrece de verdad.
    pwa.start();
    pwa.on_change((st) => $('btn-install').classList.toggle('hidden', !st.installable));
    $('btn-install').addEventListener('click', async () => {
      this.audio.click();
      const r = await pwa.install();
      if (r === 'instalada') $('btn-install').classList.add('hidden');
    });

    $('btn-sound').addEventListener('click', () => {
      this.audio.unlock();
      const on = !this.audio.enabled;
      this.audio.set_enabled(on);
      $('btn-sound').textContent = `Sonido: ${on ? 'activado' : 'apagado'}`;
    });
    $('lobby-mode-claude').addEventListener('click', () => { this.audio.click(); this.net_mode('claude'); });
    $('lobby-mode-server').addEventListener('click', () => { this.audio.click(); this.net_mode('servidor'); });
    $('lobby-server').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.room_create(); });
    $('lobby-create').addEventListener('click', () => this.room_create());
    $('lobby-join').addEventListener('click', () => this.room_join());
    $('lobby-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.room_join(); });
    $('lobby-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') this.room_create(); });
    $('lobby-copy').addEventListener('click', () => this.copy_invite());
    $('lobby-rules').addEventListener('click', () => { this.rules_from = 'lobby'; this.show('rules'); });
    $('lobby-start').addEventListener('click', () => this.room_start());
    for (const b of $('lobby-seats').children) {
      b.addEventListener('click', () => {
        if (b.disabled) return;
        this.seat_choice = parseInt(b.dataset.seats, 10);
        this.audio.click();
        if (this.online) this.render_lobby(this.online.lobby_info());
      });
    }
    const params = new URLSearchParams(location.search);
    // Un enlace con ?servidor= trae ya elegido el sitio: quien invita decide.
    const srv = params.get('servidor');
    // Donde esta corriendo esto decide que se ofrece por defecto:
    //
    //   dentro de Claude      el canal `room` existe: «aqui mismo».
    //   servido por el juego  la marca lo dice, y la direccion es esta misma.
    //   en cualquier otro     Vercel, Pages, el APK, Electron: ahi no hay canal
    //                         de Claude ni sala propia, asi que «mi servidor»
    //                         con la casilla vacia, a la espera de una direccion.
    //
    // Antes esto se adivinaba por el protocolo de la pagina, y en un alojamiento
    // de archivos acababa proponiendo como servidor a quien solo sirve archivos.
    const en_claude = !!(globalThis.claude && globalThis.claude.use);
    const con_sala = !!document.querySelector('meta[name="cartas-locas-servidor"]');
    const propio = con_sala ? location.host : '';
    try {
      $('lobby-server').value = srv || localStorage.getItem('uno3d_servidor') || propio;
      this.modo_red = srv ? 'servidor'
        : (localStorage.getItem('uno3d_modo_red') || (en_claude ? 'claude' : 'servidor'));
    } catch (e) { this.modo_red = en_claude && !srv ? 'claude' : 'servidor'; }
    this.net_mode();
    const room = params.get('room');
    if (room) { $('lobby-code').value = room; this.show('lobby'); }
    // Accesos directos del icono instalado (manifest.webmanifest).
    else if (params.get('modo') === 'sala') this.show('lobby');
    else if (params.get('modo') === 'solo') this.show('bots');
    $('lobby-name').value = localStorage.getItem('uno3d_name') || '';
  }

  // ------------------------------------------------------------- selector reglas
  build_rule_selector() {
    const list = $('rules-list');
    const defs = [
      { key: 'deck_type', kind: 'seg', options: [['Clásico', DeckType.CLASSIC], ['No Mercy', DeckType.NO_MERCY]] },
      { key: 'stacking_enabled', kind: 'bool' },
      { key: 'mixed_stacking', kind: 'bool' },
      { key: 'seven_rule', kind: 'bool' },
      { key: 'zero_rule', kind: 'bool' },
      { key: 'mercy_enabled', kind: 'bool' },
      { key: 'mercy_limit', kind: 'step', min: 10, max: 40 },
      { key: 'draw_until_match', kind: 'bool' },
      { key: 'force_play_drawn', kind: 'bool' },
      { key: 'jump_in', kind: 'bool' },
      { key: 'challenge_wild4', kind: 'bool' },
      { key: 'uno_penalty_cards', kind: 'step', min: 0, max: 6 },
      { key: 'win_points', kind: 'seg', options: [['Una ronda', 0], ['250', 250], ['500', 500]] },
    ];
    list.innerHTML = '';
    this.rule_rows = [];
    for (const d of defs) {
      const row = document.createElement('div');
      row.className = 'rule';
      const lab = document.createElement('label');
      lab.textContent = RULE_LABELS[d.key];
      row.appendChild(lab);
      let ctrl;
      if (d.kind === 'bool') {
        ctrl = document.createElement('div');
        ctrl.className = 'switch';
        ctrl.innerHTML = '<i></i>';
        ctrl.addEventListener('click', () => {
          if (this.rules.is_disabled(d.key)) return;
          this.rules[d.key] = !this.rules[d.key];
          if (d.key === 'stacking_enabled' && this.rules.stacking_enabled) {
            this.rules.mixed_stacking = true;
          }
          this.audio.click(); this.refresh_rules();
        });
      } else if (d.kind === 'seg') {
        ctrl = document.createElement('div');
        ctrl.className = 'seg';
        for (const [text, val] of d.options) {
          const b = document.createElement('button');
          b.textContent = text; b.dataset.val = String(val);
          b.addEventListener('click', () => { this.rules[d.key] = val; this.audio.click(); this.refresh_rules(); });
          ctrl.appendChild(b);
        }
      } else {
        ctrl = document.createElement('div');
        ctrl.className = 'stepper';
        const minus = document.createElement('button'); minus.textContent = '−';
        const val = document.createElement('span');
        const plus = document.createElement('button'); plus.textContent = '+';
        minus.addEventListener('click', () => { this.rules[d.key] = Math.max(d.min, this.rules[d.key] - 1); this.audio.click(); this.refresh_rules(); });
        plus.addEventListener('click', () => { this.rules[d.key] = Math.min(d.max, this.rules[d.key] + 1); this.audio.click(); this.refresh_rules(); });
        ctrl.append(minus, val, plus);
        ctrl.valEl = val;
      }
      row.appendChild(ctrl);
      list.appendChild(row);
      this.rule_rows.push({ def: d, row, ctrl });
    }
    $('sw-nomercy').addEventListener('click', () => {
      const on = this.rules.preset_name !== 'No Mercy';
      this.rules = on ? RuleSettings.no_mercy() : RuleSettings.classic();
      this.audio.click(); this.refresh_rules();
    });
    this.refresh_rules();
  }

  refresh_rules() {
    for (const { def, row, ctrl } of this.rule_rows) {
      const disabled = this.rules.is_disabled(def.key);
      row.classList.toggle('off', disabled);
      if (def.kind === 'bool') ctrl.classList.toggle('on', !disabled && !!this.rules[def.key]);
      else if (def.kind === 'seg') {
        for (const b of ctrl.children) b.classList.toggle('sel', String(this.rules[def.key]) === b.dataset.val);
      } else ctrl.valEl.textContent = String(this.rules[def.key]);
    }
    $('preset-tag').textContent = this.rules.preset_name;
    $('sw-nomercy').classList.toggle('on', this.rules.preset_name === 'No Mercy');
  }

  // ------------------------------------------------------------------ partida
  start_game() {
    this.audio.unlock();
    if (pwa.is_installed()) pwa.go_fullscreen(document.documentElement, this.orientation);
    this.online = null;
    this.me = LOCAL;
    const count = this.bots + 1;
    const names = ['Tú'];
    const bot_names = ['Nina', 'Teo', 'Lia'];
    for (let i = 0; i < this.bots; i++) names.push(bot_names[i]);
    this.session = new GameSession({ player_count: count, rules: this.rules, names });
    this.world.set_seats(count, this.me);
    this.hud.set_players(names, count, this.me);
    this.show(null);
    for (const s of ['menu', 'bots', 'rules', 'lobby', 'result']) $(s).classList.add('hidden');
    this.world.set_pointer(0, 0);
    this.audio.deal();
    this.enqueue(this.session.start_round());
  }

  // --------------------------------------------------------------- en linea
  lobby_say(text, kind = '') {
    $('lobby-status').textContent = text || '';
    $('lobby-status').className = `lobby-status${kind ? ' ' + kind : ''}`;
  }

  lobby_name() {
    const n = $('lobby-name').value.trim().slice(0, 14);
    if (n) localStorage.setItem('uno3d_name', n);
    return n;
  }

  net_callbacks() {
    return {
      on_lobby: (info) => this.render_lobby(info),
      on_return_lobby: (info) => this.back_to_lobby(info),
      on_start: (info) => this.begin_online(info),
      on_events: (ev) => this.enqueue(ev),
      on_state: () => { if (this.session) this.sync_all(); },
      // Durante la partida el vestibulo no se ve: el aviso va al HUD.
      on_error: (t) => { this.lobby_say(t, 'bad'); if (this.session) this.hud.toast(t, 4200); },
      // Un aviso que no es un fallo: «espera, que esto va». En gris, no en rojo.
      on_info: (t) => { this.lobby_say(t); if (this.session) this.hud.toast(t, 3000); },
    };
  }

  /**
   * Dos sitios donde puede vivir una sala, con la misma pinta para el jugador:
   *
   *   aqui mismo  el canal del artefacto de Claude. Cero instalacion, pero
   *               manda una pestana y hace falta permiso de edicion.
   *   mi servidor un servidor propio con server/server.mjs. Hay que levantarlo,
   *               y a cambio la partida aguanta aunque se vaya quien la creo.
   */
  net_mode(modo) {
    if (modo) {
      this.modo_red = modo;
      try { localStorage.setItem('uno3d_modo_red', modo); } catch (e) {}
    }
    const srv = this.modo_red === 'servidor';
    $('lobby-mode-claude').classList.toggle('on', !srv);
    $('lobby-mode-server').classList.toggle('on', srv);
    $('lobby-server').classList.toggle('hidden', !srv);
    $('lobby-hint').textContent = srv
      ? 'La partida la lleva tu servidor: puede irse cualquiera, incluso quien abrió la sala, y los asientos vacíos los juegan bots. Levántalo con «node server/server.mjs --port=9080» y escribe aquí su dirección.'
      : 'Quien crea la sala lleva la partida y no puede cerrar la pestaña. Hace falta que todos tengan permiso de edición sobre esta página: con acceso de solo lectura el canal no deja enviar nada.';
    return this.modo_red;
  }

  /** La direccion del servidor se recuerda entre visitas: se teclea una vez. */
  server_addr() {
    const v = $('lobby-server').value.trim();
    if (v) { try { localStorage.setItem('uno3d_servidor', v); } catch (e) {} }
    return v;
  }

  new_room() {
    if (this.modo_red !== 'servidor') return new NetworkManager(this.net_callbacks());
    const addr = this.server_addr();
    if (!addr) { this.lobby_say('Escribe la dirección de tu servidor.', 'bad'); return null; }
    const net = new ServerRoom(this.net_callbacks());
    net.set_server(addr);
    return net;
  }

  async room_create() {
    const name = this.lobby_name();
    if (!name) { this.lobby_say('Escribe tu nombre para que los demás te reconozcan.', 'bad'); return; }
    this.audio.click();
    this.leave_room();
    this.lobby_say('Abriendo la sala…');
    const net = this.new_room();
    if (!net) return;
    this.online = net;
    if (!await net.create(name, this.rules)) { if (this.online === net) this.online = null; }
  }

  async room_join() {
    const name = this.lobby_name();
    if (!name) { this.lobby_say('Escribe tu nombre para que los demás te reconozcan.', 'bad'); return; }
    const code = parse_room_code($('lobby-code').value);
    if (!code) { this.lobby_say('Ese código no vale: son 6 letras y números, o el enlace completo.', 'bad'); return; }
    this.audio.click();
    this.leave_room();
    this.lobby_say(`Buscando la sala ${code}…`);
    const net = this.new_room();
    if (!net) return;
    this.online = net;
    if (!await net.join(code, name)) { if (this.online === net) this.online = null; }
  }

  room_start() {
    if (!this.online || !this.online.is_leader) return;
    const info = this.online.lobby_info();
    const humans = info.players.length;
    this.audio.click();
    // Las sillas vacias las ocupan bots, como en una partida local.
    this.online.start(Math.max(2, Math.min(MAX_SEATS, this.seat_choice || humans)));
  }

  copy_invite() {
    if (!this.online || !this.online.code) return;
    // Con servidor propio el enlace lleva tambien a donde conectarse: sin eso,
    // quien lo recibe entraria con el codigo correcto en el sitio equivocado.
    const url = this.online.url
      ? server_invite_url(this.online.code, this.online.url)
      : invite_url(this.online.code);
    const done = () => this.lobby_say('Enlace copiado: pégalo donde quieras.', 'good');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, () => this.show_invite_fallback(url));
    } else this.show_invite_fallback(url);
  }

  /** Sin portapapeles (o sin permiso): se deja el enlace seleccionado. */
  show_invite_fallback(url) {
    const el = $('lobby-link');
    el.style.position = 'static';
    el.style.opacity = '1';
    el.style.width = '100%';
    el.style.height = 'auto';
    el.style.pointerEvents = 'auto';
    el.className = 'btn lobby-input';
    el.value = url;
    el.removeAttribute('aria-hidden');
    el.select();
    this.lobby_say('Copia este enlace a mano y mándaselo a quien quieras.', '');
  }

  render_lobby(info) {
    const joined = !!info.code;
    $('lobby-entry').classList.toggle('hidden', joined);
    $('lobby-room').classList.toggle('hidden', !joined);
    if (!joined) return;
    $('lobby-room-code').textContent = info.code;
    // `is_leader`, no `is_host`: con servidor propio manda el servidor, pero el
    // vestibulo (reglas, sillas y la salida) sigue siendo de quien abrio la sala.
    const manda = !!info.is_leader;
    $('lobby-start').style.display = manda ? '' : 'none';
    $('lobby-rules').style.display = manda ? '' : 'none';
    $('lobby-seats-row').style.display = manda ? '' : 'none';
    const box = $('lobby-players');
    box.innerHTML = '';
    for (const p of info.players) {
      const row = document.createElement('div');
      row.className = 'lobby-player' + (p.bot ? ' bot' : (p.connected ? '' : ' off'));
      const tag = p.you ? 'tú' : (p.bot ? 'bot' : (p.connected ? '' : 'desconectado'));
      row.innerHTML = `<span class="dot"></span><span class="who"></span><span class="tag">${tag}</span>`;
      // La corona sigue a quien manda: con servidor, si se va quien abrio la
      // sala el mando pasa a otro y la lista tiene que contarlo.
      const jefe = Number.isInteger(info.leader_seat) ? info.leader_seat : 0;
      row.querySelector('.who').textContent = `${p.seat === jefe ? '👑 ' : ''}${p.name}`;
      box.appendChild(row);
    }
    if (manda) {
      const humans = info.players.length;
      // Las sillas no pueden ser menos que las personas ya dentro.
      if (this.seat_choice < humans) this.seat_choice = Math.max(2, humans);
      const seats = Math.max(2, Math.min(MAX_SEATS, this.seat_choice));
      for (const b of $('lobby-seats').children) {
        const v = parseInt(b.dataset.seats, 10);
        b.disabled = v < humans;
        b.classList.toggle('sel', v === seats);
      }
      const bots = seats - humans;
      $('lobby-start').textContent = bots > 0 ? `Empezar · ${bots} bot${bots > 1 ? 's' : ''}` : `Empezar · ${seats} jugadores`;
      if (!info.sealed) this.lobby_say('Este navegador no cifra las manos: se juega igual, pero evita partidas importantes.', 'bad');
      else if (humans < 2) this.lobby_say('Comparte la invitación, o empieza ya y los bots ocupan las sillas libres.');
      else this.lobby_say(`${humans} personas dentro${bots > 0 ? ` y ${bots} bot${bots > 1 ? 's' : ''}` : ''}. Puedes empezar cuando queráis.`, 'good');
    } else {
      this.lobby_say('Dentro de la sala. Esperando a que empiece quien la creó.', 'good');
    }
  }

  begin_online(info) {
    this.audio.unlock();
    this.me = info.me;
    this.rules = info.rules.clone();
    this.session = info.session;
    this.queue.length = 0;
    this.draining = false;
    this.refresh_rules();
    this.world.set_seats(info.player_count, this.me);
    const players = this.online.lobby_info().players;
    const faces = info.names.map((_, i) => (players[i] && players[i].bot ? '🤖' : '🧑'));
    this.hud.set_players(info.names, info.player_count, this.me, faces);
    this.show(null);
    for (const sc of ['menu', 'bots', 'rules', 'lobby', 'result']) $(sc).classList.add('hidden');
    this.world.set_pointer(0, 0);
    this.audio.deal();
    if (this.online.is_host) {
      this.enqueue(this.session.start_round());
    } else {
      this.sync_all();
      this.hud.set_banner('REPARTIENDO…');
    }
  }

  back_to_lobby(info) {
    this.session = null;
    this.queue.length = 0;
    this.draining = false;
    this.seat_choice = 0;
    this.hud.show_color_wheel(false);
    this.hud.show_dialog(false);
    this.hud.set_banner(null);
    this.render_lobby(info);
    this.show('lobby');
  }

  leave_room() {
    if (!this.online) return;
    this.online.close();
    this.online = null;
    this.me = LOCAL;
    this.lobby_say('');
    $('lobby-entry').classList.remove('hidden');
    $('lobby-room').classList.add('hidden');
    this.seat_choice = 0;
  }

  /**
   * Unico punto por el que pasa una intencion del jugador.
   * En local y en el anfitrion se aplica al motor; en un cliente se manda al
   * anfitrion, que es quien manda. `precheck` solo sirve para contestar al
   * instante a una jugada imposible: la decision real la toma el anfitrion.
   */
  order(kind, data, local_fn, precheck = null) {
    if (this.online && !this.online.is_host) {
      if (!this.session || this.draining) return false;
      if (precheck && !precheck()) { this.audio.block(); return false; }
      this.online.send_intent(kind, data);
      return true;
    }
    return this.act(local_fn);
  }

  /** Devuelve true si la intencion produjo eventos; false si se rechazo. */
  act(fn) {
    if (!this.session || this.draining) return false;
    const ev = fn();
    if (!ev || ev.length === 0) { this.audio.block(); return false; }
    this.enqueue(ev);
    return true;
  }

  /**
   * La camara sigue al puntero de lejos, y de paso se levanta la carta que
   * queda debajo. Solo con raton: en tactil el dedo esta casi siempre sobre
   * una carta y el mundo bailaria sin que nadie lo pida.
   */
  on_pointer(e) {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    if (this.world.dragging) return;
    this.world.set_hover_enabled(true);
    const r = this.world.rect || this.world.canvas.getBoundingClientRect();
    this.world.set_pointer(
      ((e.clientX - r.left) / r.width) * 2 - 1,
      -(((e.clientY - r.top) / r.height) * 2 - 1),
    );
    if (!this.session || this.draining) return;
    if (this.world.update_hover()) this.audio.click();
    const sobre = this.world.hovered || this.world.deck_hit();
    this.world.canvas.style.cursor = sobre ? 'pointer' : '';
  }

  try_play(card_id) {
    if (!this.session) return;
    const st = this.session.state;
    let ok = false;
    const eng = this.session.engine;
    if ((st.phase === Phase.PLAYING || st.phase === Phase.CHALLENGING) && st.current === this.me) {
      ok = this.order('play', { card_id }, () => this.session.play_card(this.me, card_id),
        () => eng.can_play(st, this.me, card_id));
    } else if (this.rules.jump_in) {
      ok = this.order('jump_in', { card_id }, () => this.session.jump_in(this.me, card_id),
        () => eng.can_jump_in(st, this.me, card_id));
    } else this.audio.block();
    // Una jugada invalida solo sonaba: ahora la carta tambien se sacude.
    if (!ok) this.world.reject(card_id);
    return ok;
  }

  /** Responde a un desafio +4 acumulando la carta de menor draw_value valida. */
  stack_in_challenge() {
    if (!this.session) return;
    const st = this.session.state, eng = this.session.engine;
    if (st.phase !== Phase.CHALLENGING || st.current !== this.me) return;
    const ids = eng.playable_ids(st, this.me);
    if (!ids.length) return;
    const cards = ids.map((id) => st.find_card(this.me, id)).filter(Boolean)
      .sort((a, b) => a.draw_value - b.draw_value);
    if (cards.length) this.try_play(cards[0].id);
  }

  /**
   * Si esa carta entraria ahora mismo, sin intentarlo.
   *
   * Hace falta para el arrastre: al soltar hay que saber, antes de tocar nada,
   * si la carta se va o vuelve a la mano. Preguntar jugando seria tarde.
   */
  puede_jugar(card_id) {
    if (!this.session) return false;
    const st = this.session.state;
    const eng = this.session.engine;
    if ((st.phase === Phase.PLAYING || st.phase === Phase.CHALLENGING) && st.current === this.me) {
      return eng.can_play(st, this.me, card_id);
    }
    if (this.rules.jump_in) return eng.can_jump_in(st, this.me, card_id);
    return false;
  }

  press_uno() {
    if (!this.session) return;
    const st = this.session.state;
    const w = st.uno_window;
    this.audio.unlock();
    if (w && w.player !== this.me) this.order('catch_uno', { target: w.player }, () => this.session.catch_uno(this.me, w.player));
    else this.order('call_uno', {}, () => this.session.call_uno(this.me));
  }

  pick_color(c) {
    if (!this.session) return;
    const st = this.session.state;
    const chooser = st.pending_roulette ? st.current : (st.resume ? st.resume.player : st.current);
    if (chooser !== this.me) return;
    this.hud.show_color_wheel(false);
    this.order('color', { color: c }, () => this.session.choose_color(this.me, c));
  }

  pick_avatar(i) {
    if (!this.session) return;
    const st = this.session.state;
    if (st.phase !== Phase.CHOOSING_SWAP_TARGET) return;
    if (!st.resume || st.resume.player !== this.me) return;
    this.order('swap', { target: i }, () => this.session.choose_swap_target(this.me, i));
  }

  /**
   * Un solo gesto sobre la escena vale para todo: al soltar se mira que hay
   * bajo el puntero. Si es una carta de la mano, se juega; si es el mazo, se
   * roba; si no hay nada, no pasa nada.
   *
   * Se resuelve en `pointerup` y no en `pointerdown` porque asi el dedo puede
   * apoyarse, mirar y retirarse sin jugar: apretar no compromete nada.
   */
  bind_canvas() {
    const cv = this.world.canvas;
    let modo = null;      // 'carta' mientras se arrastra una, 'camara' si no
    let desde = null;     // donde empezo el gesto, para distinguir toque de arrastre
    let movido = false;
    let dedo = null;      // que puntero manda: los demas se ignoran

    const mover = (e, gira) => {
      const r = this.world.rect || cv.getBoundingClientRect();
      this.world.set_pointer(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -(((e.clientY - r.top) / r.height) * 2 - 1),
        gira,
      );
    };

    cv.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      // Un segundo dedo no empieza otro gesto. Antes lo hacia, y al apoyarlo
      // mientras se arrastraba una carta el gesto pasaba a ser de camara: la
      // carta se quedaba cogida para siempre, suspendida en el aire, sin nadie
      // que la soltara. El primero que toca manda hasta que levante.
      if (modo) return;
      dedo = e.pointerId;
      desde = { x: e.clientX, y: e.clientY };
      movido = false;
      if (e.pointerType && e.pointerType !== 'mouse') this.world.set_hover_enabled(false);
      mover(e, false);
      if (this.session && !this.draining && this.world.grab()) {
        modo = 'carta';
        this.hud.set_drop_hint(true);
        cv.style.cursor = 'grabbing';
      } else {
        // Arrastrar el fondo gira la vista. Es la unica forma de mover la
        // camara con el dedo: en tactil no hay puntero que seguir de lejos.
        modo = 'camara';
        this.world.set_parallax_hold(true);
      }
      cv.setPointerCapture?.(e.pointerId);
    });

    // El resto del gesto se escucha en la ventana, no en el lienzo. En un
    // movil el dedo se sale del lienzo o el navegador se lleva el evento, y
    // entonces el `pointerup` nunca llegaba: la carta se quedaba flotando en
    // el aire para siempre. En la ventana siempre llega.
    window.addEventListener('pointermove', (e) => {
      if (!modo || e.pointerId !== dedo) return;
      const tol = e.pointerType === 'touch' ? 14 : 6;
      if (desde && Math.hypot(e.clientX - desde.x, e.clientY - desde.y) > tol) movido = true;
      mover(e, modo === 'camara');
      if (modo === 'carta') {
        const dentro = this.world.drag_to();
        cv.style.cursor = dentro ? 'copy' : 'grabbing';
      }
    });

    const soltar = (e, cancelado) => {
      if (!modo) return;
      if (e.pointerId !== undefined && e.pointerId !== dedo) return;
      const era = modo;
      modo = null;
      dedo = null;
      cv.style.cursor = '';
      if (e.pointerId !== undefined) { try { cv.releasePointerCapture(e.pointerId); } catch (err) { /* ya suelto */ } }
      if (era === 'carta') {
        this.hud.set_drop_hint(false);
        const r = this.world.release();
        if (!r) return;
        // Se juega al soltarla sobre el tablero, y tambien con un toque seco:
        // quien prefiera tocar no tiene que aprender el gesto nuevo.
        const quiere = !cancelado && (r.soltable || !movido);
        const entra = quiere && this.puede_jugar(r.card.id);
        if (entra) r.mesh.visible = false;
        this.world.return_card(r.mesh, entra);
        if (quiere) this.try_play(r.card.id);
        return;
      }
      if (era === 'camara') {
        this.world.set_parallax_hold(false);
        this.world.reset_parallax();
      }
      if (cancelado || movido) return;
      if (!this.session || this.draining) return;
      const st = this.session.state;
      if (st.phase !== Phase.PLAYING || st.current !== this.me) return;
      if (this.world.deck_hit()) {
        if (this.session.engine.must_stack(st, this.me)) {
          this.audio.block();
          this.hud.toast('¡Tienes carta para acumular! Debes jugarla.');
          return;
        }
        this.order('draw', {}, () => this.session.draw(this.me));
      }
    };
    window.addEventListener('pointerup', (e) => soltar(e, false));
    window.addEventListener('pointercancel', (e) => soltar(e, true));
    // Ultima red: si la pestana se va o la ventana pierde el foco con una
    // carta en el aire, vuelve a la mano en vez de quedarse colgada.
    const abandonar = () => { if (modo) soltar({ pointerId: undefined }, true); };
    window.addEventListener('blur', abandonar);
    document.addEventListener('visibilitychange', () => { if (document.hidden) abandonar(); });
  }

  // ------------------------------------------------------------- paneles
  /** Enganches de los dos modales propios: escenarios y ajustes. */
  bind_panels() {
    const abrir = (id, on) => $(id).classList.toggle('open', on);
    $('btn-worlds').addEventListener('click', () => { this.audio.click(); this.render_worlds(); abrir('worlds', true); });
    $('worlds-close').addEventListener('click', () => abrir('worlds', false));
    $('worlds').addEventListener('click', (e) => { if (e.target.id === 'worlds') abrir('worlds', false); });
    for (const t of document.querySelectorAll('.cat-tab')) {
      t.addEventListener('click', () => {
        this.audio.click();
        this.world_filter = t.dataset.filter || 'all';
        for (const o of document.querySelectorAll('.cat-tab')) o.classList.toggle('on', o === t);
        this.render_worlds();
      });
    }
    $('btn-settings').addEventListener('click', () => { this.audio.click(); abrir('settings', true); });
    $('settings-close').addEventListener('click', () => abrir('settings', false));
    $('settings').addEventListener('click', (e) => { if (e.target.id === 'settings') abrir('settings', false); });
    $('set-worlds').addEventListener('click', () => { abrir('settings', false); this.render_worlds(); abrir('worlds', true); });
    $('set-sound').addEventListener('click', () => this.toggle_sound());
    $('btn-sound-game').addEventListener('click', () => this.toggle_sound());
    $('set-parallax').addEventListener('change', (e) => this.world.set_parallax(e.target.checked));
    $('set-parallax-range').addEventListener('input', (e) => {
      const pct = parseInt(e.target.value, 10) || 0;
      this.world.set_parallax_strength(pct / 100);
      $('set-parallax-val').textContent = `${pct}%`;
    });
    for (const b of document.querySelectorAll('#set-orient button')) {
      b.addEventListener('click', () => this.set_orientation(b.dataset.orient || 'auto'));
    }
  }

  render_orientation(note = '') {
    const labels = { auto: 'Auto', portrait: 'Vertical', landscape: 'Horizontal' };
    const stateEl = $('set-orient-state');
    const noteEl = $('set-orient-note');
    if (stateEl) stateEl.textContent = labels[this.orientation] || 'Auto';
    if (noteEl) noteEl.textContent = note;
    for (const b of document.querySelectorAll('#set-orient button')) {
      b.classList.toggle('on', b.dataset.orient === this.orientation);
    }
  }

  async set_orientation(mode) {
    if (mode !== 'auto' && mode !== 'portrait' && mode !== 'landscape') mode = 'auto';
    this.audio.click();
    this.orientation = mode;
    try { localStorage.setItem('uno3d_orientacion', mode); } catch (e) { /* sin memoria */ }
    this.render_orientation();
    const is_mobile = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const res = await pwa.apply_orientation(mode, { fullscreen: is_mobile && mode !== 'auto' });
    this.world.resize();
    this.hud.layout_avatars();
    this.sync_hud();
    if (mode === 'auto') {
      this.render_orientation('Rotación libre según cómo sostengas el móvil.');
    } else if (res === 'ok') {
      this.render_orientation(mode === 'portrait' ? 'Bloqueado en vertical.' : 'Bloqueado en horizontal.');
    } else {
      this.render_orientation('Tu navegador no permite bloquear el giro aquí: gira el móvil o instálalo para fijarlo.');
    }
  }

  toggle_sound() {
    this.audio.unlock();
    const on = !this.audio.enabled;
    this.audio.set_enabled(on);
    $('btn-sound').textContent = `Sonido: ${on ? 'activado' : 'apagado'}`;
    $('set-sound-state').textContent = on ? 'Activado 🔊' : 'Silencio 🔇';
    $('sound-icon').textContent = on ? '🔊' : '🔇';
  }

  // ------------------------------------------------------------- escenarios
  /** Pinta la rejilla del selector, filtrada por la pestaña activa. */
  render_worlds() {
    const grid = $('worlds-grid');
    grid.innerHTML = '';
    const filtro = this.world_filter || 'all';
    for (const w of SCENARIOS) {
      if (filtro !== 'all' && w.cat !== filtro) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'world-card' + (w.id === this.scenario ? ' on' : '');
      b.dataset.world = w.id;
      const thumb = document.createElement('div');
      thumb.className = 'world-thumb';
      thumb.style.background = w.thumb;
      const pill = document.createElement('span');
      pill.className = 'cat-pill';
      pill.textContent = w.badge;
      const ico = document.createElement('span');
      ico.className = 'ico';
      ico.textContent = w.icon;
      const badge = document.createElement('span');
      badge.className = 'world-badge';
      badge.textContent = 'Activo';
      thumb.append(pill, ico, badge);
      const name = document.createElement('div');
      name.className = 'world-name';
      name.textContent = w.name;
      const sub = document.createElement('div');
      sub.className = 'world-sub';
      sub.textContent = w.subtitle;
      b.append(thumb, name, sub);
      b.addEventListener('click', () => {
        this.set_scenario(w.id);
        $('worlds').classList.remove('open');
      });
      grid.appendChild(b);
    }
  }

  set_scenario(id) {
    const e = this.world.set_scenario(id);
    this.scenario = e.id;
    try { localStorage.setItem('uno3d_escenario', e.id); } catch (err) { /* sin memoria, da igual */ }
    $('set-world-name').textContent = `${e.name} ${e.icon}`;
    this.render_worlds();
    this.audio.scenario();
    this.hud.flash();
    this.hud.toast(`Escenario: ${e.name} ${e.icon}`);
    // Los rivales se sientan distinto sobre una mesa que sobre un planeta.
    if (this.session) {
      const st = this.session.state;
      for (let i = 0; i < st.player_count; i++) {
        if (i !== this.me) this.world.sync_opponent(i, st.hands[i].length);
      }
      this.hud.layout_avatars();
    }
  }

  // ------------------------------------------------------------------ eventos
  enqueue(ev) {
    // El anfitrion publica lo que acaba de pasar antes de pintarlo.
    if (this.online && this.online.is_host && ev && ev.length) this.online.broadcast(ev);
    if (!ev || !ev.length) { this.sync_all(); return; }
    this.queue.push(...ev);
    this.drain();
  }

  async drain() {
    if (this.draining) return;
    this.draining = true;
    this.session.set_paused(true);
    this.hud.show_color_wheel(false);
    this.hud.show_dialog(false);
    while (this.queue.length) {
      const e = this.queue.shift();
      if (e.type === 'card_drawn') {
        const run = [e];
        while (this.queue.length && this.queue[0].type === 'card_drawn' && this.queue[0].player === e.player) {
          run.push(this.queue.shift());
        }
        await this.animate_draws(e.player, run);
      } else {
        await this.play_event(e);
      }
    }
    while (this.world.busy) await wait(0.04);
    this.draining = false;
    this.sync_all();
    if (this.session) this.session.set_paused(false);
  }

  async play_event(e) {
    const st = this.session.state;
    switch (e.type) {
      case 'round_started': {
        // La mesa empieza vacia y las cartas salen del mazo, asiento por asiento.
        this.world.sync_discard([]);
        this.world.sync_hand([], new Set(), false);
        for (let i = 0; i < st.player_count; i++) if (i !== this.me) this.world.sync_opponent(i, 0);
        this.world.set_ring(st.active_color, st.direction);
        this.world.hide_skip();
        const dealt = 7 * st.player_count + 1;
        this.world.sync_deck(st.deck.length + dealt);
        await wait(0.2);
        await this.world.animate_deal(st.player_count, 7);
        for (let i = 0; i < st.player_count; i++) if (i !== this.me) this.world.sync_opponent(i, st.hands[i].length);
        // La mano aparece en cuanto aterriza el reparto, antes de la primera
        // del descarte: asi las cartas que vuelan se convierten en tu mano.
        this.sync_hud();
        this.world.sync_deck(st.deck.length);
        await this.world.animate_play(e.first_card, this.world.deck_top_position());
        this.world.sync_discard(st.discard.map((c) => c.to_dict()));
        this.audio.card_hit();
        this.world.pulse_ring();
        await wait(0.2);
        break;
      }
      case 'card_played': {
        const local = e.player === this.me;
        if (local) {
          // La carta sale de la mano antes de volar: si no, se veria dos veces.
          this.world.sync_hand(st.hands[this.me], new Set(), false);
        } else this.world.sync_opponent(e.player, e.hand_count);
        this.audio.card_hit();
        const card = CardData.from_dict(e.card);
        if (card.draw_value >= 4) { this.world.shake(0.22); this.audio.explosion(); }
        // Marca el sitio del golpe. Las cartas de castigo y las que cortan el
        // turno tienen que sentirse distintas de un numero cualquiera.
        const CORTA = [CardType.SKIP, CardType.REVERSE, CardType.SKIP_EVERYONE,
          CardType.DISCARD_ALL, CardType.WILD_COLOR_ROULETTE];
        if (card.is_draw || CORTA.includes(card.type)) {
          this.world.shockwave(card.is_wild ? st.active_color : card.color);
        }
        await this.world.animate_play(e.card, this.world.seat_world_position(e.player, 0.3));
        this.world.sync_discard(st.discard.map((c) => c.to_dict()));
        // El cilindro de «saltado» solo se queda si la carta corta el turno.
        if (card.type !== CardType.SKIP) this.world.hide_skip();
        break;
      }
      case 'discard_all':
        this.hud.toast(`¡Descarta todo! ${e.cards.length} cartas más`);
        this.world.sync_discard(st.discard.map((c) => c.to_dict()));
        if (e.player === this.me) this.world.sync_hand(st.hands[this.me], new Set(), false);
        else this.world.sync_opponent(e.player, e.hand_count);
        await wait(0.15);
        break;
      case 'color_changed':
        this.world.set_ring(e.color, st.direction);
        this.world.color_burst(e.color, 40);
        this.audio.click();
        break;
      case 'direction_changed':
        this.world.set_ring(st.active_color, e.direction);
        this.hud.toast(e.direction > 0 ? 'Sentido horario ↻' : 'Sentido antihorario ↺');
        await wait(0.12);
        break;
      case 'skipped':
        this.hud.stamp_skipped(e.player);
        this.world.show_skip(st.active_color, true, st.discard[st.discard.length - 1] || null);
        this.hud.burst('¡SALTADO!');
        this.audio.block();
        await wait(0.2);
        break;
      case 'skip_everyone':
        this.hud.float(e.player, '¡Otra vez!');
        await wait(0.2);
        break;
      case 'penalty_changed':
        if (e.amount > 0) this.hud.set_banner(`¡ACUMULACIÓN +${e.amount}!`);
        break;
      case 'hands_swapped':
        this.hud.float(e.a, '¡Cambio!');
        this.hud.float(e.b, '¡Cambio!');
        this.audio.deal();
        await wait(0.45);
        break;
      case 'hands_rotated':
        this.hud.toast('¡Las manos rotan!');
        this.audio.deal();
        await wait(0.45);
        break;
      case 'uno_window_opened':
        if (e.player !== this.me) this.hud.set_uno('catch');
        break;
      case 'uno_called':
        this.hud.float(e.player, '¡UNO!');
        if (e.player === this.me) this.hud.burst('¡UNO!');
        this.world.burst(CardColor.YELLOW, this.world.seat_world_position(e.player, 0.42), 50);
        this.audio.uno();
        await wait(0.3);
        break;
      case 'uno_caught':
        this.hud.toast(`¡PILLADO! ${this.session.names[e.target]} roba ${e.cards}`);
        this.audio.block();
        await wait(0.2);
        break;
      case 'uno_missed':
        this.hud.toast(`${this.session.names[e.player]} no dijo UNO: roba ${e.cards}`);
        this.audio.block();
        await wait(0.2);
        break;
      case 'challenge_resolved': {
        const lName = this.session.names[e.launcher] || 'El rival';
        const cName = this.session.names[e.challenger] || 'El retador';
        const amt = e.amount || 4;
        const fail = e.fail_penalty ?? (amt + (this.rules?.uno_penalty_cards ?? 2));
        if (!e.challenged) {
          this.hud.toast(`${cName} aceptó y roba ${amt}`);
        } else if (e.success) {
          const what = e.one ? `${lName} SÍ tenía ${e.one}.` : `${lName} tenía la carta.`;
          this.hud.toast(`¡Desafío acertado! ${what} ${lName} roba ${amt}.`);
        } else {
          const what = e.neg ? `${lName} NO tenía ${e.neg}.` : `${lName} no la tenía.`;
          this.hud.toast(`Desafío fallido: ${what} ${cName} roba ${fail}.`);
        }
        await wait(0.35);
        break;
      }
      case 'roulette_done':
        this.hud.toast(`Ruleta: ${e.count} cartas hasta sacar ${COLOR_LABELS[e.color].toLowerCase()}`);
        await wait(0.2);
        break;
      case 'roulette_exhausted':
        this.hud.toast('Mazo agotado durante la ruleta');
        break;
      case 'player_eliminated':
        this.hud.float(e.player, '¡Eliminado!');
        this.world.burst(CardColor.RED, this.world.seat_world_position(e.player, 0.42), 70);
        this.audio.eliminated();
        this.world.sync_opponent(e.player, 0);
        await wait(0.55);
        break;
      case 'deck_reshuffled':
        this.hud.toast('Se baraja el descarte');
        this.world.sync_deck(st.deck.length);
        await wait(0.2);
        break;
      case 'deck_empty':
        this.hud.toast('No quedan cartas para robar');
        break;
      case 'jump_in':
        this.hud.toast('¡Jump-In!');
        break;
      case 'turn_timeout':
        this.hud.toast('Tiempo agotado');
        break;
      case 'bot_takeover': {
        const name = this.session.names[e.player] || 'El jugador';
        if (e.player === this.me) {
          this.hud.toast(e.active
            ? 'Tardaste mucho: la IA juega por ti. Pulsa «Jugar» para volver.'
            : '¡Volviste a tomar el control!');
        } else {
          this.hud.toast(e.active
            ? `${name} tardó mucho: la IA juega por él`
            : `${name} volvió a jugar`);
        }
        this.sync_hud();
        break;
      }
      case 'drawn_playable':
        if (e.player === this.me) this.hud.toast('Puedes jugar esa carta o pasar');
        break;
      case 'turn_changed':
        this.world.pulse_ring();
        this.sync_hud();
        break;
      case 'round_over':
        this.audio.victory();
        await wait(0.5);
        this.show_result(e);
        break;
      case 'game_over':
        break;
      default:
        break;
    }
  }

  async animate_draws(player, run) {
    const st = this.session.state;
    if (run.length >= 2) this.hud.float(player, `+${run.length}`);
    for (let i = 0; i < run.length; i++) {
      const e = run[i];
      this.world.sync_deck(e.deck_count);
      this.audio.draw_card();
      const mia = player === this.me;
      this.world.animate_draw(this.world.seat_world_position(player, 0.2),
        mia ? CardData.from_dict(e.card) : null);
      if (!mia) this.world.sync_opponent(player, e.hand_count);
      await wait(0.08);                       // 0,08 s entre cartas
    }
    await wait(0.2);
    this.sync_hud();
  }

  // ------------------------------------------------------------------ sync
  sync_all() {
    if (!this.session) return;
    const st = this.session.state;
    this.world.sync_deck(st.deck.length);
    this.world.sync_discard(st.discard.map((c) => c.to_dict()));
    for (let i = 0; i < st.player_count; i++) if (i !== this.me) this.world.sync_opponent(i, st.hands[i].length);
    this.world.set_ring(st.active_color, st.direction);
    this.sync_hud();
  }

  sync_hud() {
    if (!this.session) return;
    const s = this.session, st = s.state, eng = s.engine;
    const is_my_afk = !!(s.is_afk && s.is_afk(this.me))
      && st.phase !== Phase.ROUND_OVER && st.phase !== Phase.GAME_OVER;
    const my_turn = !is_my_afk && st.phase === Phase.PLAYING && st.current === this.me;
    const playable = new Set(!is_my_afk && st.current === this.me ? eng.playable_ids(st, this.me) : []);
    this.world.sync_hand(st.hands[this.me], playable, my_turn);

    for (let i = 0; i < st.player_count; i++) {
      const is_actor = s.actor === i && !this.draining;
      this.hud.set_avatar(i, {
        count: st.hands[i].length,
        turn: st.current === i && st.phase !== Phase.ROUND_OVER,
        elim: st.eliminated[i],
        afk: !!(s.is_afk && s.is_afk(i)),
        pickable: !is_my_afk && st.phase === Phase.CHOOSING_SWAP_TARGET && st.resume && st.resume.player === this.me
          && i !== this.me && !st.eliminated[i],
        timer: is_actor ? { left: s.is_bot(i) ? -1 : s.timer, total: s.timer_total } : null,
      });
    }

    // Banner (se oculta si hay una modal encima: la rueda ya lleva su titulo)
    const chooser = st.pending_roulette ? st.current : (st.resume ? st.resume.player : -1);
    const forced_stack = !is_my_afk && eng.must_stack(st, this.me);
    if (forced_stack) this.hud.set_banner(`¡ACUMULACIÓN +${st.pending_draw}! DEBES JUGAR TU CARTA`);
    else if (st.pending_draw > 0) this.hud.set_banner(`¡ACUMULACIÓN +${st.pending_draw}!`);
    else if (!is_my_afk && st.phase === Phase.CHOOSING_COLOR && chooser === this.me) this.hud.set_banner('ELIGE UN COLOR');
    else if (my_turn) this.hud.set_banner('¡TU TURNO!');
    else if (!is_my_afk && st.phase === Phase.CHOOSING_SWAP_TARGET && st.resume && st.resume.player === this.me) this.hud.set_banner('ELIGE UN RIVAL');
    else if (st.phase === Phase.PLAYING || st.phase === Phase.CHOOSING_COLOR) this.hud.set_banner(`TURNO DE ${s.names[st.current].toUpperCase()}`);
    else this.hud.set_banner(null);

    // Modales
    const wheel = !is_my_afk && st.phase === Phase.CHOOSING_COLOR && chooser === this.me && !this.draining;
    this.hud.show_color_wheel(wheel, st.pending_roulette ? 'RULETA: ELIGE UN COLOR' : 'ELIGE UN COLOR');
    const dlg = !is_my_afk && st.phase === Phase.CHALLENGING && st.challenge_data
      && st.challenge_data.target === this.me && !this.draining;
    if (dlg) {
      const cd = st.challenge_data;
      const lName = s.names[cd.launcher] || 'El rival';
      const amt = st.pending_draw || 4;
      const fail = amt + (this.rules?.uno_penalty_cards ?? 2);
      const anyText = cd.any || 'alguna carta del color anterior';
      const badgeBg = cd.kind === 'color' && Number.isInteger(cd.color)
        ? ['#dc2626', '#2563eb', '#16a34a', '#eab308'][cd.color]
        : (cd.kind === 'number' ? '#0f766e' : '#7c3aed');
      const badgeFg = (cd.kind === 'color' && cd.color === CardColor.YELLOW) ? '#1f2937' : '#ffffff';
      const badgeText = cd.kind === 'color' && Number.isInteger(cd.color)
        ? `Color ${COLOR_LABELS[cd.color]}`
        : (cd.kind === 'number' ? `Número ${cd.value}` : (cd.subject || 'Especial'));
      const stackCards = [...playable].map((id) => st.find_card(this.me, id)).filter(Boolean)
        .sort((a, b) => a.draw_value - b.draw_value);
      const stackLabel = (this.rules.stacking_enabled && stackCards.length > 0)
        ? `Jugar mi ${stackCards[0].label}` : null;
      this.hud.show_dialog(true, {
        title: `Comodín +4 (Acumulado +${amt})`,
        badge: badgeText,
        badge_bg: badgeBg,
        badge_fg: badgeFg,
        text: `¿Crees que ${lName} tiene ${anyText}?`,
        stakes: `Si aciertas, ${lName} roba ${amt}. Si fallas, robas ${fail}.`
          + (stackLabel ? ' O acumula con tu carta.' : ''),
        stack_label: stackLabel,
        accept_label: `Aceptar (+${amt})`,
      });
    } else {
      this.hud.show_dialog(false);
    }
    if (wheel || dlg) this.hud.set_banner(null);

    // Botones
    this.hud.set_pass(!is_my_afk && eng.can_pass(st, this.me));
    this.hud.set_afk_bar(is_my_afk);
    const w = st.uno_window;
    if (w && w.player !== this.me) this.hud.set_uno('catch');
    else if (st.hands[this.me].length <= 2 && st.hands[this.me].length > 0) this.hud.set_uno('hot');
    else this.hud.set_uno('off');
    const can_draw = my_turn && !st.has_drawn && !forced_stack && (st.pending_draw > 0 || playable.size === 0);
    this.hud.set_deck_hint(can_draw);
    this.hud.layout_avatars();
  }

  show_result(e) {
    const s = this.session, st = s.state;
    const final = st.phase === Phase.GAME_OVER;
    $('result-title').textContent = e.winner === this.me ? '¡Has ganado!' : `Gana ${s.names[e.winner]}`;
    $('result-sub').textContent = final
      ? `${e.points} puntos en esta ronda. Partida terminada.`
      : `${e.points} puntos en esta ronda. Se juega hasta ${this.rules.win_points}.`;
    const box = $('result-scores');
    box.innerHTML = '';
    const order = st.scores.map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]);
    for (const [i, v] of order) {
      const row = document.createElement('div');
      row.className = 'score-row' + (i === e.winner ? ' win' : '');
      row.innerHTML = `<span>${s.names[i]}${st.eliminated[i] ? ' (eliminado)' : ''}</span><span>${v} pts</span>`;
      box.appendChild(row);
    }
    // Quien no manda en la sala no reparte la ronda siguiente: la pide.
    const guest = !!(this.online && !this.online.is_leader);
    $('btn-next').style.display = final || guest ? 'none' : '';
    $('btn-again').style.display = final && !this.online ? '' : 'none';
    $('btn-to-lobby').style.display = final && this.online ? '' : 'none';
    $('btn-tomenu').textContent = this.online ? 'Salir al menú' : 'Menú';
    if (final && this.online) {
      $('result-sub').textContent = guest
        ? `${e.points} puntos en esta ronda. Partida terminada. Puedes volver a la misma sala o salir.`
        : `${e.points} puntos en esta ronda. Partida terminada. Vuelve a la sala para jugar otra o invitar a más amigos.`;
    } else if (guest && !final) {
      $('result-sub').textContent += ' Esperando a quien creó la sala.';
    }
    $('result').classList.remove('hidden');
  }

  // ------------------------------------------------------------------ bucle
  loop() {
    const now = performance.now();
    const dt = Math.min((now - this.last_t) / 1000, 0.05);
    this.last_t = now;
    if (this.session && !this.draining) {
      const ev = this.session.tick(dt);
      if (ev.length) this.enqueue(ev);
      else this.tick_hud();
    }
    this.world.render(dt);
    // Red de seguridad para el aviso de soltar: si por lo que sea no queda
    // ningun arrastre vivo, el aviso se va. Se mira el cambio, no se escribe
    // en el DOM en cada fotograma.
    const arrastrando = !!this.world.dragging;
    if (arrastrando !== this.drop_visible) {
      this.drop_visible = arrastrando;
      this.hud.set_drop_hint(arrastrando);
    }
    // Los avatares son DOM pegados a sitios de la mesa: si la camara gira hay
    // que recolocarlos, o se quedarian flotando donde ya no hay nadie.
    if (this.world.camera_moved) {
      this.world.camera_moved = false;
      if (this.session) this.hud.layout_avatars();
    }
    requestAnimationFrame(() => this.loop());
  }

  tick_hud() {
    const s = this.session;
    if (!s || s.actor < 0) { this.hud.set_timer(null); return; }
    if (s.is_bot(s.actor)) { this.hud.set_timer(`${s.names[s.actor]} está pensando…`); }
    else if (s.timer >= 0) this.hud.set_timer(`${Math.ceil(s.timer)} s`);
    else this.hud.set_timer(null);
    const p = this.hud.pins[s.actor];
    if (p && !s.is_bot(s.actor)) {
      this.hud.set_avatar(s.actor, {
        count: s.state.hands[s.actor].length,
        turn: s.state.current === s.actor,
        elim: s.state.eliminated[s.actor],
        pickable: p.pin.classList.contains('pickable'),
        timer: { left: s.timer, total: s.timer_total },
      });
    }
  }
}

function wait(sec) { return new Promise((r) => setTimeout(r, sec * 1000)); }

try {
  window.game = new Game();
  // Marca para el guardian de index.html: a partir de aqui un fallo ya no es
  // un arranque con la cache envenenada, asi que no hay que recargar nada.
  window.__arrancado = true;
} catch (err) {
  // Sin WebGL no hay mesa 3D. El aviso lo pinta el guardian que index.html
  // instala antes de este modulo, para que el mensaje sea siempre el mismo.
  console.error(err);
  const falta_webgl = !document.createElement('canvas').getContext('webgl2');
  window.__crash(
    falta_webgl ? 'No se puede dibujar la mesa 3D' : 'El juego no pudo arrancar',
    falta_webgl
      ? 'Este navegador no tiene WebGL 2. Prueba con Chrome, Edge, Firefox o Safari actualizados, y comprueba que la aceleración por hardware esté activada.'
      : 'Algo falló al preparar la partida.',
    String((err && err.stack) || (err && err.message) || err));
}
