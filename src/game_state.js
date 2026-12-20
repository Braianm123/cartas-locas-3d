// GameState: datos puros de una partida. Sin nodos, sin UI, sin red.
import { CardData, CardColor } from './card_data.js';
import { Rng } from './rng.js';

export const Phase = Object.freeze({
  LOBBY: 'LOBBY',
  RULE_SELECTION: 'RULE_SELECTION',
  DEALING: 'DEALING',
  PLAYING: 'PLAYING',
  CHOOSING_COLOR: 'CHOOSING_COLOR',
  CHOOSING_SWAP_TARGET: 'CHOOSING_SWAP_TARGET',
  CHALLENGING: 'CHALLENGING',
  ROULETTE_DRAWING: 'ROULETTE_DRAWING',
  ROUND_OVER: 'ROUND_OVER',
  GAME_OVER: 'GAME_OVER',
});

export class GameState {
  constructor(player_count = 2, seed = 0) {
    this.player_count = player_count;
    this.rng = new Rng(seed);
    this.seed = seed;

    this.deck = /** @type {CardData[]} */ ([]);
    this.discard = /** @type {CardData[]} */ ([]);
    this.hands = Array.from({ length: player_count }, () => /** @type {CardData[]} */ ([]));

    this.current = 0;
    this.direction = 1;            // 1 = horario, -1 = antihorario
    this.active_color = CardColor.WILD;
    this.pending_draw = 0;         // acumulacion pendiente
    this.pending_draw_value = 0;   // draw_value de la ultima carta de robo
    this.eliminated = Array.from({ length: player_count }, () => false);
    this.scores = Array.from({ length: player_count }, () => 0);
    this.phase = Phase.LOBBY;

    // Turno en curso
    this.drawn_card_id = null;     // unica carta jugable tras robar
    this.has_drawn = false;        // ya robo en este turno -> puede pasar
    this.skip_pending = 0;         // saltos acumulados por la carta jugada

    // Estado de UNO
    this.uno_declared = Array.from({ length: player_count }, () => false);
    this.uno_window = null;        // { player, time_left, caught }

    // Desafio +4
    this.challenge_data = null;    // { launcher, target, prev_color, had_prev_color }

    // Ruleta
    this.pending_roulette = false;

    // Continuacion de la resolucion de una carta (secc. 6.10)
    this.resume = null;            // { player, card, stage }

    // Contadores de ronda
    this.eliminated_this_round = 0;
    this.round_number = 0;
    this.last_round_points = 0;
    this.winner = -1;
    this.turn_count = 0;
    this.total_cards = 0;          // invariante: deck+discard+manos
  }

  hand(p) { return this.hands[p]; }
  get top() { return this.discard.length ? this.discard[this.discard.length - 1] : null; }
  get active_players() { const r = []; for (let i = 0; i < this.player_count; i++) if (!this.eliminated[i]) r.push(i); return r; }
  get active_count() { return this.active_players.length; }

  find_card(p, card_id) { return this.hands[p].find((c) => c.id === card_id) || null; }

  /** Siguiente jugador activo a n pasos en el sentido actual. */
  next_player(from = this.current, steps = 1) {
    if (this.active_count === 0) return from;
    let p = from;
    for (let s = 0; s < steps; s++) {
      do { p = (p + this.direction + this.player_count) % this.player_count; }
      while (this.eliminated[p]);
    }
    return p;
  }

  /** Invariante de la seccion 6.1. */
  count_all_cards() {
    let n = this.deck.length + this.discard.length;
    for (const h of this.hands) n += h.length;
    return n;
  }

  to_public_dict(viewer = -1) {
    return {
      player_count: this.player_count,
      current: this.current,
      direction: this.direction,
      active_color: this.active_color,
      pending_draw: this.pending_draw,
      pending_draw_value: this.pending_draw_value,
      eliminated: this.eliminated.slice(),
      scores: this.scores.slice(),
      phase: this.phase,
      deck_count: this.deck.length,
      discard_top: this.top ? this.top.to_dict() : null,
      discard_count: this.discard.length,
      hand_counts: this.hands.map((h) => h.length),
      // Solo la mano del espectador. Nunca las ajenas (seccion 10.3).
      your_hand: viewer >= 0 ? this.hands[viewer].map((c) => c.to_dict()) : [],
      uno_declared: this.uno_declared.slice(),
      drawn_card_id: this.drawn_card_id,
      has_drawn: this.has_drawn,
      round_number: this.round_number,
      winner: this.winner,
    };
  }
}
