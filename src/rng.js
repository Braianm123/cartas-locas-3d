// RNG sembrable y determinista (mulberry32). Mismo algoritmo en cliente y servidor.
export class Rng {
  constructor(seed = 0) { this.seed = seed >>> 0; this.state = this.seed; }
  static randomSeed() { return (Math.random() * 0xffffffff) >>> 0; }
  next() {
    this.state = (this.state + 0x6D2B79F5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  randi(n) { return Math.floor(this.next() * n); }
  randf(a, b) { return a + this.next() * (b - a); }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = this.randi(i + 1);
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }
  pick(arr) { return arr[this.randi(arr.length)]; }
}
