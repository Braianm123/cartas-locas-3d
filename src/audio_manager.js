// AudioManager: ondas generadas por script (equivalente a AudioStreamWAV).
// En web el audio arranca tras la primera interaccion del usuario.
export class AudioManager {
  constructor() { this.ctx = null; this.enabled = true; this.master = null; }

  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
  }

  set_enabled(v) { this.enabled = !!v; if (this.master) this.master.gain.value = v ? 0.32 : 0; }

  _tone({ freq = 440, dur = 0.12, type = 'sine', gain = 0.6, slide = 0, delay = 0 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.25, gain = 0.5, delay = 0, lp = 1200 }) {
    if (!this.ctx || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp;
    const g = this.ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }

  deal() { for (let i = 0; i < 7; i++) this._noise({ dur: 0.1, gain: 0.35, delay: i * 0.07, lp: 2600 }); }
  card_hit() { this._noise({ dur: 0.1, gain: 0.5, lp: 3200 }); this._tone({ freq: 180, dur: 0.07, type: 'triangle', gain: 0.25 }); }
  draw_card() { this._noise({ dur: 0.08, gain: 0.3, lp: 4200 }); }
  uno() { [660, 880, 1180].forEach((f, i) => this._tone({ freq: f, dur: 0.16, type: 'square', gain: 0.3, delay: i * 0.08 })); }
  block() { this._tone({ freq: 320, dur: 0.22, type: 'sawtooth', gain: 0.3, slide: -200 }); }
  explosion() { this._noise({ dur: 0.55, gain: 0.8, lp: 700 }); this._tone({ freq: 90, dur: 0.4, type: 'sine', gain: 0.5, slide: -50 }); }
  victory() { [523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.32, delay: i * 0.13 })); }
  eliminated() { this._tone({ freq: 420, dur: 0.5, type: 'sawtooth', gain: 0.32, slide: -340 }); }
  click() { this._tone({ freq: 760, dur: 0.05, type: 'square', gain: 0.18 }); }
  // Cambio de escenario: cinco notas que suben, como un telon que se abre.
  scenario() {
    [440, 554, 659, 880, 1108].forEach((f, i) => this._tone({
      freq: f, dur: 0.18, type: 'sine', gain: 0.22, slide: f * 0.04, delay: i * 0.048,
    }));
  }
}
