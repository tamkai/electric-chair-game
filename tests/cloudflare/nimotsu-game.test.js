import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { LOCK, ROUNDS, SKIP_AFTER, TIME, handle, newRoom, repair, shelfSize, viewFor } from '../../nimotsu/js/game.js';
import { SHAPES } from '../../nimotsu/js/shapes.js';

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: 1_000_000 }));
afterEach(() => mock.timers.reset());
const wait = (s) => mock.timers.tick(s * 1000 + 1);

function table(n) {
  const room = newRoom(), ids = Array.from({ length: n }, (_, i) => `P-${i + 1}`), t = { room, here: [] };
  t.act = (who, type, data = {}) => handle(room, who, type, data, { host: who === 'HOST', here: t.here });
  t.next = (s) => { wait(s); return t.act('P-1', 'TICK'); };
  t.owner = (shape) => Object.keys(room.shelves).find((id) => room.shelves[id].includes(shape));
  t.deliver = (from) => { const { shape } = room.slips[from]; return t.act(t.owner(shape), 'TAP', { shape }); };
  for (const id of ids) { t.act(id, 'JOIN', { name: id }); t.here.push(id); }
  return t;
}

test('棚は重ならず、伝票の形は必ずほかの人の棚にある。何人でも', () => {
  for (let n = 2; n <= 8; n++) {
    const t = table(n), { room } = t;
    assert.ok(t.act('HOST', 'START'));
    t.next(TIME.first);
    assert.equal(room.phase, 'PLAY');
    const all = Object.values(room.shelves).flat();
    assert.equal(new Set(all).size, n * shelfSize(n));
    assert.ok(all.length <= SHAPES.length);
    for (let i = 0; i < 200; i++) {
      const slips = Object.entries(room.slips);
      assert.equal(slips.length, n);
      assert.equal(new Set(slips.map(([, s]) => s.shape)).size, n);
      for (const [id, s] of slips) assert.notEqual(t.owner(s.shape), id);
      assert.ok(t.deliver(slips[i % n][0]));
    }
    assert.equal(room.sent, 200);
  }
});

test('まちがえると1個減り、少しの間だけ棚が使えない。届いた直後の同じ形は、まちがいにしない', () => {
  const t = table(2), { room } = t;
  t.act('HOST', 'START'); t.next(TIME.first);
  const { shape } = room.slips['P-1'];
  t.act('P-2', 'TAP', { shape });
  if (room.slips['P-1'].shape !== shape) assert.equal(t.act('P-2', 'TAP', { shape }), false);
  const wrong = room.shelves['P-2'].find((s) => s !== room.slips['P-1'].shape && s !== shape);
  assert.ok(t.act('P-2', 'TAP', { shape: wrong }));
  assert.equal(viewFor(room, 'P-1', { here: t.here }).score, 0);
  assert.equal(t.deliver('P-1'), false);
  wait(LOCK);
  assert.ok(t.deliver('P-1'));
  assert.equal(t.act('P-2', 'TAP', { shape: room.shelves['P-1'][0] }), false); // 人の棚は押せない
  assert.equal(t.act('P-2', 'TAP', { shape: 'x' }), false);
});

test('伝票の形は本人にしか送らず、会議で見せるのは届いた形だけ', () => {
  const t = table(3), { room } = t;
  t.act('HOST', 'START'); t.next(TIME.first);
  for (const id of ['HOST', 'P-2']) {
    const view = viewFor(room, id, { here: t.here });
    assert.equal(view.me?.slip ?? null, id === 'HOST' ? null : room.slips[id].shape);
    assert.ok(!('slips' in view) && !('shelves' in view) && view.shapes === null);
  }
  const { shape } = room.slips['P-1'];
  t.deliver('P-1');
  t.next(TIME.play);
  assert.equal(room.phase, 'MEET');
  assert.deepEqual(viewFor(room, 'HOST', { here: t.here }).shapes.filter((s) => s.count).map((s) => s.shape), [shape]);
});

test('5回で終わり、棚は最後まで同じ。伸びた倍率と、いちばん伸びた回が出る', () => {
  const t = table(4), { room } = t, counts = [3, 4, 9, 11, 12];
  t.act('HOST', 'START');
  const shelves = structuredClone(room.shelves);
  counts.forEach((count, i) => {
    t.next(i ? TIME.ready : TIME.first);
    assert.equal(room.round, i + 1);
    for (let k = 0; k < count; k++) { wait(10 / (i + 1)); t.deliver(`P-${(k % 4) + 1}`); }
    t.next(TIME.play);
    if (i < ROUNDS - 1) assert.ok(t.act('HOST', 'NEXT'));
  });
  assert.equal(room.phase, 'REPORT');
  assert.deepEqual(room.shelves, shelves);
  assert.deepEqual(room.rounds.map((r) => r.score), counts);
  const { report } = viewFor(room, 'HOST', { here: t.here });
  assert.equal(report.times, 4);
  assert.deepEqual(report.jump, { to: 3, gain: 5 });
  assert.equal(report.shrunk.length, 3);
  assert.ok(t.act('HOST', 'START'));
  assert.equal(room.round, 1);
  assert.equal(room.rounds.length, 0);
});

test('抜けた人の棚にある形は出し直し、途中参加の人は次の回から入る', () => {
  const t = table(3), { room } = t;
  t.act('HOST', 'START'); t.next(TIME.first);
  t.here = ['P-1', 'P-2'];
  repair(room, t.here);
  for (const id of t.here) assert.notEqual(t.owner(room.slips[id].shape), 'P-3');
  t.act('P-4', 'JOIN', { name: 'あと' });
  t.here.push('P-4');
  assert.equal(viewFor(room, 'P-4', { here: t.here }).me.shelf, null);
  t.deliver('P-1');
  const [{ shape }] = room.log;
  t.next(TIME.play); t.next(TIME.meet); t.next(TIME.ready);
  assert.equal(room.round, 2);
  assert.ok(room.shelves['P-4'].length && !room.shelves['P-3']);
  assert.ok(room.pool.includes(shape)); // 覚えた形は残る
});

test('会議は延ばせる。1人だけになったら次の回へ進まない。伝わらない伝票は後まわしにできる', () => {
  const t = table(2), { room } = t;
  t.act('HOST', 'START'); t.next(TIME.first);
  const { shape } = room.slips['P-1'];
  assert.equal(t.act('P-1', 'SKIP'), false);
  wait(SKIP_AFTER);
  assert.ok(t.act('P-1', 'SKIP'));
  assert.notEqual(room.slips['P-1'].shape, shape);
  t.next(TIME.play);
  t.act('HOST', 'MORE');
  assert.equal(t.next(TIME.meet), false);
  t.here = ['P-1'];
  assert.equal(t.next(TIME.more), false);
  t.here = ['P-1', 'P-2'];
  assert.ok(t.act('P-1', 'TICK'));
  assert.equal(room.round, 2);
});
