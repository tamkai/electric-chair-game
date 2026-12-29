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
  tap() { tone(520, { to: 700, length: 0.07, gain: 0.12 }); },
  move() { tone(300, { to: 420, length: 0.12 }); },
  call() { notes([196, 196, 294], 0.1, { length: 0.22, type: 'square', gain: 0.09 }); },
  beat() { for (let i = 0; i < 4; i++) { tone(70, { at: i * 0.3, to: 45, length: 0.14, type: 'sine', gain: 0.5 }); } },
  safe() { notes([659, 880], 0.09, { length: 0.2 }); },
  trap() { tone(900, { to: 90, length: 0.4, type: 'sawtooth', gain: 0.2 }); tone(80, { at: 0.05, to: 40, length: 0.5, type: 'sine', gain: 0.5 }); },
  trick() { notes([440, 554, 659, 880, 1109], 0.07, { length: 0.25 }); },
  win() { notes([523, 659, 784, 1047], 0.13, { length: 0.4 }); },
  lose() { notes([392, 349, 311, 233], 0.2, { length: 0.45 }); },
};
