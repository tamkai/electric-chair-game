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
  deal() { notes([392, 494, 587], 0.1, { length: 0.25 }); },
  talk() { notes([523, 784], 0.12, { length: 0.35 }); },
  say() { tone(430, { to: 620, length: 0.1 }); },
  peg() { tone(1500, { to: 700, length: 0.05, gain: 0.25 }); },
  vote() { notes([330, 330, 440], 0.16, { length: 0.2 }); },
  drum() { for (let i = 0; i < 22; i++) tone(150, { at: i * 0.1, length: 0.07, gain: 0.08 + i * 0.008 }); },
  hit() { tone(210, { to: 60, length: 0.35, gain: 0.5 }); },
  found() { notes([523, 659, 784, 1047], 0.09, { length: 0.45 }); },
  escaped() { notes([392, 370, 349, 233], 0.18, { length: 0.4, type: 'sawtooth', gain: 0.11 }); },
  win() { notes([523, 659, 784, 698, 880, 1047], 0.14, { length: 0.4, type: 'square', gain: 0.09 }); },
};
