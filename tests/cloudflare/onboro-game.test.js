import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COST, MAX_PLAYERS, PUMP_TAPS, ZONES, deal, handle, newRoom, step, viewFor } from '../../onboro/js/game.js';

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
