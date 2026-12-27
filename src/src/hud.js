// HUD: todo lo que va encima de la escena en HTML.
//
// Desde que la mano es 3D, aqui ya no hay cartas. Quedan los pines de avatar,
// que se proyectan desde el mundo cada vez que la camara se mueve, los avisos
// y los botones. Esta capa no decide nada: recibe lo que hay que mostrar.
const $ = (id) => document.getElementById(id);

// Caras de los asientos. La primera es la de quien juega, y los rivales van
// cogiendo las siguientes; el color del marco los separa de un vistazo.
const FACES = ['🙂', '🐸', '🐨', '🦊'];
const SKINS = ['', 'blue', 'olive', 'red'];

export class Hud {
  constructor(world, callbacks) {
    this.world = world;
    this.cb = callbacks;
    this.pins = [];
    this.me = 0;
    this.names = [];

    this.avatars_el = $('avatars');
    this.toast_el = $('toast');
    this.burst_el = $('uno-burst');
    this.banner_el = $('banner');
    this.timer_el = $('timer-text');
    this.deck_hint = $('deck-hint');
    this.drop_hint = $('drop-hint');
    this.uno_btn = $('btn-uno');
    this.pass_btn = $('btn-pass');
    this.flash_el = $('world-flash');

    this.uno_btn.addEventListener('click', () => this.cb.on_uno?.());
    this.pass_btn.addEventListener('click', () => this.cb.on_pass?.());
    const resumeBtn = $('btn-resume-play');
    if (resumeBtn) resumeBtn.addEventListener('click', () => this.cb.on_resume_play?.());
    for (const seg of document.querySelectorAll('.wheel-seg')) {
      seg.addEventListener('click', () => this.cb.on_color?.(parseInt(seg.dataset.color, 10)));
    }
    $('btn-challenge').addEventListener('click', () => this.cb.on_challenge?.(true));
    $('btn-stack').addEventListener('click', () => this.cb.on_stack?.());
    $('btn-accept').addEventListener('click', () => this.cb.on_challenge?.(false));
  }

  // ------------------------------------------------------------- avatares
  set_players(names, seat_count, me = 0, faces = []) {
    this.me = me;
    this.names = names.slice();
    this.avatars_el.innerHTML = '';
    this.pins = [];
    for (let i = 0; i < seat_count; i++) {
      const pin = document.createElement('div');
      pin.className = 'avatar-pin';
      const box = document.createElement('div');
      // El color depende de la silla vista desde aqui, no del indice: asi quien
      // juega lleva siempre el mismo marco aunque cambie de asiento en la sala.
      const rel = ((i - me) % seat_count + seat_count) % seat_count;
      box.className = 'avatar-box' + (SKINS[rel] ? ` ${SKINS[rel]}` : '');
      const face = document.createElement('div');
      face.className = 'face';
      face.textContent = faces[i] || FACES[rel] || '🙂';
      const count = document.createElement('div');
      count.className = 'count';
      count.textContent = '0';
      box.append(face, count);
      const tag = document.createElement('div');
      tag.className = 'name-tag';
      tag.textContent = names[i] || `Jugador ${i + 1}`;
      pin.append(box, tag);
      pin.addEventListener('click', () => {
        if (pin.classList.contains('pickable')) this.cb.on_avatar?.(i);
      });
      this.avatars_el.appendChild(pin);
      this.pins.push({ pin, box, count, tag });
    }
    this.layout_avatars();
  }

  /** Lleva cada pin al punto de pantalla que le toca en este encuadre. */
  layout_avatars() {
    this.pins.forEach((p, i) => {
      const s = this.world.seat_screen_position(i);
      p.pin.style.left = `${s.x}px`;
      p.pin.style.top = `${s.y}px`;
    });
  }

  set_avatar(i, { count, turn, elim, pickable, afk, timer }) {
    const p = this.pins[i];
    if (!p) return;
    p.count.textContent = String(count);
    p.box.classList.toggle('active-turn', !!turn);
    p.pin.classList.toggle('turn', !!turn);
    p.pin.classList.toggle('elim', !!elim);
    p.pin.classList.toggle('pickable', !!pickable);
    p.pin.classList.toggle('afk', !!afk);
    // El aro del turno es un degradado conico: el angulo marca lo que queda.
    const deg = timer && timer.total > 0 && timer.left >= 0
      ? Math.max(0, Math.min(1, timer.left / timer.total)) * 360
      : 360;
    p.box.style.setProperty('--turn-deg', `${deg}deg`);
  }

  /** Globo de texto sobre un avatar. */
  float(player, text) {
    const p = this.pins[player];
    if (!p) return;
    const b = document.createElement('div');
    b.className = 'speech-bubble';
    b.textContent = text;
    p.box.appendChild(b);
    setTimeout(() => b.remove(), 2200);
  }

  /** Sello rojo de «saltado» encima de quien pierde el turno. */
  stamp_skipped(player) {
    const p = this.pins[player];
    if (!p) return;
    const s = document.createElement('div');
    s.className = 'skipped-stamp';
    s.textContent = '⊘';
    p.box.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }

  // ------------------------------------------------------------- avisos
  set_banner(text) {
    this.banner_el.classList.toggle('hidden', !text);
    if (text) this.banner_el.textContent = text;
  }

  set_timer(text) {
    this.timer_el.textContent = text || '';
  }

  toast(text, ms = 1900) {
    this.toast_el.textContent = text;
    this.toast_el.classList.add('show');
    clearTimeout(this._toast_t);
    this._toast_t = setTimeout(() => this.toast_el.classList.remove('show'), ms);
  }

  /** El grito grande en mitad de la pantalla. */
  burst(text) {
    this.burst_el.textContent = text;
    this.burst_el.classList.remove('active');
    void this.burst_el.offsetWidth;          // reinicia la animacion
    this.burst_el.classList.add('active');
  }

  /** Destello al cambiar de escenario. */
  flash() {
    this.flash_el.style.opacity = '0.32';
    setTimeout(() => { this.flash_el.style.opacity = '0'; }, 160);
  }

  /** Mientras se arrastra una carta, se dice donde hay que soltarla. */
  set_drop_hint(show) {
    this.drop_hint.classList.toggle('hidden', !show);
    if (!show) return;
    // Justo encima del descarte, que es adonde hay que llevarla.
    const s = this.world.discard_screen_position();
    this.drop_hint.style.left = `${Math.round(s.x)}px`;
    this.drop_hint.style.top = `${Math.round(Math.max(96, s.y - 74))}px`;
  }

  set_deck_hint(show) {
    this.deck_hint.classList.toggle('hidden', !show);
    if (!show) return;
    const s = this.world.deck_screen_position();
    this.deck_hint.style.left = `${s.x}px`;
    this.deck_hint.style.top = `${s.y + 54}px`;
  }

  // ------------------------------------------------------------- botones
  set_uno(mode) {
    this.uno_btn.classList.toggle('hot', mode === 'hot');
    this.uno_btn.classList.toggle('catch', mode === 'catch');
  }

  set_pass(v) { this.pass_btn.classList.toggle('hidden', !v); }

  set_afk_bar(show) {
    const el = $('afk-bar');
    if (el) el.classList.toggle('hidden', !show);
  }

  // ------------------------------------------------------------- modales
  show_color_wheel(show, title = 'Elige un color') {
    $('color-pick').classList.toggle('open', !!show);
    if (show) $('pick-title').textContent = title;
  }

  show_dialog(show, opts = null) {
    $('dialog').classList.toggle('open', !!show);
    if (!show || !opts) return;
    if (typeof opts === 'string') {
      $('dialog-text').textContent = opts;
      return;
    }
    if (opts.title) $('dialog-title').textContent = opts.title;
    if (opts.text) $('dialog-text').textContent = opts.text;
    const stakes = $('dialog-stakes');
    if (stakes) stakes.textContent = opts.stakes || '';
    const badge = $('dialog-badge');
    if (badge) {
      if (opts.badge) {
        badge.textContent = opts.badge;
        badge.style.background = opts.badge_bg || '#334155';
        badge.style.color = opts.badge_fg || '#fff';
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
    const stackBtn = $('btn-stack');
    if (stackBtn) {
      if (opts.stack_label) {
        stackBtn.textContent = opts.stack_label;
        stackBtn.classList.remove('hidden');
      } else {
        stackBtn.classList.add('hidden');
      }
    }
    const acceptBtn = $('btn-accept');
    if (acceptBtn) acceptBtn.textContent = opts.accept_label || 'Aceptar';
  }
}
