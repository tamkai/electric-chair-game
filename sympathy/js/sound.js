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

export const sounds = {
  ask() { [523, 784].forEach((f, i) => tone(f, { at: i * 0.12, length: 0.3 })); },
  pop() { tone(420, { to: 860, length: 0.1 }); },
  stack() { tone(300, { to: 200, length: 0.12, gain: 0.3 }); },
  close() { [660, 550, 440].forEach((f, i) => tone(f, { at: i * 0.09 })); },
  major() { [523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.09, length: 0.5 })); },
  bomb() { tone(160, { to: 38, length: 0.7, type: 'sawtooth', gain: 0.25 }); },
  win() { [523, 523, 523, 698, 880, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.15, length: i > 5 ? 1 : 0.2, type: 'square', gain: 0.1 })); },
};
