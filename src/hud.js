// HUD 2D (DOM): abanico de la mano, avatares, banner, textos flotantes y botones.
import { CardData, COLOR_HEX, COLOR_LABELS } from './card_data.js';

const $ = (id) => document.getElementById(id);
const SWIPE_UP = 60;    // px para jugar deslizando de un tiron
const DRAG_START = 14;  // px hacia arriba para que la carta empiece a seguir al dedo

export class Hud {
  constructor(table, callbacks) {
    this.table = table;
    this.cb = callbacks;
    this.hand_wrap = $('hand-wrap');
    this.hand_el = $('hand');
    this.avatars_el = $('avatars');
    this.floats_el = $('floats');
    this.banner_el = $('banner');
    this.timer_el = $('timer-chip');
    this.uno_btn = $('btn-uno');
    this.pass_btn = $('btn-pass');
    this.deck_hint = $('deck-hint');
    this.card_pos = new Map();
    this.me = 0;              // asiento propio; set_players lo ajusta
    this.selected = null;
    this.avatars = [];
    this.touch_mode = false;

    this.uno_btn.addEventListener('click', () => this.cb.on_uno());
    this.pass_btn.addEventListener('click', () => this.cb.on_pass());
    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.pcard')) { this.selected = null; this.refresh_selection(); }
    });

    for (const b of document.querySelectorAll('#wheel button')) {
      b.addEventListener('click', () => this.cb.on_color(parseInt(b.dataset.color, 10)));
    }
    $('btn-challenge').addEventListener('click', () => this.cb.on_challenge(true));
    $('btn-accept').addEventListener('click', () => this.cb.on_challenge(false));
  }

  // ------------------------------------------------------------- avatares
  set_players(names, seat_count, me = 0, faces = []) {
    this.me = me;
    this.avatars_el.innerHTML = '';
    this.avatars = [];
    for (let i = 0; i < names.length; i++) {
      const el = document.createElement('div');
      el.className = 'avatar';
      el.innerHTML = `
        <div class="frame">
          <svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none"
            stroke="#F7C616" stroke-width="5" stroke-linecap="round"
            stroke-dasharray="289" stroke-dashoffset="289"></circle></svg>
          <div class="face">\u{1F9D1}</div>
          <div class="count">7</div>
        </div>
        <div class="name"></div>`;
      el.querySelector('.name').textContent = names[i];
      el.querySelector('.face').textContent = faces[i] || (i === me ? '\u{1F9D1}' : '\u{1F916}');
      el.addEventListener('click', () => this.cb.on_avatar(i));
      this.avatars_el.appendChild(el);
      this.avatars.push(el);
    }
    this.layout_avatars();
  }

  layout_avatars() {
    const r = this.table.canvas.getBoundingClientRect();
    this.avatars.forEach((el, i) => {
      // El avatar propio va siempre a la esquina, sea cual sea su asiento,
      // justo encima de la mano (que en vertical ocupa mucho mas alto).
      if (i === this.me) {
        const hand_h = Math.min(190, Math.max(96, r.height * 0.30));
        const own_h = el.offsetHeight || 118;
        el.style.left = '86px';
        el.style.top = `${Math.max(70, r.height - hand_h - own_h - 10)}px`;
        return;
      }
      const p = this.table.seat_screen_position(i);
      el.style.left = `${p.x}px`;
      el.style.top = `${p.y}px`;
    });
  }

  set_avatar(i, { count, turn, elim, pickable, timer }) {
    const el = this.avatars[i];
    if (!el) return;
    el.querySelector('.count').textContent = String(count);
    el.classList.toggle('turn', !!turn);
    el.classList.toggle('elim', !!elim);
    el.classList.toggle('pickable', !!pickable);
    const circ = el.querySelector('.ring circle');
    if (timer && timer.total > 0 && timer.left >= 0) {
      const k = Math.max(0, Math.min(1, timer.left / timer.total));
      circ.style.strokeDashoffset = String(289 * (1 - k));
      circ.style.stroke = k < 0.3 ? '#E62325' : '#F7C616';
    } else circ.style.strokeDashoffset = '289';
  }

  float(player, text, color = '#FFFFFF') {
    const el = this.avatars[player];
    if (!el) return;
    const d = document.createElement('div');
    d.className = 'float';
    d.textContent = text;
    d.style.color = color;
    d.style.left = `${parseFloat(el.style.left || 0)}px`;
    d.style.top = `${parseFloat(el.style.top || 0)}px`;
    this.floats_el.appendChild(d);
    setTimeout(() => d.remove(), 1050);
  }

  // ------------------------------------------------------------- banner / toast
  set_banner(text, color = null) {
    if (!text) { this.banner_el.classList.add('hidden'); return; }
    this.banner_el.classList.remove('hidden');
    this.banner_el.textContent = text;
    this.banner_el.style.color = color || '#2B1C00';
  }

  set_timer(text) {
    if (!text) { this.timer_el.classList.add('hidden'); return; }
    this.timer_el.classList.remove('hidden');
    this.timer_el.textContent = text;
  }

  toast(text, ms = 1600) {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    $('hud').appendChild(d);
    setTimeout(() => d.remove(), ms);
  }

  set_deck_hint(show) {
    if (!show) { this.deck_hint.classList.add('hidden'); return; }
    const p = this.table.to_screen(this.table.deck_top_position());
    this.deck_hint.style.left = `${p.x}px`;
    this.deck_hint.style.top = `${p.y + 76}px`;
    this.deck_hint.classList.remove('hidden');
  }

  // ------------------------------------------------------------- mano
  /** @param {CardData[]} cards @param {Set<string>} playable */
  render_hand(cards, playable, my_turn) {
    const wrapW = this.hand_wrap.clientWidth || window.innerWidth;
    const wrapH = this.hand_wrap.clientHeight || 200;
    const n = cards.length;
    // La carta nunca debe salirse de la banda de la mano.
    const cw_h = Math.floor((wrapH - 46) * (300 / 440));
    const cw = Math.max(46, Math.min(104, cw_h, Math.round(wrapW / Math.max(7, n) * 1.15)));
    const ch = cw * (440 / 300);
    // Las cartas de los extremos van giradas: el margen tiene que cubrir el giro.
    const margin = Math.round(20 + ch * 0.22);
    const step = n > 1 ? Math.min(cw * 0.76, (wrapW - cw - margin * 2) / (n - 1)) : 0;
    const total = n > 0 ? cw + step * (n - 1) : 0;
    const strip = Math.max(total + margin * 2, wrapW);
    this.hand_el.style.width = `${strip}px`;
    const left0 = Math.max(margin, (strip - total) / 2);

    const frag = document.createDocumentFragment();
    this.card_pos.clear();
    cards.forEach((card, i) => {
      const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
      const rot = t * Math.min(16, 2.4 * n);
      const lift = Math.min(28, ch * 0.17);
      const ty = -(Math.cos(t) - Math.cos(1)) * lift;   // el centro sube, los bordes quedan a 0
      const el = document.createElement('div');
      el.className = 'pcard';
      const isPlayable = playable.has(card.id);
      if (isPlayable) el.classList.add('playable');
      if (!isPlayable && my_turn) el.classList.add('dim');
      if (this.selected === card.id) el.classList.add('sel');
      el.style.setProperty('--cw', `${cw}px`);
      el.style.setProperty('--ty', `${ty}px`);
      el.style.setProperty('--rot', `${rot}deg`);
      el.style.left = `${left0 + i * step}px`;
      el.style.setProperty('--z', String(10 + i));
      // El desplazamiento del arrastre entra aqui, en el mismo transform en
      // linea: una regla de la hoja de estilos no puede ganarle, asi que la
      // carta cogida no se movia ni un pixel. Con --dx/--dy a cero esto es
      // exactamente lo de antes.
      el.style.transform = 'translate(var(--dx,0px),calc(var(--ty) + var(--lift) + var(--dy,0px)))'
        + ' rotate(var(--rot)) scale(var(--sc))';
      el.dataset.id = card.id;
      el.innerHTML = `<div class="glow"></div><img src="${card.get_texture_path()}" alt="${card.label}" draggable="false">`;
      this._bind_card(el, card);
      frag.appendChild(el);
      this.card_pos.set(card.id, { x: left0 + i * step + cw / 2, y: window.innerHeight - 24 - ch / 2 + ty, h: ch });
    });
    this.hand_el.innerHTML = '';
    this.hand_el.appendChild(frag);
    if (this.pending_deal_in && n > 0) {
      this.pending_deal_in = false;
      [...this.hand_el.children].forEach((el, i) => {
        el.style.setProperty('--i', String(i));
        el.classList.add('deal-in');
      });
    }
    this.last_slot = { x: left0 + total + cw / 2, y: window.innerHeight - 24 - ch / 2, cw, ch, h: ch };
  }

  /**
   * Las tres formas de jugar una carta, que conviven:
   *
   *   clic            con raton, como siempre.
   *   toque y toque   en tactil: el primero selecciona, el segundo juega.
   *   arrastrar       se coge la carta, sigue al dedo o al raton y se suelta
   *                   sobre la mesa. Funciona igual con los dos.
   *
   * El tiron rapido hacia arriba sigue valiendo: es el mismo gesto de arrastrar,
   * solo que corto, y mucha gente ya lo tenia cogido.
   *
   * El eje manda: si el gesto sale horizontal no es una jugada, porque la mano
   * se recorre de lado cuando hay muchas cartas.
   */
  _bind_card(el, card) {
    let sx = 0, sy = 0, moved = false, pid = null, dragging = false;

    let rot0 = '';
    const soltar = () => {
      dragging = false;
      el.classList.remove('drag');
      el.style.removeProperty('--dx');
      el.style.removeProperty('--dy');
      el.style.setProperty('--rot', rot0);   // vuelve al angulo que tenia en el abanico
      this.cb.on_drag?.(null);
    };

    /** La mesa es todo lo que queda por encima de la banda de la mano. */
    const sobre_la_mesa = (y) => y < this.hand_wrap.getBoundingClientRect().top + 8;

    el.addEventListener('pointerdown', (e) => {
      pid = e.pointerId; sx = e.clientX; sy = e.clientY;
      moved = false; dragging = false;
      this.touch_mode = e.pointerType !== 'mouse';
      // Si el puntero ya no existe (gestos raros, eventos sinteticos), capturarlo
      // lanza. No es motivo para que se caiga el gesto entero.
      try { el.setPointerCapture?.(e.pointerId); } catch (err) { /* da igual */ }
    });

    el.addEventListener('pointermove', (e) => {
      if (pid !== e.pointerId) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!dragging && !moved) {
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 10) { moved = true; return; }
        if (dy < -DRAG_START && Math.abs(dy) > Math.abs(dx)) {
          dragging = true;
          this.selected = null;
          this.refresh_selection();
          rot0 = el.style.getPropertyValue('--rot');
          el.classList.add('drag');
        }
      }
      if (!dragging) return;
      el.style.setProperty('--dx', `${dx}px`);
      el.style.setProperty('--dy', `${dy}px`);
      // Se endereza y se inclina hacia donde va: parece que pesa.
      el.style.setProperty('--rot', `${Math.max(-14, Math.min(14, dx * 0.07))}deg`);
      this.cb.on_drag?.({ x: e.clientX, y: e.clientY, over: sobre_la_mesa(e.clientY) });
      e.preventDefault();
    });

    el.addEventListener('pointerup', (e) => {
      if (pid !== e.pointerId) return;
      pid = null;
      if (dragging) {
        // Se juega si la carta se suelta sobre la mesa, o si el gesto hacia
        // arriba fue largo aunque no llegara: en una pantalla alta la mesa
        // queda lejos, y pedir que llegue convertiria un gesto de siempre en
        // un viaje. Volver a bajar la carta la devuelve a su sitio.
        const dy = e.clientY - sy;
        soltar();
        if (dy < -SWIPE_UP || sobre_la_mesa(e.clientY)) this.cb.on_play(card.id);
        return;
      }
      if (moved) return;
      if (!this.touch_mode) { this.cb.on_play(card.id); return; }
      if (this.selected === card.id) { this.selected = null; this.cb.on_play(card.id); }
      else { this.selected = card.id; this.refresh_selection(); }
      e.stopPropagation();
    });

    el.addEventListener('pointercancel', (e) => {
      if (pid !== e.pointerId) return;
      pid = null;
      if (dragging) soltar();
    });
  }

  /** Marca el siguiente repintado de la mano para que las cartas entren escalonadas. */
  deal_in() { this.pending_deal_in = true; }

  /** Sacude la carta cuando la jugada no es valida. */
  reject(card_id) {
    const el = [...this.hand_el.children].find((e) => e.dataset.id === card_id);
    if (!el) return;
    el.classList.remove('nope');
    void el.offsetWidth;                      // reinicia la animacion
    el.classList.add('nope');
    setTimeout(() => el.classList.remove('nope'), 420);
  }

  refresh_selection() {
    for (const el of this.hand_el.children) {
      el.classList.toggle('sel', el.dataset.id === this.selected);
    }
  }

  card_screen(card_id) {
    return this.card_pos.get(card_id)
      || { x: window.innerWidth / 2, y: window.innerHeight - 110, h: 140 };
  }

  draw_target() {
    return this.last_slot || { x: window.innerWidth / 2, y: window.innerHeight - 110, h: 140 };
  }

  // ------------------------------------------------------------- botones / modales
  set_uno(mode) {
    this.uno_btn.classList.toggle('hot', mode === 'hot');
    this.uno_btn.classList.toggle('catch', mode === 'catch');
    this.uno_btn.querySelector('span').textContent = mode === 'catch' ? '¡PILLADO!' : '';
  }

  set_pass(v) { this.pass_btn.classList.toggle('hidden', !v); }

  show_color_wheel(show, title = 'ELIGE UN COLOR') {
    $('pick-title').textContent = title;
    $('color-pick').classList.toggle('hidden', !show);
  }

  show_dialog(show, text = null) {
    if (text) $('dialog-text').textContent = text;
    $('dialog').classList.toggle('hidden', !show);
  }
}
