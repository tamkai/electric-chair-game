/** 効果音。音のファイルは使わず合成する。最初のタップまでは鳴らない。 */
const Ctx = window.AudioContext || window.webkitAudioContext;
const ctx = Ctx && new Ctx();
if (ctx) for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => ctx.resume());

function tone(freq, { at = 0, length = 0.18, to = freq, type = 'triangle', gain = 0.2 } = {}) {
  if (ctx?.state !== 'running') return;
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.005);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(env).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}
/** 拍子木 */
const clack = (at = 0, gain = 0.3) => { tone(1900, { at, to: 1500, length: 0.07, gain }); tone(2850, { at, length: 0.05, gain: gain / 2 }); };

export const sounds = {
  ask() { clack(0); clack(0.28); },
  pop() { tone(420, { to: 860, length: 0.1 }); },
  close() { [0, 0.2, 0.36, 0.48, 0.57, 0.64, 0.7].forEach((at) => clack(at, 0.2)); },
  slot() { tone(190, { to: 70, length: 0.16, gain: 0.45 }); clack(0.02, 0.12); },
  look() { tone(300, { to: 240, length: 0.08 }); },
  cushion() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.08, length: 0.45 })); },
  stray() { [330, 311, 294, 220].forEach((f, i) => tone(f, { at: i * 0.2, length: i > 2 ? 0.8 : 0.2, type: 'sawtooth', gain: 0.1 })); },
  win() { [523, 523, 523, 698, 880, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.15, length: i > 5 ? 1 : 0.2, type: 'square', gain: 0.1 })); },
};
