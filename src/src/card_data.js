// CardData: definicion de una carta fisica. Unica fuente de la ruta de textura.

export const CardColor = Object.freeze({
  RED: 0, BLUE: 1, GREEN: 2, YELLOW: 3, WILD: 4,
});

export const COLOR_NAMES = Object.freeze(['red', 'blue', 'green', 'yellow', 'wild']);
export const COLOR_LABELS = Object.freeze(['Rojo', 'Azul', 'Verde', 'Amarillo', 'Comodín']);
export const COLOR_HEX = Object.freeze(['#E62325', '#1B66D9', '#27A844', '#F7C616', '#2B303D']);
// Orden de desempate para elecciones automaticas: rojo, azul, verde, amarillo.
export const COLOR_PRIORITY = Object.freeze([CardColor.RED, CardColor.BLUE, CardColor.GREEN, CardColor.YELLOW]);

export const CardType = Object.freeze({
  NUMBER: 0,
  SKIP: 1,
  REVERSE: 2,
  DRAW_TWO: 3,
  DISCARD_ALL: 4,
  SKIP_EVERYONE: 5,
  WILD: 6,
  WILD_DRAW_FOUR: 7,
  WILD_DRAW_SIX: 8,
  WILD_DRAW_TEN: 9,
  WILD_REVERSE_DRAW_FOUR: 10,
  WILD_COLOR_ROULETTE: 11,
});

const WILD_TYPES = new Set([
  CardType.WILD, CardType.WILD_DRAW_FOUR, CardType.WILD_DRAW_SIX,
  CardType.WILD_DRAW_TEN, CardType.WILD_REVERSE_DRAW_FOUR, CardType.WILD_COLOR_ROULETTE,
]);

const DRAW_VALUES = {
  [CardType.DRAW_TWO]: 2,
  [CardType.WILD_DRAW_FOUR]: 4,
  [CardType.WILD_REVERSE_DRAW_FOUR]: 4,
  [CardType.WILD_DRAW_SIX]: 6,
  [CardType.WILD_DRAW_TEN]: 10,
};

const TYPE_LABELS = {
  [CardType.NUMBER]: 'Número',
  [CardType.SKIP]: 'Salto',
  [CardType.REVERSE]: 'Reversa',
  [CardType.DRAW_TWO]: '+2',
  [CardType.DISCARD_ALL]: 'Descarta Todo',
  [CardType.SKIP_EVERYONE]: 'Salta a Todos',
  [CardType.WILD]: 'Comodín',
  [CardType.WILD_DRAW_FOUR]: 'Comodín +4',
  [CardType.WILD_DRAW_SIX]: 'Comodín +6',
  [CardType.WILD_DRAW_TEN]: 'Comodín +10',
  [CardType.WILD_REVERSE_DRAW_FOUR]: 'Reversa +4',
  [CardType.WILD_COLOR_ROULETTE]: 'Ruleta de Color',
};

export class CardData {
  /** @param {number} color @param {number} type @param {number} value @param {string} id */
  constructor(color, type, value, id) {
    this.color = color;
    this.type = type;
    this.value = (type === CardType.NUMBER) ? value : -1;
    this.draw_value = DRAW_VALUES[type] || 0;
    this.id = id;
  }

  get is_wild() { return WILD_TYPES.has(this.type); }
  get is_number() { return this.type === CardType.NUMBER; }
  get is_draw() { return this.draw_value > 0; }
  get color_name() { return COLOR_NAMES[this.color]; }

  /** Puntos de la carta al final de la ronda (seccion 6.12). */
  get points() {
    if (this.is_number) return this.value;
    if (this.is_wild) return 50;
    return 20;
  }

  get label() {
    if (this.is_number) return `${COLOR_LABELS[this.color]} ${this.value}`;
    if (this.is_wild) return TYPE_LABELS[this.type];
    return `${COLOR_LABELS[this.color]} ${TYPE_LABELS[this.type]}`;
  }

  /** UNICA funcion que mapea carta -> archivo de assets. */
  get_texture_path() {
    const c = COLOR_NAMES[this.color];
    switch (this.type) {
      case CardType.NUMBER: return `assets/cards/classic/${c}_${this.value}.svg`;
      case CardType.SKIP: return `assets/cards/classic/${c}_skip.svg`;
      case CardType.REVERSE: return `assets/cards/classic/${c}_reverse.svg`;
      case CardType.DRAW_TWO: return `assets/cards/classic/${c}_draw_2.svg`;
      case CardType.DISCARD_ALL: return `assets/cards/no_mercy/${c}_discard_all.svg`;
      case CardType.SKIP_EVERYONE: return `assets/cards/no_mercy/${c}_skip_everyone.svg`;
      case CardType.WILD: return 'assets/cards/classic/wild.svg';
      case CardType.WILD_DRAW_FOUR: return 'assets/cards/classic/wild_draw_4.svg';
      case CardType.WILD_DRAW_SIX: return 'assets/cards/no_mercy/wild_draw_6.svg';
      case CardType.WILD_DRAW_TEN: return 'assets/cards/no_mercy/wild_draw_10.svg';
      case CardType.WILD_REVERSE_DRAW_FOUR: return 'assets/cards/no_mercy/wild_reverse_draw_4.svg';
      case CardType.WILD_COLOR_ROULETTE: return 'assets/cards/no_mercy/wild_color_roulette.svg';
      default: throw new Error(`Tipo de carta desconocido: ${this.type}`);
    }
  }

  static back_texture_path() { return 'assets/cards/classic/card_back.svg'; }

  to_dict() { return { color: this.color, type: this.type, value: this.value, id: this.id }; }
  static from_dict(d) { return new CardData(d.color, d.type, d.value, d.id); }
}
