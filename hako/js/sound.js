/** 効果音。音のファイルは使わず合成する。最初のタップまでは鳴らない。 */
const Ctx = window.AudioContext || window.webkitAudioContext;
const ctx = Ctx && new Ctx();
let muted = false, master;
if (ctx) {
  master = ctx.createGain(); master.connect(ctx.destination);
  for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => ctx.resume());
}
export const mute = (on = muted) => { muted = on; if (master) master.gain.value = on ? 0 : 1; return muted; };

const ready = () => ctx?.state === 'running';
function shape(node, t, length, gain) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  node.connect(env).connect(master); node.start(t); node.stop(t + length + 0.02);
}
function tone(freq, { at = 0, length = 0.18, to = freq, type = 'triangle', gain = 0.2 } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
  shape(o, t, length, gain);
}
function noise({ at = 0, length = 0.4, from = 3000, to = 200, gain = 0.3 } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + at, buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * length), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(f);
  const env = ctx.createGain(); env.gain.setValueAtTime(gain, t); env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  f.connect(env).connect(master); src.start(t);
}
const notes = (list, gap, o) => list.forEach((f, i) => tone(f, { at: i * gap, ...o }));

export const sounds = {
  tap() { tone(420, { to: 560, length: 0.06, gain: 0.1 }); },
  slide() { noise({ length: 0.28, from: 900, to: 300, gain: 0.12 }); },
  shove() { noise({ length: 0.3, from: 1600, to: 250, gain: 0.22 }); tone(120, { to: 70, length: 0.15, type: 'sine', gain: 0.3 }); },
  say(low) { notes(low ? [230, 270, 220] : [420, 500, 440], 0.075, { length: 0.07, type: 'square', gain: 0.035 }); },
  beat(power = 1) { tone(74, { to: 46, length: 0.15, type: 'sine', gain: 0.5 * power }); tone(62, { at: 0.17, to: 40, length: 0.16, type: 'sine', gain: 0.35 * power }); },
  creak(k) { tone(140 + 170 * k, { to: 150 + 210 * k, length: 0.05, type: 'sawtooth', gain: 0.03 }); },
  crack() { noise({ length: 0.09, from: 5000, to: 2000, gain: 0.16 }); },
  boom() { noise({ length: 1.1, from: 5200, to: 70, gain: 0.75 }); tone(150, { to: 28, length: 0.9, type: 'sine', gain: 0.9 }); tone(60, { at: 0.05, to: 24, length: 1.1, type: 'triangle', gain: 0.5 }); },
  fish(n = 1) { for (let i = 0; i < n; i++) notes([659, 880, 1175], 0.07, { length: 0.22, gain: 0.15 }); if (n > 1) notes([1319, 1568, 1760], 0.09, { at: 0, length: 0.3, gain: 0.1 }); },
  trick() { notes([392, 494, 587, 784, 988], 0.06, { length: 0.22, gain: 0.14 }); },
  win() { notes([523, 659, 784, 1047, 1319], 0.12, { length: 0.4 }); },
  lose() { notes([392, 349, 311, 233], 0.19, { length: 0.45 }); },
};
