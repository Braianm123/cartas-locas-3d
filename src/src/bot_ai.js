// BotAI: decide usando solo su mano y la informacion publica. Misma API que un humano.
import { CardType, COLOR_PRIORITY } from './card_data.js';
import { Phase } from './game_state.js';

export class BotAI {
  constructor(rng) { this.rng = rng; }

  think_delay() { return this.rng.randf(0.8, 1.4); }
  uno_delay() { return this.rng.randf(0.4, 1.2); }
  catch_delay() { return this.rng.randf(1.2, 1.8); }
  forgets_uno() { return this.rng.next() < 0.15; }
  wants_challenge() { return this.rng.next() < 0.35; }

  /** En un desafio +4: si tiene carta para acumular, decide entre acumular, desafiar o aceptar. */
  decide_challenge(engine, state, me) {
    const ids = engine.playable_ids(state, me);
    if (ids.length > 0) {
      const roll = this.rng.next();
      if (roll < 0.70) {
        const cards = ids.map((id) => state.find_card(me, id))
          .sort((a, b) => a.draw_value - b.draw_value);
        return { action: 'stack', card_id: cards[0].id };
      }
      if (roll < 0.85) return { action: 'challenge' };
      return { action: 'accept' };
    }
    return { action: this.wants_challenge() ? 'challenge' : 'accept' };
  }

  /** @returns {{action:string, card_id?:string}} */
  decide_turn(engine, state, me) {
    const ids = engine.playable_ids(state, me);
    if (ids.length === 0) {
      if (engine.can_pass(state, me)) return { action: 'pass' };
      return { action: 'draw' };
    }
    const cards = ids.map((id) => state.find_card(me, id));

    // Con acumulacion pendiente: la carta valida de menor draw_value.
    if (state.pending_draw > 0) {
      const sorted = cards.slice().sort((a, b) => a.draw_value - b.draw_value);
      return { action: 'play', card_id: sorted[0].id };
    }

    // (1) Ganar.
    if (state.hands[me].length === 1) return { action: 'play', card_id: cards[0].id };

    // (2) Rival con 2 cartas o menos -> carta de robo o salto.
    const threat = state.active_players.some((p) => p !== me && state.hands[p].length <= 2);
    if (threat) {
      const aggressive = cards.filter((c) => c.is_draw
        || c.type === CardType.SKIP || c.type === CardType.SKIP_EVERYONE
        || c.type === CardType.REVERSE);
      if (aggressive.length) {
        aggressive.sort((a, b) => b.draw_value - a.draw_value);
        return { action: 'play', card_id: aggressive[0].id };
      }
    }

    const counts = this._color_counts(state, me);
    // (3) Numero del color mas abundante.
    const numbers = cards.filter((c) => c.is_number);
    if (numbers.length) {
      numbers.sort((a, b) => (counts[b.color] - counts[a.color]) || (b.value - a.value));
      return { action: 'play', card_id: numbers[0].id };
    }
    // (4) Especial de color.
    const specials = cards.filter((c) => !c.is_wild);
    if (specials.length) {
      specials.sort((a, b) => counts[b.color] - counts[a.color]);
      return { action: 'play', card_id: specials[0].id };
    }
    // (5) Comodin.
    const wilds = cards.slice().sort((a, b) => a.draw_value - b.draw_value);
    return { action: 'play', card_id: wilds[0].id };
  }

  choose_color(engine, state, me) {
    const counts = this._color_counts(state, me);
    let best = COLOR_PRIORITY[0], bestN = -1;
    for (const col of COLOR_PRIORITY) if (counts[col] > bestN) { bestN = counts[col]; best = col; }
    return best;
  }

  choose_swap_target(engine, state, me) { return engine.fewest_cards_rival(state, me); }

  _color_counts(state, me) {
    const counts = [0, 0, 0, 0];
    for (const c of state.hands[me]) if (!c.is_wild) counts[c.color]++;
    return counts;
  }
}
