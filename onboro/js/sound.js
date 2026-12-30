/**
 * 音。sounds/sounds.json にある名前はその mp3 を、読めなければ合成した仮の音を鳴らす。最初のタップまでは鳴らない。
 * 差し替えるときは、同じ名前の mp3 を置き、BGM ならくり返しの位置（loopStart / loopEnd）も直す。
 * BGM は大きい画面だけが鳴らす（全員のスマホから出ると、叫び声が聞こえないため）。
 */
const Ctx = window.AudioContext || window.webkitAudioContext;
const ctx = Ctx && new Ctx();
const buffers = new Map(), loading = new Set(), played = new Map();
const list = fetch(new URL('../sounds/sounds.json', import.meta.url)).then((r) => r.json()).catch(() => ({}));
const out = ctx?.createGain(), music = ctx?.createGain(), muffle = ctx?.createBiquadFilter(), effects = ctx?.createGain(), duck = ctx?.createGain();
const MUSIC = 2.4, OPEN = 18000; // BGM の大きさ。叫び合う部屋で、iPad のスピーカーから聞こえるように大きくする
if (ctx) {
  // 小さいスピーカーで出ない低音を削って旋律の高さを持ち上げ、割れないように最後で抑える
  const low = ctx.createBiquadFilter(), voice = ctx.createBiquadFilter(), limit = ctx.createDynamicsCompressor();
  Object.assign(low, { type: 'highpass' }).frequency.value = 110;
  Object.assign(voice, { type: 'peaking' }).frequency.value = 2200;
  voice.Q.value = 0.7;
  voice.gain.value = 4;
  muffle.type = 'lowpass';
  muffle.frequency.value = OPEN;
  for (const [key, value] of Object.entries({ threshold: -14, knee: 6, ratio: 12, attack: 0.003, release: 0.18 })) limit[key].value = value;
  const trim = ctx.createGain();
  trim.gain.value = 0.8;
  music.gain.value = MUSIC;
  effects.gain.value = 1.8;
  effects.connect(out);
  music.connect(muffle).connect(low).connect(voice).connect(duck).connect(out);
  out.connect(limit).connect(trim).connect(ctx.destination);
  // 指で触ったとき、Safari は離した側（pointerup）でないと音を許さない
  for (const type of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(type, () => { if (ctx.state !== 'running') ctx.resume(); });
}

export const audible = () => !ctx || ctx.state === 'running';

/** 使う音だけを読む。スマホは少しで足りる。 */
export async function load(names) {
  const files = await list;
  for (const name of names) {
    if (!ctx || !files[name] || loading.has(name)) continue;
    loading.add(name);
    fetch(new URL(`../sounds/${files[name].file}`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
      .then((data) => ctx.decodeAudioData(data)).then((buffer) => buffers.set(name, { buffer, ...files[name] })).catch((e) => console.warn(`音 ${name} を読めません:`, e));
  }
}

function tone(freq, { at = 0, length = 0.18, to = freq, type = 'triangle', gain = 0.2, bus = out } = {}) {
  if (ctx?.state !== 'running') return;
  const t = ctx.currentTime + at, osc = ctx.createOscillator(), env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(env).connect(bus);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

let hiss;
/** 水や蒸気の音。 */
function noise({ at = 0, length = 0.5, from = 1200, to = 400, gain = 0.25 } = {}) {
  if (ctx?.state !== 'running') return;
  if (!hiss) {
    hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain();
  src.buffer = hiss; src.loop = true;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + length);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(gain, t + 0.03);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(env).connect(out);
  src.start(t);
  src.stop(t + length + 0.05);
}

const notes = (list, gap, options) => list.forEach((f, i) => tone(f, { at: i * gap, ...options }));

const SYNTH = {
  alarm() { for (let i = 0; i < 3; i++) tone(440, { at: i * 0.42, to: 720, length: 0.36, type: 'square', gain: 0.09 }); },
  wave() { noise({ length: 1.6, from: 300, to: 1400, gain: 0.6 }); tone(90, { to: 38, length: 0.9, gain: 0.45 }); },
  leak() { tone(700, { to: 160, length: 0.12, type: 'square', gain: 0.1 }); noise({ at: 0.05, length: 0.9, from: 2600, to: 1500, gain: 0.3 }); },
  seal() { tone(200, { to: 620, length: 0.12, type: 'sine', gain: 0.3 }); tone(880, { at: 0.13, length: 0.2 }); },
  bighole() { tone(110, { to: 42, length: 1, type: 'sawtooth', gain: 0.3 }); noise({ length: 1.5, from: 800, to: 2400, gain: 0.5 }); },
  done() { notes([784, 1175], 0.08, { length: 0.16, gain: 0.16 }); },
  miss() { tone(170, { to: 62, length: 0.6, type: 'sawtooth', gain: 0.16 }); tone(181, { to: 70, length: 0.6, type: 'sawtooth', gain: 0.12 }); },
  horn() { for (const f of [147, 185, 220]) tone(f, { to: f * 0.97, length: 0.8, type: 'sawtooth', gain: 0.08 }); },
  zone() { notes([523, 659, 784, 1047], 0.12, { length: 0.3 }); },
  win() { notes([523, 523, 523, 698, 880, 784, 880, 1047], 0.15, { length: 0.4, type: 'square', gain: 0.09 }); },
  sink() { notes([311, 294, 277, 262], 0.42, { length: 0.6, type: 'sawtooth', gain: 0.13 }); tone(262, { at: 1.7, to: 60, length: 2.4, type: 'sawtooth', gain: 0.13 }); },
  click() { tone(900, { to: 300, length: 0.05, type: 'square', gain: 0.07 }); },
  thump() { tone(180, { to: 70, length: 0.12, gain: 0.3 }); },
  tick() { tone(1300, { length: 0.03, type: 'square', gain: 0.04 }); },
  good() { notes([988, 1319], 0.07, { length: 0.14, gain: 0.18 }); },
};

export function play(name) {
  const t = performance.now();
  if (t - (played.get(name) ?? -1e9) < 80) return; // ひとり用では、2つの画面が同時に同じ音を頼む
  played.set(name, t);
  const sound = buffers.get(name);
  if (!sound || ctx.state !== 'running') { SYNTH[name]?.(); return; }
  const src = ctx.createBufferSource();
  src.buffer = sound.buffer;
  src.connect(effects);
  src.start();
  // 効果音のあいだだけ BGM を下げて、聞き分けられるようにする
  const t0 = ctx.currentTime;
  duck.gain.setTargetAtTime(0.4, t0, 0.02);
  duck.gain.setTargetAtTime(1, t0 + Math.min(0.9, sound.buffer.duration * 0.6), 0.15);
}

/* --- BGM --- */

// 仮のBGM: ブンチャッと鳴る低音と、とぼけた旋律。数字は半音、null は休み
const BASS = [0, 7, 0, 7, 5, 12, 5, 12, 7, 14, 7, 14, 0, 7, 0, 7];
const TUNE = [12, null, 15, 19, 17, 15, 12, null, 17, null, 20, 24, 22, 20, 17, null, 19, 17, 15, 14, 19, null, 23, null, 24, 19, 15, 19, 12, null, null, null];
const TEMPO = { 'bgm-lobby': 92, 'bgm-panic': 168 };
// まだ mp3 がない曲は、近い曲で代わりにする
const INSTEAD = { 'bgm-deep': 'bgm-voyage', 'bgm-final': 'bgm-voyage', 'bgm-wave': 'bgm-panic', 'bgm-won': 'bgm-lobby', 'bgm-sunk': 'bgm-lobby' };
const FADE = 0.35;
let now = null, tune = null, timer = null, beat = 0, next = 0;

export const loadBgm = async (names) => { const files = await list; load(names.map((n) => (files[n] ? n : INSTEAD[n] ?? n))); };

/** 曲を替える。wait 秒は無音にして、短い曲（win / sink）に場所をゆずる。 */
export async function bgm(name, wait = 0) {
  if (name === now) return;
  now = name;
  const files = await list;
  if (name !== now || !ctx) return;
  const file = !name || files[name] ? name : INSTEAD[name] ?? name;
  if (file === tune?.file) return; // 代わりの曲が同じなら、頭に戻さず続ける
  clearInterval(timer);
  if (tune?.source) {
    tune.gain.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
    tune.source.stop(ctx.currentTime + FADE * 2);
  }
  tune = name ? { file } : null;
  if (!name) return;
  load([file]);
  const mine = tune, since = performance.now();
  next = 0;
  timer = setInterval(() => {
    if (ctx.state !== 'running' || performance.now() - since < wait * 1000) return;
    if (buffers.has(file)) {
      clearInterval(timer);
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      const { buffer, loopStart = 0, loopEnd = 0 } = buffers.get(file);
      Object.assign(source, { buffer, loop: true, loopStart, loopEnd });
      source.connect(gain).connect(music);
      source.start(0, loopStart);
      Object.assign(mine, { source, gain });
      return;
    }
    if (performance.now() - since < wait * 1000 + 4000 && loading.has(file)) return; // 読み込みを少し待つ
    const step = 30 / (TEMPO[file] ?? 126);
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    for (; next < ctx.currentTime + 0.3; next += step, beat++) {
      const at = next - ctx.currentTime, hz = (n) => 110 * 2 ** ((n - (file === 'bgm-panic' ? -2 : 0)) / 12);
      if (beat % 2 === 0) tone(hz(BASS[(beat / 2) % 16] - 12), { at, length: step * 1.5, type: 'sawtooth', gain: 0.16, bus: music });
      const n = TUNE[beat % 32];
      if (n !== null) tone(hz(n + 12), { at, length: step * 0.9, type: 'square', gain: file === 'bgm-lobby' ? 0.035 : 0.06, bus: music });
    }
  }, 60);
}

/** 水の中で聞こえるように、BGM をこもらせる。 */
export function underwater(on) { muffle?.frequency.setTargetAtTime(on ? 700 : OPEN, ctx.currentTime, 0.4); }

export function mute(on) { if (out) out.gain.value = on ? 0 : 1; }
