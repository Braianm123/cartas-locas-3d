// Lo que un jugador puede ver de la partida sin ver lo que no le toca.
//
// Vive aparte porque lo usan los dos mundos: el anfitrion dentro del navegador
// (src/network_manager.js) y el servidor dedicado (server/server.mjs). Si cada
// uno tuviera su propia version, bastaria con que una creciera un campo para
// que el espejo del otro dejara de cuadrar, y eso no se ve hasta que alguien
// juega. Con una sola copia, los dos mienten igual o no mienten.
//
// No importa nada del navegador: corre igual en Node.
import { RulesEngine } from "./rules_engine.js";
import { GameState, Phase } from "./game_state.js";
import { CardData, CardColor, CardType } from "./card_data.js";

const DISCARD_SHOWN = 8;

/** Carta anonima: solo cuenta para el numero de cartas de los demas. */
export function hidden_card(id) {
  return new CardData(CardColor.WILD, CardType.WILD, 0, `h${id}`);
}

export function public_state(session) {
  const st = session.state;
  return {
    phase: st.phase,
    current: st.current,
    direction: st.direction,
    active_color: st.active_color,
    pending_draw: st.pending_draw,
    pending_draw_value: st.pending_draw_value,
    counts: st.hands.map((h) => h.length),
    deck_count: st.deck.length,
    discard: st.discard.slice(-DISCARD_SHOWN).map((c) => c.to_dict()),
    discard_total: st.discard.length,
    eliminated: st.eliminated.slice(),
    scores: st.scores.slice(),
    has_drawn: st.has_drawn,
    drawn_card_id: st.drawn_card_id,
    skip_pending: st.skip_pending,
    uno_declared: st.uno_declared.slice(),
    uno_window: st.uno_window ? { player: st.uno_window.player, time_left: st.uno_window.time_left } : null,
    // `had_prev_color` y `match` no salen nunca: son justo lo que el desafio pone en duda.
    challenge_data: st.challenge_data
      ? {
          target: st.challenge_data.target,
          launcher: st.challenge_data.launcher,
          kind: st.challenge_data.kind,
          color: st.challenge_data.color,
          card_type: st.challenge_data.card_type,
          value: st.challenge_data.value,
          subject: st.challenge_data.subject,
          one: st.challenge_data.one,
          any: st.challenge_data.any,
          neg: st.challenge_data.neg,
        }
      : null,
    resume: st.resume ? { player: st.resume.player, stage: st.resume.stage } : null,
    pending_roulette: !!st.pending_roulette,
    round_number: st.round_number,
    actor: session.actor,
    actor_kind: session.actor_kind,
    timer: session.timer,
    timer_total: session.timer_total,
    bots: session.bot_seats.map((b) => !!b),
    afk: Array.isArray(session.afk_seats) ? session.afk_seats.map((b) => !!b) : [],
  };
}

// --------------------------------------------------------------- redaccion
/**
 * Quita de los eventos lo que no debe ver todo el mundo y lo devuelve aparte,
 * por asiento: la carta robada solo la ve quien la roba, y la semilla del mazo
 * no sale nunca (seccion 10.3).
 */
export function redact(ev) {
  const pub = [];
  const secrets = {};
  ev.forEach((e, i) => {
    const c = { ...e };
    if (c.type === 'round_started') delete c.seed;
    if ((c.type === 'card_drawn' || c.type === 'drawn_playable') && c.card) {
      const seat = c.player;
      (secrets[seat] = secrets[seat] || []).push({ i, card: c.card });
      delete c.card;
    }
    pub.push(c);
  });
  return { pub, secrets };
}

/** Devuelve a su sitio las cartas que si me tocaba ver. */
export function restore(ev, mine) {
  const out = ev.map((e) => ({ ...e }));
  if (Array.isArray(mine)) {
    for (const s of mine) {
      if (out[s.i] && s.card) out[s.i].card = s.card;
    }
  }
  return out;
}

// ------------------------------------------------------------------ espejo
/**
 * El cliente no simula nada: reconstruye un estado con la misma forma que el
 * del motor a partir de lo que publica el anfitrion. Las manos ajenas son
 * cartas anonimas, porque de ellas solo se pinta el numero.
 */
export class MirrorSession {
  constructor(player_count, rules, names, me) {
    this.rules = rules.clone();
    this.engine = new RulesEngine(this.rules);
    this.names = names.slice();
    this.me = me;
    this.state = new GameState(player_count, 0);
    this.state.phase = Phase.LOBBY;
    this.actor = -1;
    this.actor_kind = '';
    this.timer = -1;
    this.timer_total = 20;
    this.bots = [];
    this.afk = [];
    this.paused = false;
  }

  is_bot(p) { return !!this.bots[p]; }
  is_afk(p) { return !!this.afk[p]; }
  get phase() { return this.state.phase; }
  set_paused(v) { this.paused = !!v; }
  /** El reloj lo manda el anfitrion; aqui solo se interpola entre avisos. */
  tick(delta) {
    if (!this.paused && this.timer > 0) this.timer = Math.max(0, this.timer - delta);
    return [];
  }

  set_my_hand(list) {
    this.state.hands[this.me] = list.map((d) => CardData.from_dict(d));
  }

  apply_public(p) {
    if (!p || typeof p !== 'object') return;
    const st = this.state;
    const n = st.hands.length;
    if (typeof p.phase === 'string') st.phase = p.phase;
    if (Number.isInteger(p.current)) st.current = p.current;
    if (p.direction === 1 || p.direction === -1) st.direction = p.direction;
    if (Number.isInteger(p.active_color)) st.active_color = p.active_color;
    st.pending_draw = Number(p.pending_draw) || 0;
    st.pending_draw_value = Number(p.pending_draw_value) || 0;
    st.has_drawn = !!p.has_drawn;
    st.drawn_card_id = typeof p.drawn_card_id === 'string' ? p.drawn_card_id : null;
    st.skip_pending = Number(p.skip_pending) || 0;
    st.round_number = Number(p.round_number) || st.round_number;
    if (Array.isArray(p.counts)) {
      for (let i = 0; i < n; i++) {
        if (i === this.me) continue;
        const want = Math.max(0, Number(p.counts[i]) || 0);
        st.hands[i] = Array.from({ length: want }, (_, k) => hidden_card(`${i}_${k}`));
      }
    }
    st.deck = Array.from({ length: Math.max(0, Number(p.deck_count) || 0) }, (_, k) => hidden_card(`d${k}`));
    if (Array.isArray(p.discard)) st.discard = p.discard.map((d) => CardData.from_dict(d));
    if (Array.isArray(p.eliminated)) st.eliminated = p.eliminated.map((x) => !!x);
    if (Array.isArray(p.scores)) st.scores = p.scores.map((x) => Number(x) || 0);
    if (Array.isArray(p.uno_declared)) st.uno_declared = p.uno_declared.map((x) => !!x);
    st.uno_window = p.uno_window && Number.isInteger(p.uno_window.player)
      ? { player: p.uno_window.player, time_left: Number(p.uno_window.time_left) || 0, caught: false } : null;
    st.challenge_data = p.challenge_data && Number.isInteger(p.challenge_data.target)
      ? {
          target: p.challenge_data.target,
          launcher: p.challenge_data.launcher,
          kind: p.challenge_data.kind || 'color',
          color: Number.isInteger(p.challenge_data.color) ? p.challenge_data.color : CardColor.RED,
          card_type: Number.isInteger(p.challenge_data.card_type) ? p.challenge_data.card_type : null,
          value: Number.isInteger(p.challenge_data.value) ? p.challenge_data.value : null,
          subject: typeof p.challenge_data.subject === 'string' ? p.challenge_data.subject : '',
          one: typeof p.challenge_data.one === 'string' ? p.challenge_data.one : '',
          any: typeof p.challenge_data.any === 'string' ? p.challenge_data.any : '',
          neg: typeof p.challenge_data.neg === 'string' ? p.challenge_data.neg : '',
          had_prev_color: false,
          match: false,
        }
      : null;
    st.resume = p.resume && Number.isInteger(p.resume.player)
      ? { player: p.resume.player, stage: p.resume.stage, card: null } : null;
    st.pending_roulette = !!p.pending_roulette;
    this.actor = Number.isInteger(p.actor) ? p.actor : -1;
    this.actor_kind = typeof p.actor_kind === 'string' ? p.actor_kind : '';
    this.timer = Number(p.timer);
    this.timer_total = Number(p.timer_total) || 20;
    this.bots = Array.isArray(p.bots) ? p.bots.map((b) => !!b) : [];
    this.afk = Array.isArray(p.afk) ? p.afk.map((b) => !!b) : [];
  }
}
