/** 効果音（仮）。音のファイルは使わず合成する。本番の音ができたら、ここだけ差しかえる。 */
const Ctx = window.AudioContext || window.webkitAudioContext, ctx = Ctx && new Ctx();
let muted = false, master;
if (ctx) { master = ctx.createGain(); master.connect(ctx.destination); for (const t of ['pointerdown', 'pointerup', 'keydown']) addEventListener(t, () => ctx.resume()); }
export const mute = (on) => { muted = on; if (master) master.gain.value = on ? 0 : 1; return muted; };
const ready = () => ctx?.state === 'running';
function tone(f, { at = 0, length = 0.18, to = f, type = 'triangle', gain = 0.18 } = {}) {
  if (!ready()) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), e = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + length);
  e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(gain, t + 0.008); e.gain.exponentialRampToValueAtTime(0.0001, t + length); o.connect(e).connect(master); o.start(t); o.stop(t + length + 0.02);
}
const notes = (a, gap, o) => a.forEach((f, i) => tone(f, { at: i * gap, ...o }));
export const sounds = {
  tap() { tone(520, { to: 680, length: 0.06, gain: 0.08 }); },
  dice() { for (let i = 0; i < 6; i++) tone(180 + Math.random() * 160, { at: 0.1 + i * i * 0.028, length: 0.05, type: 'square', gain: 0.09 }); },
  step(j) { tone(520 + j * 45, { length: 0.07, gain: 0.1 }); },
  coin() { notes([988, 1319], 0.07, { length: 0.25, type: 'square', gain: 0.05 }); },
  build(l = 1) { notes([262, 330, 392, 523].slice(0, l + 1).map((f) => f * (1 + l * 0.12)), 0.08, { length: 0.22 }); },
  call() { notes([659, 784, 659], 0.09, { length: 0.1, type: 'square', gain: 0.05 }); },
  arcade() { notes([392, 523, 659, 784, 1047, 1319], 0.1, { length: 0.45, gain: 0.2 }); },
  bell() { notes([1175, 880], 0.28, { length: 0.7, type: 'sine', gain: 0.18 }); },
  bid() { tone(700, { to: 940, length: 0.08, type: 'square', gain: 0.05 }); },
  hammer() { notes([150, 120], 0.18, { length: 0.12, to: 60, type: 'square', gain: 0.25 }); },
  flip() { notes([440, 660, 880], 0.06, { length: 0.16 }); },
  win() { notes([523, 659, 784, 1047, 784, 1047, 1319], 0.12, { length: 0.4, gain: 0.2 }); },
  lose() { notes([392, 349, 311, 262], 0.18, { length: 0.4 }); },
};
