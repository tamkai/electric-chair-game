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
  count() { tone(660, { length: 0.12 }); },
  start() { notes([523, 784, 1047], 0.09, { length: 0.35 }); },
  sent() { notes([784, 1175], 0.07, { length: 0.22 }); },
  dark() { tone(190, { length: 1.1, to: 38, type: 'sawtooth', gain: 0.14 }); tone(1500, { length: 0.06, gain: 0.1 }); },
  miss() { notes([220, 165], 0.13, { length: 0.25, type: 'sawtooth', gain: 0.12 }); },
  tick() { tone(1200, { length: 0.05, gain: 0.12 }); },
  stop() { notes([880, 660, 440], 0.16, { length: 0.4 }); },
  meet() { notes([440, 554], 0.14, { length: 0.35 }); },
  report() { notes([523, 659, 784, 1047, 1319], 0.11, { length: 0.5 }); },
};
