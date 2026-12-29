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
  /** 遠ぼえ。夜の始まりに1回だけで、役職の手がかりにはならない。 */
  night() { tone(230, { to: 520, length: 0.7, type: 'sine', gain: 0.16 }); tone(520, { at: 0.7, to: 250, length: 1.3, type: 'sine', gain: 0.14 }); },
  pop() { tone(420, { to: 760, length: 0.09 }); },
  morning() { notes([523, 659, 784, 1047], 0.13, { length: 0.35 }); },
  vote() { notes([440, 440, 587], 0.16, { length: 0.22, type: 'square', gain: 0.07 }); },
  drum() { for (let i = 0; i < 16; i++) tone(120, { at: i * 0.11, to: 80, length: 0.09, gain: 0.06 + i * 0.014 }); },
  expel() { tone(300, { to: 110, length: 0.5, gain: 0.3 }); },
  wolf() { notes([155, 147, 104], 0.18, { length: 0.6, type: 'sawtooth', gain: 0.13 }); },
  sheep() { tone(392, { to: 350, length: 0.45, type: 'sawtooth', gain: 0.08 }); },
  win() { notes([523, 659, 784, 698, 880, 1047], 0.13, { length: 0.4 }); },
  lose() { notes([392, 370, 349, 233], 0.24, { length: 0.5 }); },
};
