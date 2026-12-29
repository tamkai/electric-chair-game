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
  env.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(env).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

const notes = (list, gap, options) => list.forEach((f, i) => tone(f, { at: i * gap, ...options }));

export const sounds = {
  ask() { notes([587, 880], 0.12, { length: 0.3 }); },
  pop() { tone(500, { to: 940, length: 0.09 }); },
  open() { notes([440, 554, 659], 0.08); },
  put() { tone(240, { to: 150, length: 0.1, gain: 0.35 }); for (let i = 0; i < 10; i++) tone(180, { at: 0.15 + i * 0.1, length: 0.05, gain: 0.05 + i * 0.012 }); },
  safe() { notes([784, 1047], 0.09, { length: 0.4 }); },
  miss() { notes([233, 175], 0.2, { length: 0.45, type: 'sawtooth', gain: 0.14 }); },
  perfect() { notes([523, 659, 784, 1047, 1319], 0.09, { length: 0.5 }); },
  win() { notes([523, 659, 784, 698, 880, 1047, 1319], 0.14, { length: 0.35, type: 'square', gain: 0.09 }); },
  lose() { notes([392, 370, 349, 262], 0.24, { length: 0.4 }); },
};
