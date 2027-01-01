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
  place() { tone(520, { to: 700, length: 0.08 }); },
  call() { notes([330, 330, 440], 0.16, { length: 0.2 }); },
  drum() { for (let i = 0; i < 16; i++) tone(150, { at: i * 0.1, length: 0.07, gain: 0.08 + i * 0.01 }); },
  stamp() { tone(210, { to: 60, length: 0.35, gain: 0.5 }); },
  passed() { notes([523, 659, 784, 1047], 0.09, { length: 0.45 }); },
  sink() { tone(440, { to: 70, length: 1.3, type: 'sine', gain: 0.35 }); },
};
