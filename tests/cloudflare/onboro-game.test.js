import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BREAK, COST, MAX_PLAYERS, PUMP_TAPS, TROUBLES, ZONES, deal, handle, newRoom, step, viewFor } from '../../onboro/js/game.js';

/** 出航して、装置が動き出したところまで進めた船。 */
function sail(n = 3) {
  const room = newRoom(), ids = Array.from({ length: n }, (_, i) => `P-${i + 1}`);
  const send = (id, type, data = {}, here = ids) => handle(room, id, type, data, { host: id.startsWith('HOST-'), here });
  ids.forEach((id) => send(id, 'JOIN', { name: id }));
  send('HOST-1', 'START');
  while (room.phase === 'BREAK') step(room, 0.5, ids);
  const { game } = room;
  Object.assign(game.next, { leak: 1e9, wave: 1e9, big: 1e9 });
  return { room, ids, send, game, go: (s, here = ids) => { for (let i = 0; i < s * 10; i++) step(room, 0.1, here); } };
}
const doIt = ({ game, send }, reader) => {
  const o = game.crew[reader].order;
  for (let i = 0; i < (o.kind === 'pump' ? PUMP_TAPS : 1); i++) send(o.owner, 'SET', { id: o.control, value: o.to });
  return o;
};

test('装置は人数ぶん重ならずに配り、似た名前の片割れも足りる', () => {
  for (const twins of [false, true]) {
    const names = deal(MAX_PLAYERS, 4, twins).flat().map((c) => c.name);
    assert.equal(names.length, 32);
    assert.equal(new Set(names).size, 32);
  }
});

test('1人では出航できず、9人目は乗れない', () => {
  const room = newRoom(), here = [];
  const send = (id, type, data = {}) => handle(room, id, type, data, { host: false, here });
  for (let i = 1; i <= 9; i++) {
    here.push(`P-${i}`);
    assert.equal(send(`P-${i}`, 'JOIN', { name: `${i}` }), i <= 8);
    if (i === 1) assert.equal(send('P-1', 'START'), false);
  }
});

test('指示は読む人にだけ届き、担当の人が操作すると成功になる', () => {
  const ship = sail(), { room, ids, game, send, go } = ship;
  go(2);
  const o = game.crew['P-1'].order;
  assert.equal(viewFor(room, 'P-1', { here: ids }).game.mine.order.name, o.name);
  assert.ok(!JSON.stringify(viewFor(room, 'HOST-1', { here: ids })).includes(o.name));
  const wrong = ids.find((id) => id !== o.owner);
  assert.equal(send(wrong, 'SET', { id: o.control, value: o.to }), false);
  assert.equal(game.crew['P-1'].order, o);
  game.water = 50;
  doIt(ship, 'P-1');
  assert.equal(game.crew['P-1'].order, null);
  assert.equal(game.crew[o.owner].stats.ops, 1);
  assert.equal(game.water, 50 - COST.done / 3);
});

test('放っておくと浸水して沈み、だれの担当だったかが残る', () => {
  const { room, go } = sail();
  go(400);
  assert.equal(room.phase, 'RESULT');
  const { result } = room.game;
  assert.equal(result.won, false);
  assert.equal(result.blame.length, 3);
  assert.ok(result.blame.every((b) => b.name && b.owner && b.reader));
  assert.equal(result.titles.length, 3);
});

test('穴は全部を同時に押さえ続けるとふさがる。離すと戻る', () => {
  const { game, send, go } = sail();
  game.next.leak = 0;
  go(0.1);
  const [id, crew] = Object.entries(game.crew).find(([, c]) => c.leak);
  const { need, holes } = crew.leak;
  send(id, 'HOLD', { count: holes.length });
  go(need - 1);
  const { done } = crew.leak;
  send(id, 'HOLD', { count: 0 });
  go(1);
  assert.ok(crew.leak.done < done);
  send(id, 'HOLD', { count: 99 });
  go(need + 1);
  assert.equal(crew.leak, null);
});

test('大波の向きは見張りだけが知り、傾けなかった人の割合だけ浸水する。その間、指示の時間は止まる', () => {
  const { room, ids, game, send, go } = sail(4);
  go(2);
  game.next.wave = 0;
  go(0.1);
  const w = game.wave, { left } = game.crew['P-1'].order;
  for (const id of [...ids, 'HOST-1']) assert.equal(viewFor(room, id, { here: ids }).game.wave.dir, id === w.lookout ? w.dir : null);
  for (const id of ids) send(id, 'TILT', { dir: id === 'P-4' ? -w.dir : w.dir });
  const { water } = game;
  go(7.2);
  assert.deepEqual(w.wet, ['P-4']);
  assert.ok(Math.abs(game.water - water - COST.wave / 4) < 1e-9);
  assert.equal(game.crew['P-1'].order.left, left);
  go(3);
  assert.equal(game.wave, null);
});

test('切れた人の担当だった指示は、放置に数えない', () => {
  const { game, go, ids } = sail();
  go(2);
  go(60, [ids[0]]);
  const others = game.missed.filter((m) => m.owner !== 1 || m.reader !== 1);
  assert.equal(others.length, 0);
});

test('3つの区間を抜けると海面に出る。区間ごとに持ち場が変わり、途中参加の人も乗り組む', () => {
  const ship = sail(2), { room, ids, send, game } = ship;
  const names = game.crew['P-1'].controls.map((c) => c.name).join();
  ids.push('P-3');
  send('P-3', 'JOIN', { name: 'おくれて' });
  assert.equal(viewFor(room, 'P-3', { here: ids }).me.aboard, false);
  for (let i = 0; i < 6000 && room.phase !== 'RESULT'; i++) {
    step(room, 0.1, ids);
    if (room.phase !== 'PLAY') continue;
    Object.assign(game.next, { leak: 1e9, wave: 1e9, big: 1e9 });
    for (const id of Object.keys(game.crew)) if (game.crew[id].order) doIt(ship, id);
  }
  assert.equal(game.result?.won, true);
  assert.equal(game.zone, ZONES.length - 1);
  assert.ok('P-3' in game.crew);
  assert.notEqual(game.crew['P-1'].controls.map((c) => c.name).join(), names);
});

test('キャラは出航前に選べる。使っている人がいれば取れず、いない人のものなら取りかえる', () => {
  const room = newRoom(), all = ['P-1', 'P-2', 'P-3'];
  const send = (id, type, data = {}, here = all) => handle(room, id, type, data, { host: false, here });
  const nos = () => all.map((id) => room.players[id]?.no);
  send('P-1', 'JOIN', { name: 'あ', no: 6 });
  send('P-2', 'JOIN', { name: 'い', no: 6 });
  send('P-3', 'JOIN', { name: 'う' });
  assert.deepEqual(nos(), [6, 1, 2]);
  assert.equal(send('P-2', 'PICK', { no: 6 }), false);
  for (const no of [0, 9, 1.5, '3', undefined]) assert.equal(send('P-2', 'PICK', { no }), false);
  assert.equal(send('P-2', 'PICK', { no: 8 }), true);
  assert.equal(send('P-3', 'PICK', { no: 6 }, ['P-2', 'P-3']), true);
  assert.deepEqual(nos(), [2, 8, 6]);
  send('P-1', 'START');
  assert.equal(send('P-1', 'PICK', { no: 4 }), false);
});

test('練習は、できるまで待ち、1つずつ進んでロビーに戻る。沈まない', () => {
  const room = newRoom(), ids = ['P-1', 'P-2', 'P-3'];
  const send = (id, type, data = {}) => handle(room, id, type, data, { host: id.startsWith('HOST-'), here: ids });
  const go = (s) => { for (let i = 0; i < s * 10; i++) step(room, 0.1, ids); };
  ids.forEach((id) => send(id, 'JOIN', { name: id }));
  send('HOST-1', 'START', { practice: true });
  const { game } = room, at = () => game.practice.step;
  go(60);
  assert.equal(at(), 0); // だれも触らなければ、進まない
  for (const id of ids) send(id, 'SET', { id: game.crew[id].controls[0].id, value: 1 });
  go(60);
  assert.equal(at(), 1);
  const owners = ids.map((id) => game.crew[id].order.owner);
  assert.ok(ids.every((id, i) => owners[i] !== id) && new Set(owners).size === 3);
  assert.equal(viewFor(room, 'HOST-1', { here: ids }).game.practice.left.length, 3);
  for (const id of ids) doIt({ game, send }, id);
  go(60);
  assert.equal(at(), 2);
  assert.ok(game.water <= 25);
  for (const id of ids) send(id, 'HOLD', { count: 1 });
  go(9);
  assert.equal(at(), 3);
  const first = game.wave.lookout;
  while (game.wave?.lookout === first) go(0.1);
  go(0.5);
  assert.notEqual(game.wave.lookout, first); // だれも傾けないと、見張りを替えてもう一度
  for (const id of ids) send(id, 'TILT', { dir: game.wave.dir });
  go(5);
  assert.equal(at(), 4);
  go(7);
  assert.equal(room.phase, 'LOBBY');
  assert.equal(viewFor(room, 'P-1', { here: ids }).practiced, true);
  assert.equal(send('P-1', 'START', { practice: true }), true); // スマホからは本番だけ
  assert.equal(room.game.practice, null);
});

test('練習中に担当の人が抜けても、ほかの人の装置に替わって進める', () => {
  const room = newRoom(), all = ['P-1', 'P-2', 'P-3'];
  const send = (id, type, data = {}, here = all) => handle(room, id, type, data, { host: id.startsWith('HOST-'), here });
  all.forEach((id) => send(id, 'JOIN', { name: id }));
  send('HOST-1', 'START', { practice: true });
  const { game } = room;
  for (const id of all) send(id, 'SET', { id: game.crew[id].controls[0].id, value: 1 });
  for (let i = 0; i < 40; i++) step(room, 0.1, all);
  const rest = ['P-1', 'P-3'];
  for (let i = 0; i < 5; i++) step(room, 0.1, rest);
  for (const id of rest) { assert.ok(rest.includes(game.crew[id].order.owner)); doIt({ game, send }, id); }
  step(room, 0.1, rest);
  assert.equal(game.practice.step, 2);
});

/** 出航の直前、点検をしている船。 */
function dock(level = 0, trips = 0) {
  const room = newRoom(), ids = ['P-1', 'P-2', 'P-3'];
  const send = (id, type, data = {}, here = ids) => handle(room, id, type, data, { host: id.startsWith('HOST-'), here });
  ids.forEach((id) => send(id, 'JOIN', { name: id }));
  Object.assign(room, { level, trips });
  send('HOST-1', 'START');
  const check = (id, here) => { for (const c of room.game.crew[id].controls) send(id, 'SET', { id: c.id, value: 1 }, here); };
  return { room, ids, send, check, game: room.game };
}

test('点検で全員が自分の装置を全部さわると、早めに出航する。抜けた人は待たない', () => {
  const { room, ids, send, check, game } = dock();
  const [first] = game.crew['P-1'].controls;
  assert.equal(send('P-2', 'SET', { id: first.id, value: 1 }), false); // ほかの人の装置は点検できない
  check('P-1');
  assert.deepEqual(viewFor(room, 'P-1', { here: ids }).players.map((p) => p.ready), [true, false, false]);
  assert.equal(viewFor(room, 'P-1', { here: ids }).game.mine.checked.length, 3);
  check('P-2');
  step(room, 0.1, ids);
  assert.ok(game.breakLeft > 10);
  step(room, 0.1, ['P-1', 'P-2']); // まだの P-3 が抜けた
  assert.ok(game.breakLeft <= 1.5);
  for (let i = 0; i < 16; i++) step(room, 0.1, ['P-1', 'P-2']);
  assert.equal(room.phase, 'PLAY');
  assert.equal(game.crew['P-1'].order?.taps ?? 0, 0);
});

test('点検しなくても、時間が来れば出航する', () => {
  const { room, ids } = dock();
  for (let i = 0; i < BREAK * 10 + 2; i++) step(room, 0.1, ids);
  assert.equal(room.phase, 'PLAY');
});

test('故障は「ふつう」の最初の航海だけ出ない。全部出るまで重ならず、対象の装置が必ずある', () => {
  assert.equal(dock().game.trouble, null);
  assert.ok(dock(1).game.trouble);
  const { room, send } = dock(0, 1), drawn = [room.game.trouble];
  while (drawn.length < TROUBLES.length) { send('HOST-1', 'RESET'); send('HOST-1', 'START'); drawn.push(room.game.trouble); }
  assert.equal(new Set(drawn).size, TROUBLES.length);
  for (const { kind } of TROUBLES.filter((t) => t.kind)) for (let i = 0; i < 30; i++) for (const twins of [false, true]) assert.ok(deal(2, 3, twins, kind).flat().some((c) => c.kind === kind));
});

test('停電は「かなりおんぼろ」から、名札の入れ替わりは「もはや鉄くず」だけ', () => {
  for (const level of [0, 1, 2]) {
    const { room, ids, game } = dock(level), types = new Set();
    room.game.trouble = null;
    while (room.phase === 'BREAK') step(room, 0.1, ids);
    for (let i = 0; i < 250; i++) { Object.assign(game, { water: 0, progress: 0 }); Object.assign(game.next, { leak: 1e9, wave: 1e9, big: 1e9 }); step(room, 0.1, ids); game.events.forEach((e) => types.add(e.type)); }
    assert.deepEqual([types.has('dark'), types.has('light'), types.has('swap')], [level > 0, level > 0, level > 1], `ランク${level}`);
  }
});

test('名札は同じ人の中で入れ替わり、指示が出ている装置は変わらない', () => {
  const { game, go, room, ids } = sail(2);
  go(2);
  const names = () => Object.values(game.crew).map((c) => c.controls.map((k) => k.name));
  const before = names(), { order } = game.crew['P-1'];
  game.next.swap = 0;
  go(0.1);
  const after = names(), { controls } = game.events.find((e) => e.type === 'swap');
  assert.notDeepEqual(after, before);
  assert.deepEqual(after.map((l) => [...l].sort()), before.map((l) => [...l].sort()));
  assert.ok(!controls.includes(order.control));
  const moved = ids.flatMap((id) => viewFor(room, id, { here: ids }).game.mine.controls).filter((c) => c.moved).map((c) => c.id);
  assert.deepEqual(moved.sort(), [...controls].sort());
});

test('だれの装置かは、停電のあいだだけ、読む人にだけ出る', () => {
  const { room, ids, game, go } = sail();
  const at = (id) => viewFor(room, id, { here: ids }).game.mine?.order?.at;
  go(2);
  assert.equal(at('P-1'), null);
  game.blackout = 1;
  assert.equal(at('P-1'), room.players[game.crew['P-1'].order.owner].no);
  assert.ok(!JSON.stringify(viewFor(room, 'HOST-1', { here: ids })).includes('"at"'));
  go(1.2);
  assert.equal(at('P-1') ?? null, null);
});

test('続けて伝わるとコンボが伸び、放置すると途切れる。最大は成績に残る', () => {
  const ship = sail(2), { game, go, room } = ship;
  for (let i = 0; i < 4; i++) { go(2); doIt(ship, 'P-1'); }
  assert.equal(game.combo, 4);
  game.crew['P-1'].order = null;
  go(40);
  assert.equal(game.combo, 0);
  assert.equal(game.events.find((e) => e.type === 'miss')?.combo ?? 4, 4);
  go(400);
  assert.equal(room.game.result.combo, 4);
});

test('たのまれていない装置を動かすと少し浸水する。続けて押しても1回、終わった直後や停電、大波、穴のあいだは数えない', () => {
  const ship = sail(4), { game, send, go } = ship, crew = game.crew['P-1'];
  const idle = () => crew.controls.find((c) => !Object.values(game.crew).some((x) => x.order?.control === c.id));
  const touch = () => { const c = idle(), before = game.water; c.usedAt = -9; send('P-1', 'SET', { id: c.id, value: 1 }); return game.water - before; };
  for (const c of Object.values(game.crew)) c.gap = 1e9;
  assert.equal(touch(), COST.wrong / 4);
  const { water } = game;
  for (let i = 0; i < 5; i++) send('P-1', 'SET', { id: idle().id, value: 1 });
  assert.equal(game.water, water);
  assert.equal(game.events.at(-1).type, 'wrong');
  for (const [key, value] of [['blackout', 1], ['wave', { left: 5 }]]) { game[key] = value; assert.equal(touch(), 0, key); game[key] = null; }
  crew.leak = { holes: [[0, 0]], held: 0 };
  assert.equal(touch(), 0);
  crew.leak = null;
  const other = Object.values(game.crew)[1];
  other.gap = 0;
  go(0.2);
  const o = doIt(ship, 'P-2'), after = game.water;
  send(o.owner, 'SET', { id: o.control, value: 1 });
  assert.equal(game.water, after);
});

test('だれも叫ばずに全部さわり続けても、海面には出られない', () => {
  const { room, ids, send, game } = sail(3);
  Object.assign(game.next, { leak: 1e9, wave: 1e9, big: 1e9 });
  for (let i = 0; i < 6000 && room.phase !== 'RESULT'; i++) {
    step(room, 0.1, ids);
    if (room.phase !== 'PLAY' || i % 15) continue; // 1.5秒に1つ、端から順に
    for (const id of ids) { const { controls } = game.crew[id], c = controls[(i / 15) % controls.length]; for (let k = 0; k < PUMP_TAPS; k++) send(id, 'SET', { id: c.id, value: c.kind === 'lever' ? c.value % 3 + 1 : 1 - c.value }); }
  }
  assert.equal(game.result?.won, false);
});

test('停電の前に、2秒のちらつきがある', () => {
  const { room, ids, game, go } = sail();
  game.next.blackout = 0;
  go(0.1);
  const view = () => viewFor(room, 'P-1', { here: ids }).game;
  assert.deepEqual([view().flicker, view().dark], [true, false]);
  go(2.1);
  assert.deepEqual([view().flicker, view().dark], [false, true]);
});
