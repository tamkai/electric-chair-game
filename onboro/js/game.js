/**
 * おんぼろ潜水艦のルール。通信も画面も知らない。Cloudflare の部屋と、ひとり用（solo）が同じものを使う。
 *
 * handle が操作を、step が時間の経過を受け持つ。時間は「あと何秒」で持つので、止めれば止まる。
 * 指示は読む人にだけ、大波の向きは見張りにだけ渡す。ほかの人には口で伝えるしかない。
 */
import { PAIRS, verb } from './words.js';

export const MIN_PLAYERS = 2, MAX_PLAYERS = 8, MAX_NAME = 8, SURFACE = 3000, PUMP_TAPS = 8;
export const LEVELS = ['ふつう', 'かなりおんぼろ', 'もはや鉄くず'];
/** controls: 1人の装置の数、order: 指示の制限時間（秒）、own: 自分の担当が出る割合、holes: 水漏れの穴の数 */
export const ZONES = [
  { name: '真っ暗な深海', controls: 3, order: 16, own: 0.25, holes: 1, tip: '自分の指示を大声で読む。担当の人が操作する', news: '水漏れは、ふさがるまで指で押さえる' },
  { name: '荒れる海流', controls: 4, order: 14.5, own: 0.15, holes: 2, wave: 20, tip: '大波が来る。向きが分かるのは見張りだけ', news: '全員で、同じほうへスマホを傾ける' },
  { name: 'もうすぐ海面', controls: 4, order: 13, own: 0.1, holes: 2, wave: 24, big: 13, tip: '大穴があく。指が4本いる', news: '手が足りなければ、となりの人の指を借りる' },
];
/** 航海ごとに1枚引く故障。kind があれば、その形の装置をかならず配る。 */
export const TROUBLES = [
  { id: 'flip', name: 'レバーが逆さま', text: 'いちばん上が1、いちばん下が3', kind: 'lever' },
  { id: 'rust', name: 'バルブがさびついた', text: 'いつもの倍、回さないと動かない', kind: 'valve' },
  { id: 'puff', name: 'ポンプが空気もれ', text: '連打が12回いる', kind: 'pump' },
  { id: 'lights', name: '電気がちかちか', text: '何度も停電する。装置の場所を覚えておく' },
  { id: 'holes', name: '船体がすかすか', text: '穴がよくあく。そのかわり、早くふさがる' },
  { id: 'swell', name: '海が大荒れ', text: '最初の区間から大波が来る' },
];
export const BREAK = 12; // 点検の長さ。全員が終われば早めに出る
const DEPART = 1.5, DARK = 7, FLICKER = 2, GRACE = 3, WAVE = 7, WAVE_AFTER = 2, GAP = 0.8, EVENTS = 14;
/** 浸水の増え方。100で沈む。指示の1件ごとの重さは人数で割る。 */
export const COST = { miss: 17, done: 3, leak: 1.6, big: 2.8, wave: 20, sealed: 1, wrong: 4 };
const RISE = 1.15, BOOST = 5; // 浮上の速さ（1秒ごと、指示の成功ごと）

const clean = (text, max) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);
const mix = (list) => {
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
};

export const newRoom = () => ({
  phase: 'LOBBY', // LOBBY → BREAK → PLAY →（BREAK → PLAY ×2）→ RESULT
  players: {},    // id -> { no, name }。no は画面に出してよい番号で、キャラ（1〜8）も決まる
  level: 0,
  voyage: 0,
  game: null,
  usedAt: 0,
});

export const running = (room) => room.phase === 'PLAY' || room.phase === 'BREAK';

/* --- 操作 --- */

/** 届いた操作。全員に知らせる変化があれば true。here は、いまつながっている人の id。 */
export function handle(room, who, type, data, { host, here, min = MIN_PLAYERS }) {
  if (type === 'START') return ['LOBBY', 'RESULT'].includes(room.phase) && (host || who in room.players) && start(room, here, min, host && data.practice === true);
  if (host) return lead(room, type, data);
  if (type === 'JOIN') return join(room, who, data, here);
  if (type === 'PICK') return room.phase === 'LOBBY' && choose(room, who, data.no, here);
  const crew = room.game?.crew[who];
  if (type === 'CHEER') return !!crew && room.phase === 'RESULT' && room.game.result.won && note(room.game, 'cheer', { no: noOf(room, who) });
  if (room.phase === 'BREAK' && crew && type === 'SET') return inspect(room, crew, data, here);
  if (room.phase !== 'PLAY' || !crew) return false;
  if (type === 'SET') return operate(room, who, crew, data);
  if (type === 'HOLD') return hold(crew, data);
  if (type === 'TILT') { crew.tilt = [-1, 0, 1].includes(data.dir) ? data.dir : 0; return !!room.game.wave; }
  if (type === 'SHOUT') return shout(room, who, crew);
  return false;
}

function join(room, who, { name, no: wish }, here) {
  const words = clean(name, MAX_NAME);
  if (!words) return false;
  if (room.players[who]) { room.players[who].name = words; return true; }
  if (here.filter((id) => room.players[id]).length >= MAX_PLAYERS) return false;
  const used = Object.values(room.players).map((p) => p.no);
  let no = 1;
  while (used.includes(no)) no++;
  room.players[who] = { no, name: words }; // 途中参加の人は、次の区間から乗り組む
  if (room.phase === 'LOBBY') choose(room, who, wish, here); // 前に選んだキャラ。先に取られていたら、空いている番号のまま
  return true;
}

/** キャラを選ぶ。つながっている人のキャラは取れない。いない人のものなら、番号を取りかえる。 */
function choose(room, who, no, here) {
  const me = room.players[who];
  if (!me || !Number.isInteger(no) || no < 1 || no > MAX_PLAYERS || no === me.no) return false;
  const [id, other] = Object.entries(room.players).find(([, p]) => p.no === no) ?? [];
  if (other && here.includes(id)) return false;
  if (other) other.no = me.no;
  me.no = no;
  return true;
}

function lead(room, type, data) {
  if (type === 'LEVEL' && ['LOBBY', 'RESULT'].includes(room.phase) && LEVELS[data.level]) { room.level = data.level; return true; }
  if (type === 'RESET' && room.phase !== 'LOBBY') { Object.assign(room, { phase: 'LOBBY', game: null }); return true; }
  return false;
}

function start(room, here, min, practice = false) {
  const ids = Object.keys(room.players).filter((id) => here.includes(id));
  if (ids.length < min || ids.length > MAX_PLAYERS) return false;
  room.players = Object.fromEntries(ids.map((id) => [id, room.players[id]]));
  room.voyage++;
  room.game = { zone: -1, water: 0, progress: 0, seconds: 0, breakLeft: 0, crew: {}, wave: null, next: {}, lastLeak: null, seq: 0, events: [], missed: [], result: null, practice: null, trouble: practice ? null : draw(room), blackout: 0, combo: 0, best: 0 };
  enterZone(room, here);
  if (practice) { room.game.practice = { step: 0, wait: 0, done: [], tries: 0 }; room.phase = 'PLAY'; }
  return true;
}

/** 故障を引く。全部出るまで同じものは出ない。「ふつう」の最初の航海だけは、何もない船で出る。 */
function draw(room) {
  room.trips = (room.trips ?? 0) + 1;
  if (room.trips === 1 && room.level === 0) return null;
  if (!room.deck?.length) room.deck = mix(TROUBLES.map((t) => t.id).filter((id) => id !== room.game?.trouble));
  return room.deck.pop();
}

/** 次の区間。装置を配り直すので、覚えた持ち場はなくなる。 */
function enterZone(room, here) {
  const { game } = room;
  game.zone++;
  const zone = ZONES[game.zone], ids = Object.keys(room.players).filter((id) => here.includes(id)).slice(0, MAX_PLAYERS);
  const hands = deal(ids.length, zone.controls, game.zone > 0, TROUBLES.find((t) => t.id === game.trouble)?.kind);
  const waves = zone.wave ?? (game.trouble === 'swell' ? 24 : null), dark = room.level > 0 || game.trouble === 'lights';
  const old = game.crew;
  game.crew = Object.fromEntries(ids.map((id, i) => [id, {
    controls: hands[i], order: null, gap: between(0, 1.5), leak: null, tilt: 0, checked: [],
    stats: old[id]?.stats ?? { ops: 0, calls: 0, left: 0, held: 0, wet: 0, lost: 0, wrong: 0 },
  }]));
  Object.assign(game, { progress: 0, wave: null, breakLeft: BREAK, next: { leak: 7, wave: waves ? waves * 0.7 : Infinity, big: zone.big ?? Infinity, blackout: dark ? between(9, 15) : Infinity, swap: room.level > 1 ? between(7, 12) : Infinity }, blackout: 0, flicker: 0 });
  room.phase = 'BREAK';
}

/** 装置を配る。twins なら、名前の似た2つが別の人のところに同時に出る。 */
export function deal(people, each, twins, kind) {
  const pairs = mix(Object.entries(PAIRS).flatMap(([kind, list]) => list.map((names) => mix([...names]).map((name) => ({ kind, name })))));
  if (kind) pairs.unshift(...pairs.splice(pairs.findIndex(([c]) => c.kind === kind), 1));
  const pool = twins ? pairs.flat() : [...pairs.map((p) => p[0]), ...pairs.map((p) => p[1])];
  const picked = pool.slice(0, people * each).sort((a, b) => a.kind.localeCompare(b.kind));
  const hands = Array.from({ length: people }, () => []);
  picked.forEach(({ kind, name }, i) => hands[i % people].push({ id: i + 1, kind, name, value: { switch: pick([0, 1]), valve: pick([0, 1]), lever: pick([1, 2, 3]) }[kind] ?? 0 }));
  return hands.map(mix);
}

/** 出航前の点検。自分の装置を全部さわったら「ヨシ！」。値はここで動かしたものが残る。 */
function inspect(room, crew, { id, value }, here) {
  const control = crew.controls.find((c) => c.id === id);
  if (!control) return false;
  if (!['pump', 'rope'].includes(control.kind)) {
    if (!(control.kind === 'lever' ? [1, 2, 3] : [0, 1]).includes(value)) return false;
    control.value = value;
  }
  crew.checked ??= [];
  if (crew.checked.includes(id)) return false;
  crew.checked.push(id);
  if (ready(crew)) note(room.game, 'ready', { no: noOf(room, Object.keys(room.game.crew).find((who) => room.game.crew[who] === crew)) });
  depart(room, here);
  return true;
}

const ready = (crew) => crew.controls.every((c) => crew.checked?.includes(c.id));
/** つながっている全員の点検が済んだら、早めに出る。 */
function depart({ game }, here) {
  const crew = Object.entries(game.crew).filter(([id]) => here.includes(id));
  if (game.breakLeft <= DEPART || !crew.length || !crew.every(([, c]) => ready(c))) return false;
  game.breakLeft = DEPART;
  return true;
}

const tapsFor = (game) => (game.trouble === 'puff' ? 12 : PUMP_TAPS);

/**
 * 指示の出ていない装置を動かしたら、少しだけ浸水する。だれも叫ばずに全部さわり続けるのが、いちばん強くならないように。
 * 終わったばかりの装置の押しすぎ、手探りの停電中、手がふさがる穴と大波のあいだは数えない。
 */
function wrong(room, who, crew, control) {
  const { game } = room, t = game.seconds;
  if (game.practice || game.blackout > 0 || t < (game.litAt ?? -9) + 1 || game.wave || crew.leak || t < (control.usedAt ?? -GRACE) + GRACE) return false;
  control.usedAt = t;
  game.water += COST.wrong / Math.max(2, Object.keys(game.crew).length);
  crew.stats.wrong = (crew.stats.wrong ?? 0) + 1;
  return note(game, 'wrong', { no: noOf(room, who), control: control.id });
}

function operate(room, who, crew, { id, value }) {
  const control = crew.controls.find((c) => c.id === id);
  if (!control) return false;
  const once = ['pump', 'rope'].includes(control.kind);
  if (!once) {
    if (!(control.kind === 'lever' ? [1, 2, 3] : [0, 1]).includes(value)) return false;
    control.value = value;
  }
  const { practice } = room.game;
  if (practice?.step === 0 && !practice.done.includes(who)) { practice.done.push(who); return true; }
  const [reader, order] = Object.entries(room.game.crew).map(([rid, c]) => [rid, c.order]).find(([, o]) => o?.control === id) ?? [];
  if (!order) return wrong(room, who, crew, control);
  if ((control.kind === 'pump' && ++order.taps < tapsFor(room.game)) || (!once && order.to !== value)) return false;
  finish(room, reader, true);
  return true;
}

function hold(crew, { count }) {
  if (!crew.leak || !Number.isInteger(count)) return false;
  const held = Math.max(0, Math.min(crew.leak.holes.length, count));
  if (held === crew.leak.held) return false;
  crew.leak.held = held;
  return true;
}

/** 声の代わり。ひとり用で、CPUに指示を伝えるのに使う。 */
function shout(room, who, crew) {
  const { wave } = room.game;
  if (wave?.lookout === who && !wave.shouted) return wave.shouted = true;
  if (!wave && crew.order && !crew.order.shouted) return crew.order.shouted = true;
  return false;
}

/* --- 時間 --- */

/** dt 秒進める。すぐ知らせたい変化があれば true。 */
export function step(room, dt, here) {
  if (!running(room)) return false;
  const { game } = room;
  if (game.practice) return practise(room, dt, here);
  if (room.phase === 'BREAK') {
    if ((game.breakLeft -= dt) > 0) return depart(room, here); // まだの人が抜けたときも、ここで早まる
    room.phase = 'PLAY';
    return true;
  }
  const seq = game.seq, before = Object.values(game.crew).map((c) => c.order?.id).join(), n = Object.keys(game.crew).length;
  game.seconds += dt;
  game.progress += RISE * dt;
  if (game.blackout > 0 && (game.blackout -= dt) <= 0) { game.litAt = game.seconds; note(game, 'light'); }
  leaks(room, dt, here);
  if (game.wave) wave(room, dt, here);
  else { orders(room, dt, here); hazards(room, dt, here, n); }
  game.water = Math.max(0, game.water);
  if (game.water >= 100) return end(room, false);
  if (game.progress >= 100) {
    if (game.zone === ZONES.length - 1) return end(room, true);
    game.water = Math.max(0, game.water - 12); // 区間の境目で、ひと息ついて水をかき出す
    enterZone(room, here);
    note(game, 'zone');
    return true;
  }
  return seq !== game.seq || before !== Object.values(game.crew).map((c) => c.order?.id).join();
}

const limitOf = (room) => ZONES[room.game.zone].order * [1, 0.75, 0.62][room.level];

function orders(room, dt, here) {
  const { crew } = room.game;
  for (const [id, c] of Object.entries(crew)) {
    const on = here.includes(id);
    if (c.order) {
      // 読む人か担当の人が切れたら、なかったことにする
      if (!on || !here.includes(c.order.owner)) { c.order = null; c.gap = GAP; } else if ((c.order.left -= dt) <= 0) finish(room, id, false);
    } else if (on && (c.gap -= dt) <= 0) c.order = newOrder(room, id, here);
  }
}

function newOrder(room, reader, here) {
  const { game } = room, zone = ZONES[game.zone];
  const busy = new Set(Object.values(game.crew).map((c) => c.order?.control));
  const all = Object.entries(game.crew).filter(([id]) => here.includes(id)).flatMap(([owner, c]) => c.controls.filter((k) => !busy.has(k.id)).map((control) => ({ owner, control, weight: c.leak ? 2 : 1 })));
  const others = all.filter((o) => o.owner !== reader), own = all.filter((o) => o.owner === reader);
  const list = own.length && (!others.length || Math.random() < zone.own) ? own : others;
  if (!list.length) return null;
  // 穴を押さえている人の装置は2倍出やすい。となりの人が手を伸ばす場面を作るため
  const { owner, control } = pick(list.flatMap((o) => Array(o.weight).fill(o)));
  return orderFor(room, owner, control);
}

function orderFor(room, owner, control) {
  const { game } = room;
  const to = control.kind === 'lever' ? pick([1, 2, 3].filter((v) => v !== control.value)) : ['switch', 'valve'].includes(control.kind) ? 1 - control.value : 1;
  const total = limitOf(room);
  return { id: ++game.seq, owner, control: control.id, kind: control.kind, name: control.name, to, taps: 0, left: total, total, shouted: false };
}

function finish(room, reader, ok) {
  const { game } = room, c = game.crew[reader], { order } = c, n = Math.max(2, Object.keys(game.crew).length), owner = game.crew[order.owner], control = owner.controls.find((k) => k.id === order.control);
  control.usedAt = game.seconds;
  if (ok) {
    game.water = Math.max(0, game.water - COST.done / n);
    game.progress += BOOST / n;
    c.stats.calls++;
    owner.stats.ops++;
    if (!game.practice) game.best = Math.max(game.best ?? 0, game.combo = (game.combo ?? 0) + 1);
  } else {
    game.water += COST.miss / n;
    c.stats.lost++;
    owner.stats.left++;
    game.missed.push({ name: order.name, verb: verb(order.kind, order.to), owner: noOf(room, order.owner), reader: noOf(room, reader) });
  }
  if (ok && game.practice) game.practice.done.push(reader);
  note(game, ok ? 'done' : 'miss', { no: noOf(room, order.owner), reader: noOf(room, reader), name: order.name, control: order.control, combo: game.combo });
  if (!ok) game.combo = 0;
  c.order = null;
  c.gap = GAP;
}

function hazards(room, dt, here, n) {
  const { game } = room, zone = ZONES[game.zone], dry = Object.keys(game.crew).filter((id) => here.includes(id) && !game.crew[id].leak);
  for (const key of Object.keys(game.next)) if (game.next[key] !== null) game.next[key] -= dt;
  if (game.flicker > 0) { if ((game.flicker -= dt) <= 0) { game.blackout = DARK; note(game, 'dark'); } return; }
  if (game.next.big <= 0 && dry.length) { game.next.big = 28; spring(room, pick(dry), 4); return; }
  if (game.next.wave <= 0) {
    game.next.wave = zone.wave ?? 24;
    const ids = Object.keys(game.crew).filter((id) => here.includes(id));
    if (!ids.length) return;
    game.wave = { dir: pick([-1, 1]), left: WAVE, lookout: pick(ids), after: 0, wet: [], shouted: false };
    note(game, 'alarm', { no: noOf(room, game.wave.lookout) });
    return;
  }
  if (game.next.blackout <= 0) {
    game.next.blackout = game.trouble === 'lights' ? 15 : 26;
    game.flicker = FLICKER; // 前ぶれ。手元の名札を見直す時間
    note(game, 'flicker');
    return;
  }
  if (game.next.swap <= 0) { game.next.swap = 16; swap(room, here); }
  if (game.next.leak <= 0 && dry.length) {
    game.next.leak = (game.trouble === 'holes' ? 0.6 : 1) * (22 / Math.sqrt(n)) * between(0.8, 1.2);
    const id = pick(dry.length > 1 ? dry.filter((d) => d !== game.lastLeak) : dry);
    game.lastLeak = id;
    spring(room, id, zone.holes);
  }
}

/** 名札が、同じ人の2つの装置で入れ替わる。指示が出ている装置は外す。 */
function swap(room, here) {
  const { game } = room, busy = new Set(Object.values(game.crew).map((c) => c.order?.control));
  const free = Object.entries(game.crew).filter(([id]) => here.includes(id)).map(([id, c]) => [id, c.controls.filter((k) => !busy.has(k.id))]).filter(([, list]) => list.length > 1);
  if (!free.length) return;
  const [id, list] = pick(free), [a, b] = mix(list);
  for (const c of [a, b]) c.was ??= c.name;
  [a.name, b.name] = [b.name, a.name];
  for (const c of [a, b]) c.moved = c.name !== c.was; // 元の名札に戻ったら、傾きも直る
  note(game, 'swap', { no: noOf(room, id), controls: [a.id, b.id] });
}

const SPOTS = [[0.2, 0.2], [0.8, 0.22], [0.22, 0.78], [0.78, 0.8]];
/** 穴の場所。画面の四すみに分け、2本なら片手で届きにくい斜めにする。 */
function spring(room, id, count) {
  const { game } = room, turn = pick([0, 1]);
  const spots = count === 4 ? SPOTS : count === 2 ? [SPOTS[turn], SPOTS[3 - turn]] : [pick(SPOTS)];
  game.crew[id].leak = { id: ++game.seq, big: count === 4, holes: spots.map(([x, y]) => [x + between(-0.05, 0.05), y + between(-0.05, 0.05)]), held: 0, done: 0, need: count === 4 || game.trouble === 'holes' ? 3 : 5 };
  note(game, count === 4 ? 'bighole' : 'leak', { no: noOf(room, id) });
}

function leaks(room, dt, here) {
  const { game } = room;
  for (const [id, c] of Object.entries(game.crew)) {
    const { leak } = c;
    if (!leak) continue;
    if (!here.includes(id)) { c.leak = null; continue; }
    const open = 1 - leak.held / leak.holes.length;
    game.water += (leak.big ? COST.big : COST.leak) * open * dt;
    if (open > 0) { leak.done = Math.max(0, leak.done - dt * 1.5); continue; }
    leak.done += dt;
    c.stats.held += dt;
    if (leak.done < leak.need) continue;
    c.leak = null;
    game.water -= COST.sealed;
    note(game, 'seal', { no: noOf(room, id), big: leak.big });
  }
}

function wave(room, dt, here) {
  const { game } = room, w = game.wave;
  if (w.after > 0) { if ((w.after -= dt) <= 0) { game.wave = null; game.seq++; } return; }
  if ((w.left -= dt) > 0) return;
  const ids = Object.keys(game.crew).filter((id) => here.includes(id));
  w.wet = ids.filter((id) => game.crew[id].tilt !== w.dir);
  for (const id of w.wet) game.crew[id].stats.wet++;
  game.water += COST.wave * (w.wet.length / Math.max(1, ids.length));
  w.after = WAVE_AFTER;
  note(game, 'wave', { dir: w.dir, wet: w.wet.map((id) => noOf(room, id)) });
}

function note(game, type, data = {}) {
  game.events.push({ seq: ++game.seq, type, ...data });
  if (game.events.length > EVENTS) game.events.shift();
  return true;
}

/* --- 練習航海 --- */

/** 操作を1つずつ、全員ができるまで待つ。時間切れも沈没もなく、終わるとロビーに戻る。 */
export const LESSONS = [
  { name: 'さわる', title: 'スマホの装置を、どれか1つ動かす', text: '名前も声に出して読んでみる' },
  { name: '伝える', title: 'スマホに出た指示を、大声で読む', text: 'それは、ほかの人の装置。呼ばれた人が動かす' },
  { name: 'ふさぐ', title: '穴があいた！ 指で押さえ続ける', text: '輪がいっぱいになるまで離さない' },
  { name: '傾ける', title: '見張りの声を聞いて、全員で傾ける', text: '大波の向きが分かるのは、見張りだけ' },
  { name: '出航', title: 'これで準備よし！', text: '本番では、これが全部いっぺんに来る' },
];
const READ = 3, READY = 6, SWELL = 12, TRIES = 3; // 説明を読む時間、最後の画面、大波までの時間、大波の回数の上限

function practise(room, dt, here) {
  const { game } = room, p = game.practice, seq = game.seq, held = p.done.length;
  const ids = Object.keys(game.crew).filter((id) => here.includes(id)), left = ids.filter((id) => !p.done.includes(id));
  if (!ids.length) return false;
  if (p.wait > 0) {
    if ((p.wait -= dt) > 0) return false;
    if (p.step === LESSONS.length - 1) { Object.assign(room, { phase: 'LOBBY', game: null, practiced: true }); return true; }
    if (p.step === 2) for (const id of ids) spring(room, id, 1);
    return true;
  }
  if (p.step === 1) {
    // となりの人の装置を1つずつ。全員が1回読み、1回呼ばれる
    for (const id of left) {
      const c = game.crew[id];
      if (c.order && here.includes(c.order.owner)) continue;
      const owner = ids[(ids.indexOf(id) + 1) % ids.length];
      c.order = orderFor(room, owner, pick(game.crew[owner].controls));
    }
  }
  if (p.step === 2) {
    leaks(room, dt, here);
    game.water = Math.max(0, Math.min(25, game.water));
    p.done = ids.filter((id) => !game.crew[id].leak);
  }
  if (p.step === 3) swell(room, dt, here, ids);
  if (ids.every((id) => p.done.includes(id))) {
    for (const c of Object.values(game.crew)) Object.assign(c, { order: null, leak: null, tilt: 0 });
    Object.assign(p, { step: p.step + 1, done: [], wait: p.step === LESSONS.length - 2 ? READY : READ });
    game.water = 0;
    return note(game, 'lesson');
  }
  return seq !== game.seq || held !== p.done.length;
}

/** 練習の大波。全員そろったら早めに来る。そろわなければ、見張りを替えてもう一度。 */
function swell(room, dt, here, ids) {
  const { game } = room, p = game.practice;
  if (!game.wave) {
    game.wave = { dir: pick([-1, 1]), left: SWELL, total: SWELL, lookout: ids[p.tries % ids.length], after: 0, wet: [], shouted: false };
    p.tries++;
    note(game, 'alarm', { no: noOf(room, game.wave.lookout) });
    return;
  }
  const w = game.wave;
  if (!w.after && ids.every((id) => game.crew[id].tilt === w.dir)) w.left = Math.min(w.left, 1.5);
  wave(room, dt, here);
  game.water = Math.min(25, game.water);
  if (!game.wave && (!w.wet.length || p.tries >= TRIES)) p.done = ids;
}

/* --- 結果 --- */

const TITLES = [
  ['left', '放置王', (v) => `担当の指示を${v}回ほったらかし`, 2],
  ['held', '人間ばんそうこう', (v) => `穴を${Math.round(v)}秒押さえた`, 3],
  ['wet', 'ずぶぬれ係', (v) => `大波を${v}回かぶった`, 1],
  ['wrong', 'いじりたがり', (v) => `たのまれていない装置を${v}回さわった`, 3],
  ['ops', '腕利き機関士', (v) => `装置を${v}回さばいた`, 1],
  ['calls', '叫び隊長', (v) => `${v}回の指示を届けた`, 1],
];

function end(room, won) {
  const { game } = room, crew = Object.entries(game.crew), titles = {};
  for (const [key, title, text, least] of TITLES) {
    const best = crew.filter(([id, c]) => !titles[id] && c.stats[key] >= least).sort((a, b) => b[1].stats[key] - a[1].stats[key])[0];
    if (best) titles[best[0]] = { title, text: text(best[1].stats[key]) };
  }
  for (const [id, c] of crew) titles[id] ??= c.stats.ops + c.stats.calls ? { title: '沈着冷静', text: `装置${c.stats.ops}回、伝達${c.stats.calls}回` } : { title: '船の置物', text: '見守ることに徹した' };
  const total = (key) => crew.reduce((sum, [, c]) => sum + c.stats[key], 0);
  game.result = {
    won, depth: won ? 0 : depthOf(game), seconds: Math.round(game.seconds), done: total('calls'), missed: game.missed.length, combo: game.best ?? 0,
    blame: game.missed.slice(-3).reverse(), // 沈む直前の放置ほど、もめて楽しい
    titles: crew.map(([id]) => ({ no: noOf(room, id), ...titles[id] })),
  };
  room.phase = 'RESULT';
  game.wave = null;
  game.blackout = game.flicker = 0;
  note(game, won ? 'win' : 'sink');
  return true;
}

const depthOf = (game) => Math.round(SURFACE * (1 - (game.zone + Math.min(1, game.progress / 100)) / ZONES.length));
const noOf = (room, id) => room.players[id]?.no ?? null;

/* --- 見せる状態 --- */

/** その人に見せる状態。接続用の id は誰にも渡さない。 */
export function viewFor(room, who, { here }) {
  const { phase, players, game, level, voyage } = room, me = players[who], crew = game?.crew[who], w = game?.wave;
  return {
    phase, level, voyage, practiced: !!room.practiced,
    players: Object.entries(players).map(([id, p]) => {
      const c = game?.crew[id];
      return {
        no: p.no, name: p.name, online: here.includes(id), aboard: !!c,
        leak: c?.leak ? { big: c.leak.big, holes: c.leak.holes.length, held: c.leak.held } : null,
        tilt: w && c ? c.tilt : 0, ready: phase === 'BREAK' && !!c && ready(c),
      };
    }),
    me: me ? { no: me.no, name: me.name, aboard: !!crew } : null,
    game: game && {
      zone: game.zone, progress: Math.min(100, game.progress), water: game.water, depth: depthOf(game), breakLeft: Math.max(0, game.breakLeft),
      events: game.events, result: game.result, trouble: game.trouble ?? null, dark: game.blackout > 0, flicker: game.flicker > 0, combo: game.combo ?? 0,
      practice: game.practice && { step: game.practice.step, reading: game.practice.wait > 0, left: Object.keys(game.crew).filter((id) => here.includes(id) && !game.practice.done.includes(id)).map((id) => noOf(room, id)) },
      wave: w && { left: Math.max(0, w.left), total: w.total ?? WAVE, lookout: noOf(room, w.lookout), dir: w.after || w.lookout === who || w.shouted ? w.dir : null, hit: w.after > 0, wet: w.wet.map((id) => noOf(room, id)) },
      // 声（ひとり用だけが使う）
      shouts: Object.entries(game.crew).filter(([, c]) => c.order?.shouted).map(([id, c]) => ({ id: c.order.id, no: noOf(room, id), text: `${c.order.name}を${verb(c.order.kind, c.order.to)}` })),
      mine: crew ? {
        controls: crew.controls, checked: crew.checked ?? [],
        order: crew.order && { id: crew.order.id, name: crew.order.name, verb: verb(crew.order.kind, crew.order.to), left: crew.order.left, total: crew.order.total, shouted: crew.order.shouted, at: game.blackout > 0 ? noOf(room, crew.order.owner) : null },
        leak: crew.leak,
      } : null,
    },
  };
}
