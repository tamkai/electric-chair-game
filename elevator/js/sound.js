/** 効果音。音のファイルは使わず、その場で合成する。最初のタップまでは鳴らせない。 */
export class Sounds {
  constructor() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.out = this.ctx.createDynamicsCompressor();
    const volume = this.ctx.createGain();
    volume.gain.value = 0.55;
    this.out.connect(volume).connect(this.ctx.destination);
    const noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;
    const unlock = () => this.ctx.resume();
    addEventListener('pointerdown', unlock);
    addEventListener('keydown', unlock);
  }

  get ready() { return this.ctx?.state === 'running'; }

  /** 音程のある音。to を渡すと、その高さまで滑らせる。 */
  tone(freq, { at = 0, length = 0.2, to = freq, type = 'sine', gain = 0.3 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const osc = this.ctx.createOscillator(), env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + length);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(env).connect(this.out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  }

  /** ザッという雑音。freq は音の明るさ。 */
  hiss(freq, { at = 0, length = 0.2, to = freq, gain = 0.4, q = 1 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime + at;
    const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), env = this.ctx.createGain();
    src.buffer = this.noise;
    src.loop = true;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(env).connect(this.out);
    src.start(t);
    src.stop(t + length + 0.02);
  }

  step() { this.tone(220, { to: 140, length: 0.09, type: 'triangle', gain: 0.25 }); }

  /** お宝を見せる音。制限に近づくほど高くなる。 */
  coins(count, fill) {
    const base = 520 * 2 ** Math.min(1.1, fill);
    for (let i = 0; i < count; i++) {
      this.tone(base * (1 + i * 0.045), { at: 0.08 + i * 0.05, length: 0.22, type: 'triangle', gain: 0.22 });
      this.tone(base * 2.76, { at: 0.08 + i * 0.05, length: 0.09, gain: 0.08 });
    }
    this.hiss(500, { length: 0.12, to: 1800, gain: 0.25 });
  }

  buzzer() { for (const at of [0, 0.42]) for (const f of [185, 233]) this.tone(f, { at, length: 0.34, type: 'square', gain: 0.16 }); }

  snap() {
    this.hiss(2600, { length: 0.16, to: 500, gain: 0.9 });
    this.tone(900, { to: 90, length: 0.3, type: 'sawtooth', gain: 0.25 });
  }

  thud() {
    this.tone(120, { to: 34, length: 0.5, gain: 0.9 });
    this.hiss(260, { length: 0.35, to: 80, gain: 0.8 });
  }

  drumroll(seconds) { for (let at = 0; at < seconds; at += 0.055) this.hiss(230, { at, length: 0.06, gain: 0.12 + at / seconds * 0.4, q: 2 }); }

  whistle() { this.tone(1500, { to: 170, length: 1.3, gain: 0.3 }); this.tone(1520, { to: 178, length: 1.3, type: 'triangle', gain: 0.12 }); }

  chime() { [523, 659, 784].forEach((f, i) => this.tone(f, { at: i * 0.11, length: 0.7, gain: 0.25 })); }

  motor(seconds) { this.tone(62, { to: 98, length: seconds, type: 'sawtooth', gain: 0.1 }); }

  fanfare() {
    [[523, 0], [523, 0.15], [523, 0.3], [698, 0.45], [880, 0.72], [784, 0.9], [1047, 1.08]].forEach(([f, at]) => {
      this.tone(f, { at, length: at > 1 ? 1.1 : 0.24, type: 'square', gain: 0.12 });
      this.tone(f / 2, { at, length: at > 1 ? 1.1 : 0.24, type: 'triangle', gain: 0.22 });
    });
  }
}
