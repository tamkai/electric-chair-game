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
  put() { tone(300, { length: 0.1, to: 180 }); },
  begin() { notes(Array(9).fill(523), 0.42, { length: 0.9, type: 'sine', gain: 0.09 }); }, // 9時の鐘
  found() { notes([659, 880, 1175], 0.12, { length: 0.3 }); },
  ask() { notes([392, 440], 0.2, { length: 0.5 }); },
  split() { notes([330, 262], 0.22, { length: 0.5 }); },
  solved() { notes([523, 659, 784, 1047, 1319], 0.12, { length: 0.6 }); },
};
