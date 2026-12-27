// RulesEngine: valida intenciones, modifica el GameState y devuelve eventos.
// Logica pura: ni nodos, ni UI, ni red. Seccion 6 del documento.
import { CardColor, CardType, COLOR_PRIORITY, COLOR_LABELS } from './card_data.js';
import { GameState, Phase } from './game_state.js';
import { RuleSettings, DeckType } from './rule_settings.js';
import { build_deck, deck_size } from './deck_builder.js';

export const UNO_WINDOW_SECONDS = 2.0;

const CHALLENGE_TYPES_CLASSIC = [
  CardType.DRAW_TWO,
  CardType.SKIP,
  CardType.REVERSE,
  CardType.DISCARD_ALL,
  CardType.WILD,
  CardType.WILD_DRAW_FOUR,
];

const CHALLENGE_TYPES_NO_MERCY = [
  ...CHALLENGE_TYPES_CLASSIC,
  CardType.SKIP_EVERYONE,
  CardType.WILD_DRAW_SIX,
  CardType.WILD_DRAW_TEN,
  CardType.WILD_REVERSE_DRAW_FOUR,
  CardType.WILD_COLOR_ROULETTE,
];

const TYPE_CHALLENGE_PHRASES = Object.freeze({
  [CardType.DRAW_TWO]: { subject: 'un +2', one: 'un +2', any: 'algún +2', neg: 'ningún +2' },
  [CardType.SKIP]: { subject: 'Salto', one: 'una carta de Salto', any: 'alguna carta de Salto', neg: 'ninguna carta de Salto' },
  [CardType.REVERSE]: { subject: 'Reversa', one: 'una Reversa', any: 'alguna Reversa', neg: 'ninguna Reversa' },
  [CardType.DISCARD_ALL]: { subject: 'Descarta Todo', one: 'un Descarta Todo', any: 'algún Descarta Todo', neg: 'ningún Descarta Todo' },
  [CardType.SKIP_EVERYONE]: { subject: 'Salta a Todos', one: 'un Salta a Todos', any: 'algún Salta a Todos', neg: 'ningún Salta a Todos' },
  [CardType.WILD]: { subject: 'Comodín', one: 'un Comodín', any: 'algún Comodín', neg: 'ningún Comodín' },
  [CardType.WILD_DRAW_FOUR]: { subject: 'Comodín +4', one: 'otro Comodín +4', any: 'otro Comodín +4', neg: 'otro Comodín +4' },
  [CardType.WILD_DRAW_SIX]: { subject: 'Comodín +6', one: 'un Comodín +6', any: 'algún Comodín +6', neg: 'ningún Comodín +6' },
  [CardType.WILD_DRAW_TEN]: { subject: 'Comodín +10', one: 'un Comodín +10', any: 'algún Comodín +10', neg: 'ningún Comodín +10' },
  [CardType.WILD_REVERSE_DRAW_FOUR]: { subject: 'Reversa +4', one: 'una Reversa +4', any: 'alguna Reversa +4', neg: 'ninguna Reversa +4' },
  [CardType.WILD_COLOR_ROULETTE]: { subject: 'Ruleta de Color', one: 'una Ruleta de Color', any: 'alguna Ruleta de Color', neg: 'ninguna Ruleta de Color' },
});

export class RulesEngine {
  constructor(rules = RuleSettings.classic()) { this.rules = rules; }

  // ---------------------------------------------------------------- preparacion
  /** @returns {Object[]} eventos */
  start_round(state, rules = null) {
    if (rules) this.rules = rules;
    const r = this.rules;
    const ev = [];

    state.deck = build_deck(r.deck_type);
    state.rng.shuffle(state.deck);
    state.discard = [];
    state.hands = state.hands.map(() => []);
    state.eliminated = state.eliminated.map(() => false);
    state.uno_declared = state.uno_declared.map(() => false);
    state.uno_window = null;
    state.challenge_data = null;
    state.pending_roulette = false;
    state.resume = null;
    state.pending_draw = 0;
    state.pending_draw_value = 0;
    state.skip_pending = 0;
    state.drawn_card_id = null;
    state.has_drawn = false;
    state.direction = 1;
    state.eliminated_this_round = 0;
    state.winner = -1;
    state.turn_count = 0;
    state.total_cards = deck_size(r.deck_type);
    state.round_number += 1;
    state.phase = Phase.DEALING;

    for (let n = 0; n < 7; n++) {
      for (let p = 0; p < state.player_count; p++) state.hands[p].push(state.deck.pop());
    }

    // La primera carta del descarte debe ser un numero.
    let first = state.deck.pop();
    let guard = 0;
    while (!first.is_number && guard++ < 500) {
      state.deck.push(first);
      state.rng.shuffle(state.deck);
      first = state.deck.pop();
    }
    state.discard.push(first);
    state.active_color = first.color;

    state.current = state.rng.randi(state.player_count);
    state.phase = Phase.PLAYING;

    ev.push({ type: 'round_started', round: state.round_number, hands: state.hands.map((h) => h.length),
      first_card: first.to_dict(), active_color: state.active_color, current: state.current, seed: state.seed });
    ev.push({ type: 'color_changed', color: state.active_color });
    ev.push({ type: 'turn_changed', player: state.current, fresh: true });
    return ev;
  }

  // ---------------------------------------------------------------- validacion
  can_play(state, player, card_id) {
    const in_challenge = state.phase === Phase.CHALLENGING
      && state.challenge_data && state.challenge_data.target === player
      && this.rules.stacking_enabled && state.pending_draw > 0;
    if (state.phase !== Phase.PLAYING && !in_challenge) return false;
    if (player < 0 || player >= state.player_count || state.eliminated[player]) return false;
    const card = state.find_card(player, card_id);
    if (!card) return false;
    if (state.drawn_card_id !== null && card.id !== state.drawn_card_id) return false;

    if (state.pending_draw > 0) {
      if (!this.rules.stacking_enabled) return false;
      if (!card.is_draw) return false;
      return this.rules.eff('mixed_stacking')
        ? card.draw_value >= state.pending_draw_value
        : card.draw_value === state.pending_draw_value;
    }
    return this._matches(state, card);
  }

  /** Obligatorio acumular sobre +2 cuando se tiene +2 o +4 (o superior en mixta). */
  must_stack(state, player) {
    return this.rules.stacking_enabled
      && state.phase === Phase.PLAYING
      && player === state.current
      && state.pending_draw > 0
      && state.pending_draw_value === 2
      && this.playable_ids(state, player).length > 0;
  }

  _matches(state, card) {
    const top = state.top;
    if (card.is_wild) return true;
    if (card.color === state.active_color) return true;
    if (!top) return true;
    if (card.is_number && top.is_number && card.value === top.value) return true;
    if (!card.is_number && card.type === top.type) return true;
    return false;
  }

  playable_ids(state, player) {
    return state.hands[player].filter((c) => this.can_play(state, player, c.id)).map((c) => c.id);
  }

  has_any_play(state, player) {
    const saved = state.drawn_card_id;
    state.drawn_card_id = null;
    const found = state.hands[player].some((c) => this.can_play(state, player, c.id));
    state.drawn_card_id = saved;
    return found;
  }

  /** Genera la pregunta dinamica del desafio sobre la mano restante del lanzador. */
  build_challenge_query(state, remaining, prev_color) {
    const had_prev_color = remaining.some((c) => !c.is_wild && c.color === prev_color);
    const roll = state.rng.next();
    if (roll < 0.35 && prev_color >= CardColor.RED && prev_color <= CardColor.YELLOW) {
      const colName = COLOR_LABELS[prev_color].toLowerCase();
      return {
        kind: 'color', color: prev_color, card_type: null, value: null,
        subject: `color ${colName}`,
        one: `una carta de color ${colName}`,
        any: `alguna carta de color ${colName}`,
        neg: `ninguna carta de color ${colName}`,
        had_prev_color,
        match: had_prev_color,
      };
    }
    if (roll < 0.60) {
      const col = COLOR_PRIORITY[state.rng.randi(COLOR_PRIORITY.length)];
      const colName = COLOR_LABELS[col].toLowerCase();
      const match = remaining.some((c) => !c.is_wild && c.color === col);
      return {
        kind: 'color', color: col, card_type: null, value: null,
        subject: `color ${colName}`,
        one: `una carta de color ${colName}`,
        any: `alguna carta de color ${colName}`,
        neg: `ninguna carta de color ${colName}`,
        had_prev_color,
        match,
      };
    }
    if (roll < 0.80) {
      const pool = this.rules.deck_type === DeckType.NO_MERCY
        ? CHALLENGE_TYPES_NO_MERCY : CHALLENGE_TYPES_CLASSIC;
      const t = pool[state.rng.randi(pool.length)];
      const ph = TYPE_CHALLENGE_PHRASES[t];
      const match = remaining.some((c) => c.type === t);
      return {
        kind: 'type', color: null, card_type: t, value: null,
        subject: ph.subject,
        one: ph.one,
        any: ph.any,
        neg: ph.neg,
        had_prev_color,
        match,
      };
    }
    const val = state.rng.randi(10);
    const match = remaining.some((c) => c.is_number && c.value === val);
    return {
      kind: 'number', color: null, card_type: null, value: val,
      subject: `el número ${val}`,
      one: `un número ${val}`,
      any: `algún número ${val}`,
      neg: `ningún número ${val}`,
      had_prev_color,
      match,
    };
  }

  // ---------------------------------------------------------------- jugar carta
  play_card(state, player, card_id) {
    if (!this.can_play(state, player, card_id)) return [];
    if (player !== state.current) return [];
    if (state.phase === Phase.CHALLENGING) {
      state.challenge_data = null;
      state.phase = Phase.PLAYING;
    }
    return this._resolveCard(state, player, card_id, []);
  }

  /** Jump-In: fuera de turno, misma carta exacta que la superior (seccion 6.8). */
  /** Predicado puro: util tambien para el cliente en linea antes de enviar. */
  can_jump_in(state, player, card_id) {
    if (!this.rules.jump_in) return false;
    if (state.phase !== Phase.PLAYING) return false;
    if (state.pending_draw > 0) return false;
    if (player === state.current) return false;
    if (player < 0 || player >= state.player_count || state.eliminated[player]) return false;
    const card = state.find_card(player, card_id);
    const top = state.top;
    if (!card || !top || card.is_wild) return false;
    if (card.color !== top.color || card.type !== top.type) return false;
    if (card.is_number && card.value !== top.value) return false;
    return true;
  }

  jump_in(state, player, card_id) {
    if (!this.can_jump_in(state, player, card_id)) return [];

    const ev = [{ type: 'jump_in', player }];
    state.current = player;
    state.drawn_card_id = null;
    state.has_drawn = false;
    return this._resolveCard(state, player, card_id, ev);
  }

  /** Secuencia obligatoria de la seccion 6.10. */
  _resolveCard(state, player, card_id, ev) {
    const r = this.rules;
    const hand = state.hands[player];
    const idx = hand.findIndex((c) => c.id === card_id);
    const card = hand[idx];

    // 2. Guardar datos del desafio +4 (dinamico: color, tipo de carta o numero).
    // Solo se activa con el PRIMER +4: si se usa un +4 para responder a otro +4, ya no hay desafio.
    const prev_color = state.active_color;
    const remaining = hand.filter((_, i) => i !== idx);
    const is_reply_to_w4 = state.pending_draw > 0 && state.pending_draw_value >= 4;
    const challenge_query = (card.type === CardType.WILD_DRAW_FOUR && !is_reply_to_w4)
      ? this.build_challenge_query(state, remaining, prev_color)
      : null;

    // 3. Mover al descarte y fijar color si no es comodin.
    hand.splice(idx, 1);
    state.discard.push(card);
    state.drawn_card_id = null;
    state.has_drawn = false;
    state.skip_pending = 0;
    ev.push({ type: 'card_played', player, card: card.to_dict(), hand_count: hand.length });
    if (!card.is_wild && state.active_color !== card.color) {
      state.active_color = card.color;
      ev.push({ type: 'color_changed', color: state.active_color });
    }

    // 4. DISCARD_ALL: tira el resto de su color debajo de la jugada, sin efectos.
    if (card.type === CardType.DISCARD_ALL) {
      const dumped = [];
      for (let i = hand.length - 1; i >= 0; i--) {
        if (!hand[i].is_wild && hand[i].color === card.color) dumped.push(hand.splice(i, 1)[0]);
      }
      if (dumped.length) {
        state.discard.splice(state.discard.length - 1, 0, ...dumped);
        ev.push({ type: 'discard_all', player, cards: dumped.map((c) => c.to_dict()), hand_count: hand.length });
      }
    }

    // 5. Mano vacia -> gana al instante, sin efectos ni color.
    if (hand.length === 0) {
      state.uno_window = null;
      return this._endRound(state, player, ev);
    }

    state.challenge_data = challenge_query
      ? { launcher: player, prev_color, ...challenge_query } : null;

    // 6. Pedir color si es comodin (la ruleta la elige el afectado).
    if (card.is_wild && card.type !== CardType.WILD_COLOR_ROULETTE) {
      state.resume = { player, card, stage: 'EFFECTS' };
      state.phase = Phase.CHOOSING_COLOR;
      ev.push({ type: 'request_color', player, reason: 'wild' });
      return ev;
    }
    return this._effects(state, player, card, ev);
  }

  // 7. Sentido, acumulacion, 7 o 0.
  _effects(state, player, card, ev) {
    const r = this.rules;
    const two_active = state.active_count === 2;

    if (card.type === CardType.REVERSE || card.type === CardType.WILD_REVERSE_DRAW_FOUR) {
      state.direction = -state.direction;
      ev.push({ type: 'direction_changed', direction: state.direction });
    }
    if (card.type === CardType.SKIP) state.skip_pending = 1;
    // Con 2 jugadores activos una reversa equivale a SKIP, tambien la reversa +4:
    // el turno vuelve al lanzador, que es el "nuevo siguiente" (seccion 6.4).
    if (two_active && (card.type === CardType.REVERSE || card.type === CardType.WILD_REVERSE_DRAW_FOUR)) {
      state.skip_pending = 1;
    }

    if (card.is_draw) {
      if (r.stacking_enabled) {
        state.pending_draw += card.draw_value;
        state.pending_draw_value = card.draw_value;
        ev.push({ type: 'penalty_changed', amount: state.pending_draw });
      } else {
        state.pending_draw = card.draw_value;
        state.pending_draw_value = card.draw_value;
        ev.push({ type: 'penalty_changed', amount: state.pending_draw });
      }
    }
    if (card.type === CardType.WILD_COLOR_ROULETTE) state.pending_roulette = true;

    if (card.is_number && card.value === 7 && r.seven_rule && state.active_count >= 2) {
      state.resume = { player, card, stage: 'POST' };
      state.phase = Phase.CHOOSING_SWAP_TARGET;
      ev.push({ type: 'request_hand_swap', player });
      return ev;
    }
    if (card.is_number && card.value === 0 && r.zero_rule && state.active_count >= 2) {
      this._rotateHands(state, ev);
    }
    return this._post(state, player, card, ev);
  }

  // 8-9. Ventana UNO y avance de turno.
  _post(state, player, card, ev) {
    state.resume = null;
    if (state.hands[player].length === 1 && !state.uno_declared[player]) {
      state.uno_window = { player, time_left: UNO_WINDOW_SECONDS, caught: false };
      ev.push({ type: 'uno_window_opened', player, seconds: UNO_WINDOW_SECONDS });
    }

    if (card.type === CardType.SKIP_EVERYONE) {
      state.drawn_card_id = null;
      state.has_drawn = false;
      ev.push({ type: 'skip_everyone', player });
      ev.push({ type: 'turn_changed', player: state.current, fresh: true });
      state.phase = Phase.PLAYING;
      return ev;
    }

    const steps = 1 + state.skip_pending;
    if (state.skip_pending > 0) {
      ev.push({ type: 'skipped', player: state.next_player(state.current, 1) });
    }
    state.skip_pending = 0;
    this._advanceTurn(state, ev, steps);
    return this._resolveAffected(state, ev);
  }

  // 10. Resolver en el afectado: desafio, acumulacion, robo o ruleta.
  _resolveAffected(state, ev) {
    const r = this.rules;
    const top = state.top;
    const p = state.current;

    if (state.pending_roulette) {
      state.phase = Phase.CHOOSING_COLOR;
      ev.push({ type: 'request_color', player: p, reason: 'roulette' });
      return ev;
    }

    if (state.pending_draw > 0) {
      const is_w4 = top && top.type === CardType.WILD_DRAW_FOUR;
      if (is_w4 && r.eff('challenge_wild4') && state.challenge_data) {
        state.challenge_data.target = p;
        state.phase = Phase.CHALLENGING;
        const cd = state.challenge_data;
        const can_stack = r.stacking_enabled && this.playable_ids(state, p).length > 0;
        ev.push({
          type: 'request_challenge',
          player: p,
          launcher: cd.launcher,
          amount: state.pending_draw,
          fail_penalty: state.pending_draw + r.uno_penalty_cards,
          kind: cd.kind,
          color: cd.color,
          card_type: cd.card_type,
          value: cd.value,
          subject: cd.subject,
          any: cd.any,
          can_stack,
        });
        return ev;
      }
      if (r.stacking_enabled) {
        state.phase = Phase.PLAYING;
        if (this.playable_ids(state, p).length === 0) return this._takePenalty(state, p, ev);
        return ev;
      }
      return this._takePenalty(state, p, ev);
    }

    state.phase = Phase.PLAYING;
    return ev;
  }

  /** El afectado roba el total acumulado y pierde el turno. */
  _takePenalty(state, p, ev) {
    const n = state.pending_draw;
    state.pending_draw = 0;
    state.pending_draw_value = 0;
    ev.push({ type: 'penalty_changed', amount: 0 });
    const alive = this._drawCards(state, p, n, ev);
    if (state.phase === Phase.ROUND_OVER || state.phase === Phase.GAME_OVER) return ev;
    if (alive) this._advanceTurn(state, ev, 1);
    else if (!state.eliminated[state.current]) ev.push({ type: 'turn_changed', player: state.current, fresh: true });
    state.phase = Phase.PLAYING;
    return ev;
  }

  // ---------------------------------------------------------------- robar/pasar
  draw(state, player) {
    const r = this.rules;
    if (state.phase !== Phase.PLAYING || player !== state.current || state.eliminated[player]) return [];
    const ev = [];

    if (state.pending_draw > 0) {
      if (this.must_stack(state, player)) return [];
      return this._takePenalty(state, player, ev);
    }
    if (state.has_drawn) return [];

    if (r.draw_until_match) {
      if (this.has_any_play(state, player)) return [];
      let drawnPlayable = null;
      for (let guard = 0; guard < 400; guard++) {
        const card = this._drawOne(state, player, ev);
        if (!card) break;
        if (state.eliminated[player]) return this._afterElimination(state, player, ev);
        if (this._matches(state, card)) { drawnPlayable = card; break; }
      }
      state.has_drawn = true;
      if (drawnPlayable) {
        state.drawn_card_id = drawnPlayable.id;
        ev.push({ type: 'drawn_playable', player, card: drawnPlayable.to_dict() });
        if (r.force_play_drawn) return this._resolveCard(state, player, drawnPlayable.id, ev);
        return ev;
      }
      this._advanceTurn(state, ev, 1);
      return this._resolveAffected(state, ev);
    }

    const card = this._drawOne(state, player, ev);
    if (state.eliminated[player]) return this._afterElimination(state, player, ev);
    state.has_drawn = true;
    if (card && this._matches(state, card)) {
      state.drawn_card_id = card.id;
      ev.push({ type: 'drawn_playable', player, card: card.to_dict() });
      if (r.force_play_drawn) return this._resolveCard(state, player, card.id, ev);
      return ev;
    }
    this._advanceTurn(state, ev, 1);
    return this._resolveAffected(state, ev);
  }

  pass_turn(state, player) {
    if (state.phase !== Phase.PLAYING || player !== state.current) return [];
    if (!state.has_drawn) return [];
    const ev = [];
    this._advanceTurn(state, ev, 1);
    return this._resolveAffected(state, ev);
  }

  can_pass(state, player) {
    return state.phase === Phase.PLAYING && player === state.current && state.has_drawn && state.pending_draw === 0;
  }

  // ---------------------------------------------------------------- elecciones
  choose_color(state, player, color) {
    if (state.phase !== Phase.CHOOSING_COLOR) return [];
    if (color < CardColor.RED || color > CardColor.YELLOW) return [];
    const ev = [];

    if (state.pending_roulette) {
      if (player !== state.current) return [];
      state.pending_roulette = false;
      state.active_color = color;
      ev.push({ type: 'color_changed', color });
      return this._runRoulette(state, player, ev);
    }

    const res = state.resume;
    if (!res || res.stage !== 'EFFECTS' || player !== res.player) return [];
    state.active_color = color;
    ev.push({ type: 'color_changed', color });
    state.phase = Phase.PLAYING;
    state.resume = null;
    return this._effects(state, res.player, res.card, ev);
  }

  choose_swap_target(state, player, target) {
    if (state.phase !== Phase.CHOOSING_SWAP_TARGET) return [];
    const res = state.resume;
    if (!res || player !== res.player) return [];
    if (target === player || target < 0 || target >= state.player_count || state.eliminated[target]) return [];
    const ev = [];
    const a = state.hands[player], b = state.hands[target];
    state.hands[player] = b; state.hands[target] = a;
    state.uno_declared[player] = false;
    state.uno_declared[target] = false;
    ev.push({ type: 'hands_swapped', a: player, b: target,
      counts: state.hands.map((h) => h.length) });
    state.phase = Phase.PLAYING;
    state.resume = null;
    return this._post(state, res.player, res.card, ev);
  }

  resolve_challenge(state, player, do_challenge) {
    if (state.phase !== Phase.CHALLENGING) return [];
    const cd = state.challenge_data;
    if (!cd || player !== cd.target || player !== state.current) return [];
    const ev = [];
    const amount = state.pending_draw || 4;
    const fail_penalty = amount + this.rules.uno_penalty_cards;
    const is_match = typeof cd.match === 'boolean' ? cd.match : !!cd.had_prev_color;
    state.pending_draw = 0;
    state.pending_draw_value = 0;
    state.phase = Phase.PLAYING;
    ev.push({ type: 'penalty_changed', amount: 0 });

    const info = {
      challenger: player,
      launcher: cd.launcher,
      amount,
      fail_penalty,
      kind: cd.kind,
      color: cd.color,
      subject: cd.subject,
      one: cd.one,
      neg: cd.neg,
    };

    if (!do_challenge) {
      ev.push({ type: 'challenge_resolved', ...info, challenged: false, success: false });
      const alive = this._drawCards(state, player, amount, ev);
      if (this._roundEnded(state)) return ev;
      if (alive) this._advanceTurn(state, ev, 1);
      state.challenge_data = null;
      return ev;
    }

    if (is_match) {
      // Desafio acertado: el lanzador roba las cartas acumuladas y el retador juega normalmente.
      ev.push({ type: 'challenge_resolved', ...info, challenged: true, success: true });
      this._drawCards(state, cd.launcher, amount, ev);
      if (this._roundEnded(state)) return ev;
      state.challenge_data = null;
      if (state.eliminated[state.current]) this._advanceTurn(state, ev, 0);
      ev.push({ type: 'turn_changed', player: state.current, fresh: true });
      return ev;
    }
    // Desafio fallido: el retador roba las cartas acumuladas + penalizacion configurada y pierde el turno.
    ev.push({ type: 'challenge_resolved', ...info, challenged: true, success: false });
    const alive = this._drawCards(state, player, fail_penalty, ev);
    if (this._roundEnded(state)) return ev;
    if (alive) this._advanceTurn(state, ev, 1);
    state.challenge_data = null;
    return ev;
  }

  // ---------------------------------------------------------------- ruleta 6.5
  _runRoulette(state, player, ev) {
    state.phase = Phase.ROULETTE_DRAWING;
    const target_color = state.active_color;
    const got = [];
    for (let guard = 0; guard < 400; guard++) {
      const card = this._drawOne(state, player, ev);
      if (!card) { ev.push({ type: 'roulette_exhausted', player }); break; }
      got.push(card);
      if (state.eliminated[player]) {
        ev.push({ type: 'roulette_stopped', player, reason: 'mercy', count: got.length });
        return this._afterElimination(state, player, ev);
      }
      if (!card.is_wild && card.color === target_color) break;
    }
    ev.push({ type: 'roulette_done', player, count: got.length, color: target_color });
    state.phase = Phase.PLAYING;
    this._advanceTurn(state, ev, 1);
    return this._resolveAffected(state, ev);
  }

  // ---------------------------------------------------------------- UNO 6.9
  call_uno(state, player) {
    if (state.eliminated[player]) return [];
    const ev = [];
    const w = state.uno_window;
    if (w && w.player === player && !w.caught) {
      state.uno_window = null;
      state.uno_declared[player] = true;
      ev.push({ type: 'uno_called', player, safe: true });
      return ev;
    }
    // Anuncio preventivo: en el propio turno, con 2 cartas y al menos una jugable.
    if (state.phase === Phase.PLAYING && player === state.current
      && state.hands[player].length === 2 && this.playable_ids(state, player).length > 0) {
      state.uno_declared[player] = true;
      ev.push({ type: 'uno_called', player, safe: true, preemptive: true });
      return ev;
    }
    return [];
  }

  catch_uno(state, player, target) {
    const w = state.uno_window;
    if (!w || w.caught || w.player !== target || player === target) return [];
    if (state.eliminated[player]) return [];
    w.caught = true;
    state.uno_window = null;
    const ev = [{ type: 'uno_caught', catcher: player, target, cards: this.rules.uno_penalty_cards }];
    if (this.rules.uno_penalty_cards > 0) this._drawCards(state, target, this.rules.uno_penalty_cards, ev);
    this._roundEnded(state);
    return ev;
  }

  /** Cierra la ventana por tiempo: nadie pillo, el jugador no anuncio -> penalizacion. */
  expire_uno_window(state) {
    const w = state.uno_window;
    if (!w) return [];
    state.uno_window = null;
    const ev = [{ type: 'uno_missed', player: w.player, cards: this.rules.uno_penalty_cards }];
    if (this.rules.uno_penalty_cards > 0) this._drawCards(state, w.player, this.rules.uno_penalty_cards, ev);
    this._roundEnded(state);
    return ev;
  }

  // ---------------------------------------------------------------- tiempos 6.11
  on_turn_timeout(state) {
    if (state.phase !== Phase.PLAYING) return [];
    const p = state.current;
    const ev = [{ type: 'turn_timeout', player: p }];
    if (state.pending_draw > 0) return this._takePenalty(state, p, ev);
    if (state.has_drawn) {
      this._advanceTurn(state, ev, 1);
      return this._resolveAffected(state, ev);
    }
    const card = this._drawOne(state, p, ev);
    if (state.eliminated[p]) return this._afterElimination(state, p, ev);
    state.has_drawn = true;
    void card;
    this._advanceTurn(state, ev, 1);
    return this._resolveAffected(state, ev);
  }

  on_choice_timeout(state) {
    const ev = [];
    if (state.phase === Phase.CHOOSING_COLOR) {
      const chooser = state.pending_roulette ? state.current : (state.resume ? state.resume.player : state.current);
      return ev.concat(this.choose_color(state, chooser, this.most_common_color(state, chooser)));
    }
    if (state.phase === Phase.CHOOSING_SWAP_TARGET) {
      const p = state.resume ? state.resume.player : state.current;
      return ev.concat(this.choose_swap_target(state, p, this.fewest_cards_rival(state, p)));
    }
    if (state.phase === Phase.CHALLENGING) {
      const cd = state.challenge_data;
      return ev.concat(this.resolve_challenge(state, cd ? cd.target : state.current, false));
    }
    return ev;
  }

  most_common_color(state, player) {
    const counts = [0, 0, 0, 0];
    for (const c of state.hands[player]) if (!c.is_wild) counts[c.color]++;
    let best = COLOR_PRIORITY[0], bestN = -1;
    for (const col of COLOR_PRIORITY) if (counts[col] > bestN) { bestN = counts[col]; best = col; }
    return best;
  }

  fewest_cards_rival(state, player) {
    let best = -1, bestN = Infinity;
    for (const p of state.active_players) {
      if (p === player) continue;
      if (state.hands[p].length < bestN) { bestN = state.hands[p].length; best = p; }
    }
    return best;
  }

  // ---------------------------------------------------------------- internos
  /** Regla del 0: las manos de los activos rotan en el sentido del turno. */
  _rotateHands(state, ev) {
    const order = [];
    let p = state.current;
    for (let i = 0; i < state.player_count; i++) {
      if (!state.eliminated[p]) order.push(p);
      p = (p + state.direction + state.player_count) % state.player_count;
    }
    if (order.length < 2) return;
    const hands = order.map((q) => state.hands[q]);
    for (let i = 0; i < order.length; i++) {
      const dest = order[(i + 1) % order.length];
      state.hands[dest] = hands[i];
      state.uno_declared[dest] = false;
    }
    ev.push({ type: 'hands_rotated', order: order.slice(), direction: state.direction,
      counts: state.hands.map((h) => h.length) });
  }

  _advanceTurn(state, ev, steps) {
    state.drawn_card_id = null;
    state.has_drawn = false;
    if (state.active_count === 0) return;
    if (steps > 0) state.current = state.next_player(state.current, steps);
    while (state.eliminated[state.current]) state.current = state.next_player(state.current, 1);
    state.turn_count++;
    ev.push({ type: 'turn_changed', player: state.current, fresh: true });
  }

  _reshuffle(state, ev) {
    if (state.discard.length <= 1) return false;
    const top = state.discard.pop();
    state.deck = state.discard;
    state.discard = [top];
    state.rng.shuffle(state.deck);
    ev.push({ type: 'deck_reshuffled', count: state.deck.length });
    return true;
  }

  _drawOne(state, p, ev) {
    if (state.deck.length === 0 && !this._reshuffle(state, ev)) {
      ev.push({ type: 'deck_empty' });
      return null;
    }
    const card = state.deck.pop();
    state.hands[p].push(card);
    state.uno_declared[p] = false;
    ev.push({ type: 'card_drawn', player: p, card: card.to_dict(), hand_count: state.hands[p].length,
      deck_count: state.deck.length });
    this._checkMercy(state, p, ev);
    return card;
  }

  /** @returns {boolean} true si el jugador sigue vivo (se puede avanzar normal). */
  _drawCards(state, p, n, ev) {
    for (let i = 0; i < n; i++) {
      this._drawOne(state, p, ev);
      if (state.eliminated[p]) return false;          // se anula lo que faltaba robar
      if (state.phase === Phase.ROUND_OVER || state.phase === Phase.GAME_OVER) return false;
    }
    return true;
  }

  _checkMercy(state, p, ev) {
    const r = this.rules;
    if (!r.mercy_enabled) return;
    if (state.hands[p].length < r.mercy_limit) return;
    this._eliminate(state, p, ev);
  }

  _eliminate(state, p, ev) {
    state.eliminated[p] = true;
    state.eliminated_this_round++;
    const returned = state.hands[p];
    state.hands[p] = [];
    state.deck.push(...returned);
    state.rng.shuffle(state.deck);
    state.uno_declared[p] = false;
    if (state.uno_window && state.uno_window.player === p) state.uno_window = null;
    ev.push({ type: 'player_eliminated', player: p, returned: returned.length });
    const alive = state.active_players;
    if (alive.length === 1) this._endRound(state, alive[0], ev);
  }

  _afterElimination(state, p, ev) {
    if (state.phase === Phase.ROUND_OVER || state.phase === Phase.GAME_OVER) return ev;
    state.phase = Phase.PLAYING;
    if (state.eliminated[state.current]) this._advanceTurn(state, ev, 1);
    else ev.push({ type: 'turn_changed', player: state.current, fresh: true });
    return this._resolveAffected(state, ev);
  }

  _roundEnded(state) {
    return state.phase === Phase.ROUND_OVER || state.phase === Phase.GAME_OVER;
  }

  _endRound(state, winner, ev) {
    let pts = 0;
    for (let p = 0; p < state.player_count; p++) {
      if (p === winner) continue;
      for (const c of state.hands[p]) pts += c.points;
    }
    pts += 100 * state.eliminated_this_round;
    state.scores[winner] += pts;
    state.last_round_points = pts;
    state.winner = winner;
    state.uno_window = null;
    state.resume = null;
    state.pending_draw = 0;
    const wp = this.rules.win_points;
    const done = wp === 0 || state.scores[winner] >= wp;
    state.phase = done ? Phase.GAME_OVER : Phase.ROUND_OVER;
    ev.push({ type: 'round_over', winner, points: pts, scores: state.scores.slice(),
      hands: state.hands.map((h) => h.length) });
    if (done) ev.push({ type: 'game_over', winner, scores: state.scores.slice() });
    return ev;
  }
}
