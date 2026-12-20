// RuleSettings: configuracion de reglas con presets y validacion (seccion 5).

export const DeckType = Object.freeze({ CLASSIC: 0, NO_MERCY: 1 });

export const PRESET_CLASSIC = Object.freeze({
  deck_type: DeckType.CLASSIC,
  stacking_enabled: false,
  mixed_stacking: false,
  seven_rule: false,
  zero_rule: false,
  mercy_enabled: false,
  mercy_limit: 25,
  draw_until_match: false,
  force_play_drawn: false,
  jump_in: false,
  challenge_wild4: true,
  uno_penalty_cards: 2,
  win_points: 0,
});

export const PRESET_NO_MERCY = Object.freeze({
  deck_type: DeckType.NO_MERCY,
  stacking_enabled: true,
  mixed_stacking: true,
  seven_rule: true,
  zero_rule: true,
  mercy_enabled: true,
  mercy_limit: 25,
  draw_until_match: true,
  force_play_drawn: true,
  jump_in: false,
  challenge_wild4: false,
  uno_penalty_cards: 2,
  win_points: 0,
});

export const RULE_LABELS = Object.freeze({
  deck_type: 'Mazo',
  stacking_enabled: 'Acumulación (+2/+4/+6/+10)',
  mixed_stacking: 'Acumulación mixta',
  seven_rule: 'Regla del 7 (intercambiar mano)',
  zero_rule: 'Regla del 0 (rotar manos)',
  mercy_enabled: 'Regla de Piedad',
  mercy_limit: 'Límite de cartas',
  draw_until_match: 'Robar hasta poder jugar',
  force_play_drawn: 'Jugar la carta robada automaticamente',
  jump_in: 'Jump-In',
  challenge_wild4: 'Desafío +4',
  uno_penalty_cards: 'Penalización UNO',
  win_points: 'Puntos para ganar',
});

const BOOL_KEYS = ['stacking_enabled', 'mixed_stacking', 'seven_rule', 'zero_rule',
  'mercy_enabled', 'draw_until_match', 'force_play_drawn', 'jump_in', 'challenge_wild4'];

export class RuleSettings {
  constructor(src = PRESET_CLASSIC) { Object.assign(this, PRESET_CLASSIC); this.apply(src); }

  apply(src) {
    for (const k of Object.keys(PRESET_CLASSIC)) {
      if (src && Object.prototype.hasOwnProperty.call(src, k)) this[k] = src[k];
    }
    return this;
  }

  static classic() { return new RuleSettings(PRESET_CLASSIC); }
  static no_mercy() { return new RuleSettings(PRESET_NO_MERCY); }

  /** Reglas que la UI muestra desactivadas porque no tienen efecto. */
  is_disabled(key) {
    if (key === 'mixed_stacking') return !this.stacking_enabled;
    if (key === 'challenge_wild4') return this.stacking_enabled;
    if (key === 'mercy_limit') return !this.mercy_enabled;
    return false;
  }

  /** Valor efectivo: una regla desactivada no tiene efecto aunque este guardada en true. */
  eff(key) { return this.is_disabled(key) ? false : this[key]; }

  get preset_name() {
    if (matches(this, PRESET_NO_MERCY)) return 'No Mercy';
    if (matches(this, PRESET_CLASSIC)) return 'Clásico';
    return 'Personalizado';
  }

  to_dict() { const o = {}; for (const k of Object.keys(PRESET_CLASSIC)) o[k] = this[k]; return o; }

  /** Valida tipos y rangos. Un valor invalido cae al del preset Clasico. */
  static from_dict(d) {
    const r = new RuleSettings(PRESET_CLASSIC);
    if (!d || typeof d !== 'object') return r;
    if (d.deck_type === DeckType.CLASSIC || d.deck_type === DeckType.NO_MERCY) r.deck_type = d.deck_type;
    for (const k of BOOL_KEYS) if (typeof d[k] === 'boolean') r[k] = d[k];
    if (Number.isInteger(d.mercy_limit) && d.mercy_limit >= 10 && d.mercy_limit <= 40) r.mercy_limit = d.mercy_limit;
    if (Number.isInteger(d.uno_penalty_cards) && d.uno_penalty_cards >= 0 && d.uno_penalty_cards <= 6) r.uno_penalty_cards = d.uno_penalty_cards;
    if (d.win_points === 0 || d.win_points === 250 || d.win_points === 500) r.win_points = d.win_points;
    return r;
  }

  clone() { return RuleSettings.from_dict(this.to_dict()); }
}

function matches(a, b) {
  for (const k of Object.keys(PRESET_CLASSIC)) if (a[k] !== b[k]) return false;
  return true;
}
