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
  open() { notes([392, 494, 587], 0.1, { length: 0.25 }); },
  flame() { tone(300, { to: 900, length: 0.5, type: 'sine', gain: 0.15 }); },
  turn() { notes([523, 784], 0.1, { length: 0.2 }); },
  offer() { notes([440, 554], 0.12, { length: 0.18 }); },
  trade() { notes([587, 740, 587], 0.08, { length: 0.14 }); },
  refuse() { tone(240, { to: 130, length: 0.3 }); },
  drum() { for (let i = 0; i < 20; i++) tone(150, { at: i * 0.1, length: 0.07, gain: 0.08 + i * 0.01 }); },
  win() { notes([523, 659, 784, 1047], 0.09, { length: 0.45 }); },
  lose() { notes([392, 370, 349, 233], 0.18, { length: 0.4, type: 'sawtooth', gain: 0.11 }); },
};
