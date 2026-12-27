// DeckBuilder: construye los mazos Clasico (120) y No Mercy (160). Seccion 6.1.
import { CardData, CardColor, CardType } from './card_data.js';
import { DeckType } from './rule_settings.js';

const COLORS = [CardColor.RED, CardColor.BLUE, CardColor.GREEN, CardColor.YELLOW];

export function build_deck(deck_type) {
  return deck_type === DeckType.NO_MERCY ? build_no_mercy() : build_classic();
}

export function deck_size(deck_type) {
  return deck_type === DeckType.NO_MERCY ? 160 : 120;
}

function mk(out, color, type, value) {
  out.push(new CardData(color, type, value, `c${out.length}`));
}

function build_classic() {
  const d = [];
  for (const col of COLORS) {
    mk(d, col, CardType.NUMBER, 0);
    for (let v = 1; v <= 9; v++) { mk(d, col, CardType.NUMBER, v); mk(d, col, CardType.NUMBER, v); }
    for (const t of [CardType.SKIP, CardType.REVERSE, CardType.DRAW_TWO]) { mk(d, col, t, -1); mk(d, col, t, -1); }
    for (let i = 0; i < 3; i++) mk(d, col, CardType.DISCARD_ALL, -1);
  }
  for (let i = 0; i < 4; i++) mk(d, CardColor.WILD, CardType.WILD, -1);
  for (let i = 0; i < 4; i++) mk(d, CardColor.WILD, CardType.WILD_DRAW_FOUR, -1);
  return d;
}

function build_no_mercy() {
  const d = [];
  for (const col of COLORS) {
    for (let v = 0; v <= 9; v++) { mk(d, col, CardType.NUMBER, v); mk(d, col, CardType.NUMBER, v); }
    for (const t of [CardType.SKIP, CardType.REVERSE, CardType.DRAW_TWO, CardType.DISCARD_ALL]) {
      for (let i = 0; i < 3; i++) mk(d, col, t, -1);
    }
    for (let i = 0; i < 2; i++) mk(d, col, CardType.SKIP_EVERYONE, -1);
  }
  for (let i = 0; i < 4; i++) mk(d, CardColor.WILD, CardType.WILD_DRAW_SIX, -1);
  for (let i = 0; i < 4; i++) mk(d, CardColor.WILD, CardType.WILD_DRAW_TEN, -1);
  for (let i = 0; i < 8; i++) mk(d, CardColor.WILD, CardType.WILD_REVERSE_DRAW_FOUR, -1);
  for (let i = 0; i < 8; i++) mk(d, CardColor.WILD, CardType.WILD_COLOR_ROULETTE, -1);
  return d;
}
