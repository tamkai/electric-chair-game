import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { LOCK, OPEN_ROUNDS, ROUNDS, SKIP_AFTER, TIME, handle, newRoom, repair, shelfSize, viewFor } from '../../nimotsu/js/game.js';
import { SHAPES } from '../../nimotsu/js/shapes.js';

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: 1_000_000 }));
afterEach(() => mock.timers.reset());
const wait = (s) => mock.timers.tick(s * 1000 + 1);

function table(n, course = 'blind') {
  const room = newRoom(), ids = Array.from({ length: n }, (_, i) => `P-${i + 1}`), t = { room, here: [] };
  t.act = (who, type, data = {}) => handle(room, who, type, data, { host: who === 'HOST', here: t.here });
  t.next = (s) => { wait(s); return t.act('P-1', 'TICK'); };
  t.play = () => { while (room.phase !== 'PLAY') { if (room.phase === 'LOOK') t.act('HOST', 'NEXT'); t.next(TIME.dark); } }; // 始まるまで待つ
  t.go = () => { assert.ok(t.act('HOST', 'NEXT')); t.play(); }; // 話し合いを終えて、次の配達へ
  t.takers = (...nos) => { // 夜の前の一覧で、依頼者を選ぶ
    t.act('HOST', 'START');
    assert.ok(t.act('HOST', 'TAKERS', { mode: nos.length === 1 ? 'one' : 'some' }));
    for (const no of nos) assert.ok(t.act('HOST', 'PICK', { no }));
    t.play();
  };
  t.owner = (shape) => Object.keys(room.shelves).find((id) => room.shelves[id].includes(shape));
  t.deliver = (from) => { const { shape } = room.slips[from][0]; return t.act(t.owner(shape), 'TAP', { shape, to: room.players[from].no }); };
  for (const id of ids) { t.act(id, 'JOIN', { name: id }); t.here.push(id); }
  t.act('HOST', 'COURSE', { course });
  return t;
}

test('棚は重ならず、伝票の形は必ずほかの人の棚にある。何人でも', () => {
  for (let n = 2; n <= 9; n++) {
    const t = table(n), { room } = t;
    assert.ok(t.act('HOST', 'START'));
    t.play();
    const all = Object.values(room.shelves).flat();
    assert.equal(new Set(all).size, n * shelfSize(n));
    assert.ok(all.length <= SHAPES.length);
    for (let i = 0; i < 200; i++) {
      const slips = Object.entries(room.slips).map(([id, [s]]) => [id, s]);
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
  t.act('HOST', 'START'); t.play();
  const { shape } = room.slips['P-1'][0];
  t.act('P-2', 'TAP', { shape, to: 1 });
  if (room.slips['P-1'][0].shape !== shape) assert.equal(t.act('P-2', 'TAP', { shape, to: 1 }), false);
  const wrong = room.shelves['P-2'].find((s) => s !== room.slips['P-1'][0].shape && s !== shape);
  assert.ok(t.act('P-2', 'TAP', { shape: wrong, to: 1 }));
  assert.equal(viewFor(room, 'P-1', { here: t.here }).score, 0);
  assert.equal(t.deliver('P-1'), false);
  wait(LOCK);
  assert.ok(t.deliver('P-1'));
  assert.equal(t.act('P-2', 'TAP', { shape: room.shelves['P-1'][0], to: 1 }), false); // 人の棚は押せない
  assert.equal(t.act('P-2', 'TAP', { shape: 'x', to: 1 }), false);
});

test('伝票の形は本人にしか送らず、会議で見せるのは届いた形だけ', () => {
  const t = table(3), { room } = t;
  t.act('HOST', 'START'); t.play();
  for (const id of ['HOST', 'P-2']) {
    const view = viewFor(room, id, { here: t.here });
    assert.deepEqual(view.me?.slips ?? null, id === 'HOST' ? null : [room.slips[id][0].shape]);
    assert.ok(!('slips' in view) && !('shelves' in view) && view.shapes === null);
  }
  const { shape } = room.slips['P-1'][0];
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
    if (i) t.go(); else t.play();
    assert.equal(room.round, i + 1);
    for (let k = 0; k < count; k++) { wait(10 / (i + 1)); t.deliver(`P-${(k % 4) + 1}`); }
    t.next(TIME.play);
  });
  assert.equal(room.phase, 'REPORT');
  assert.deepEqual(room.shelves, shelves);
  assert.deepEqual(room.rounds.map((r) => r.score), counts);
  const { report } = viewFor(room, 'HOST', { here: t.here });
  assert.equal(report.times, 4);
  assert.deepEqual(report.jump, { from: 2, to: 3, gain: 5 });
  assert.equal(report.shrunk.length, 3);
  assert.equal(report.links.reduce((sum, l) => sum + l.count, 0), 39);
  assert.ok(report.links.every((l) => l.pair[0] < l.pair[1]));
  assert.ok(t.act('HOST', 'START')); t.play();
  assert.equal(room.round, 1);
  assert.equal(room.rounds.length, 0);
});

test('抜けた人の棚にある形は出し直し、途中参加の人は次の回から入る', () => {
  const t = table(3), { room } = t;
  t.act('HOST', 'START'); t.play();
  t.here = ['P-1', 'P-2'];
  repair(room, t.here);
  for (const id of t.here) assert.notEqual(t.owner(room.slips[id][0].shape), 'P-3');
  t.act('P-4', 'JOIN', { name: 'あと' });
  t.here.push('P-4');
  assert.equal(viewFor(room, 'P-4', { here: t.here }).me.shelf, null);
  t.deliver('P-1');
  const [{ shape }] = room.log;
  t.next(TIME.play); t.go();
  assert.equal(room.round, 2);
  assert.ok(room.shelves['P-4'].length && !room.shelves['P-3']);
  assert.ok(room.pool.includes(shape)); // 覚えた形は残る
});

test('話し合いは時間では進まず、親機の「次へ」で進む。1人だけになったら次の回へ進まない。伝わらない伝票は後まわしにできる', () => {
  const t = table(2), { room } = t, view = () => viewFor(room, 'HOST', { here: t.here });
  t.act('HOST', 'START'); t.play();
  const { shape } = room.slips['P-1'][0];
  assert.equal(t.act('P-1', 'SKIP'), false);
  wait(SKIP_AFTER);
  assert.ok(t.act('P-1', 'SKIP'));
  assert.notEqual(room.slips['P-1'][0].shape, shape);
  t.next(TIME.play);
  assert.equal(view().left, null);
  assert.equal(t.next(3600), false); // 1時間たっても、勝手には進まない
  assert.ok(view().talked > 3600);
  assert.equal(t.act('P-1', 'NEXT'), false); // 進められるのは親機だけ
  t.here = ['P-1'];
  assert.equal(t.act('HOST', 'NEXT'), false);
  t.here = ['P-1', 'P-2'];
  t.go();
  assert.equal(room.round, 2);
});

test('依頼者を回ごとに選べる。伝票の総数は変えずに集まり、棚は全員が持つ。選ぶまでは始められない', () => {
  for (const [n, nos, expected] of [[3, [1], [3]], [4, [1, 2], [2, 2]], [5, [1, 2, 3], [2, 2, 1]], [8, [1, 2], [4, 4]], [9, [1], [4]]]) {
    const t = table(n), { room } = t;
    t.takers(...nos);
    assert.equal(Object.keys(room.shelves).length, n);
    for (let i = 0; i < 100; i++) {
      assert.deepEqual(Object.values(room.slips).map((s) => s.length), expected);
      const all = Object.entries(room.slips).flatMap(([id, l]) => l.map((s) => { assert.notEqual(t.owner(s.shape), id); return s.shape; }));
      assert.equal(new Set(all).size, all.length);
      assert.ok(t.deliver('P-1'));
    }
    assert.equal(t.act('HOST', 'TAKERS', { mode: 'all' }), false); // 配達中は変えられない
    t.next(TIME.play);
    assert.equal(room.rounds[0].takers, expected.length);
    const shelves = structuredClone(room.shelves);
    assert.ok(t.act('HOST', 'TAKERS', { mode: 'all' })); // 会議で変えても、棚は同じまま
    t.go();
    assert.deepEqual(room.shelves, shelves);
    assert.deepEqual(Object.values(room.slips).map((s) => s.length), Array(n).fill(1));
  }
  const t = table(4), view = () => viewFor(t.room, 'HOST', { here: t.here });
  assert.equal(t.act('HOST', 'TAKERS', { mode: 'one' }), false); // 選べるのは、夜の前と夜の会議だけ
  t.act('HOST', 'START');
  assert.ok(t.act('HOST', 'TAKERS', { mode: 'one' }));
  assert.equal(view().unpicked, true);
  assert.equal(t.act('HOST', 'NEXT'), false);
  t.act('HOST', 'PICK', { no: 2 }); t.act('HOST', 'PICK', { no: 3 }); // 1人のときは、押すたびに替わる
  assert.deepEqual(view().players.filter((p) => p.taker).map((p) => p.no), [3]);
  assert.ok(t.act('HOST', 'NEXT'));
});

test('くらべるのは、依頼者の人数と番号のあるなしが同じ回だけ', () => {
  const t = table(4), { room } = t, view = () => viewFor(room, 'HOST', { here: t.here });
  const play = (count) => { t.play(); for (let i = 0; i < count; i++) { wait(1); assert.ok(t.deliver(Object.keys(room.slips).find((id) => room.slips[id].length))); } t.next(TIME.play); return view().chart?.nth; };
  const next = (mode, on = true) => { t.act('HOST', 'TAKERS', { mode }); t.act('HOST', 'PICK', { no: 1 }); t.act('HOST', 'NUMBERS', { on }); t.go(); };
  t.act('HOST', 'START');
  assert.equal(play(10), null);
  next('one'); assert.equal(play(3), null);
  next('all'); assert.equal(play(14), 1);
  next('one', false); assert.equal(play(2), null);
  next('one'); play(9);
  assert.deepEqual(room.rounds.map((r) => [r.takers, r.numbers]), [[null, true], [1, true], [null, true], [1, false], [1, true]]);
  const { report } = view();
  assert.deepEqual([report.mixed, report.total, report.times], [true, 38, 1.4]);
  assert.deepEqual(report.jump, { from: 2, to: 5, gain: 6 });
});

test('依頼者が全員抜けたら、残った人に伝票を配る', () => {
  const t = table(4), { room } = t;
  t.takers(1);
  t.here = ['P-2', 'P-3', 'P-4'];
  assert.ok(repair(room, t.here));
  for (const id of t.here) assert.ok(room.slips[id].length === 1 && t.here.includes(t.owner(room.slips[id][0].shape)));
});

test('形が合っていても、宛先がちがえばまちがい。予告の形は、まだ送れないがまちがいにはしない', () => {
  const t = table(4), { room } = t;
  t.act('HOST', 'START'); t.play();
  const { shape } = room.slips['P-1'][0], owner = t.owner(shape), other = ['P-2', 'P-3', 'P-4'].find((id) => id !== owner);
  assert.deepEqual(viewFor(room, owner, { here: t.here }).me.targets.map((x) => x.no), t.here.filter((id) => id !== owner).map((id) => room.players[id].no));
  assert.ok(t.act(owner, 'TAP', { shape, to: room.players[other].no }));
  assert.deepEqual([room.sent, room.missed], [0, 1]);
  wait(LOCK);
  assert.equal(t.act(owner, 'TAP', { shape }), false); // 宛先がない
  assert.ok(t.act(owner, 'TAP', { shape, to: 1 }));
  assert.equal(room.sent, 1);
  t.next(TIME.play);
  t.act('HOST', 'TAKERS', { mode: 'one' }); t.act('HOST', 'PICK', { no: 1 });
  t.go();
  const [first, second] = room.slips['P-1'].map((s) => s.shape);
  t.act(t.owner(second), 'TAP', { shape: second, to: 1 });
  assert.deepEqual([room.sent, room.missed, room.last.type], [0, 0, 'early']);
  wait(SKIP_AFTER);
  assert.ok(t.act('P-1', 'SKIP'));
  assert.equal(room.slips['P-1'][0].shape, second);
  assert.equal(room.slips['P-1'].at(-1).shape, first);
});

test('声を聞かずに押したときに当たるのは、2人で6回に1回、4人で12回に1回くらい', () => {
  for (const [n, expected] of [[2, 1 / 6], [4, 1 / 12], [8, 1 / 21], [9, 1 / 24]]) {
    const t = table(n), { room } = t, tries = 6000;
    t.act('HOST', 'START'); t.play();
    room.endsAt = Infinity;
    for (let i = 0; i < tries; i++) {
      const who = `P-${1 + (i % n)}`, shelf = room.shelves[who], others = t.here.filter((id) => id !== who);
      wait(LOCK);
      t.act(who, 'TAP', { shape: shelf[Math.floor(Math.random() * shelf.length)], to: room.players[others[Math.floor(Math.random() * others.length)]].no });
    }
    assert.ok(Math.abs(room.sent / tries - expected) < 0.03, `${n}人: ${room.sent / tries}`);
  }
});

test('見える回は、全員に仲間の伝票が見える。そのあと、見たことのない形で声だけの5回に移る', () => {
  for (const n of [2, 4, 9]) {
    const t = table(n, 'both'), { room } = t;
    assert.equal(t.act('HOST', 'TAKERS', { mode: 'one' }), false); // 昼は、いつも全員
    t.act('HOST', 'START'); t.play();
    assert.deepEqual([room.open, room.round], [true, 1 - OPEN_ROUNDS]);
    const view = viewFor(room, 'P-1', { here: t.here });
    assert.deepEqual(view.me.targets, t.here.slice(1).map((id) => ({ no: room.players[id].no, shapes: [room.slips[id][0].shape] })));
    for (let i = 0; i < 20; i++) assert.ok(t.deliver(`P-${1 + (i % n)}`));
    const { pool, shelves } = room, race = () => viewFor(room, 'HOST', { here: t.here }).race;
    t.next(TIME.open);
    assert.equal(room.phase, 'MEET');
    assert.equal(race().reduce((sum, c) => sum + c.gave, 0), 20);
    assert.ok(race().every((c) => c.before === null));
    const before = race().map((c) => c.gave);
    for (let k = 2; k <= OPEN_ROUNDS; k++) { // 見える回どうしは、同じ棚でもう1回。個人の成績は回ごとに数え直す
      t.go();
      assert.deepEqual([room.phase, room.open, room.round], ['PLAY', true, k - OPEN_ROUNDS]);
      assert.deepEqual(room.shelves, shelves);
      assert.ok(race().every((c) => c.gave === 0));
      assert.deepEqual(race().map((c) => c.before), before); // 前の回の自分の数とくらべられる
      for (let i = 0; i < 10; i++) t.deliver(`P-${1 + (i % n)}`);
      t.next(TIME.open);
    }
    assert.equal(viewFor(room, 'HOST', { here: t.here }).shapes, null);
    for (let k = 1; k <= ROUNDS; k++) {
      t.go();
      assert.deepEqual([room.phase, room.open, room.round], ['PLAY', false, k]);
      assert.equal(race(), null); // 声だけの回では、途中で個人の成績を出さない
      assert.ok(viewFor(room, 'P-2', { here: t.here }).me.targets.every((x) => !x.shapes.length));
      assert.ok(room.pool.every((s) => !pool.includes(s)));
      for (let i = 0; i < k * 2; i++) t.deliver('P-2');
      t.next(TIME.play);
    }
    const { report } = viewFor(room, 'HOST', { here: t.here });
    assert.deepEqual([report.open, report.back, report.times], [20, 10 / (20 * TIME.play / TIME.open), 5]);
    assert.equal(report.links.reduce((sum, l) => sum + l.count, 0), 30); // つながりは、声だけの回で数える
    assert.deepEqual(report.crew.map((c) => c.no), t.here.map((id) => room.players[id].no)); // 席の順のまま
    assert.deepEqual(report.crew.map((c) => c.got), t.here.map((id) => (id === 'P-2' ? 30 : 0)));
    assert.equal(report.crew.reduce((sum, c) => sum + c.gave, 0), 30);
    assert.equal(report.crew[1].gave, 0); // 頼むだけだった人は、送った数が0
  }
});

test('見える回だけでも遊べて、部屋の最高記録が残る。手の空いている人の棚から優先して出る', () => {
  const t = table(9, 'open'), { room } = t;
  for (const count of [12, 7]) {
    t.act('HOST', 'START'); t.play();
    const owners = new Set(Object.values(room.slips).map(([s]) => t.owner(s.shape)));
    assert.ok(owners.size >= 8, `${owners.size}人`);
    for (let i = 0; i < count; i++) t.deliver(`P-${1 + (i % 9)}`);
    t.next(TIME.open);
    assert.deepEqual([room.phase, room.best], ['REPORT', 12]);
  }
  t.act('HOST', 'RESET');
  assert.deepEqual([room.course, room.best], ['open', 12]);
});

test('見える回でも、同じ相手からの依頼ばかりが続かない', () => {
  for (const n of [4, 9]) {
    const t = table(n, 'open'), { room } = t;
    t.act('HOST', 'START'); t.play();
    for (let i = 0; i < n * 20; i++) { t.deliver(`P-${(i % n) + 1}`); wait(0.1); }
    let same = 0, all = 0;
    for (let no = 1; no <= n; no++) {
      const from = room.log.filter((l) => l.to === no).map((l) => l.from);
      from.slice(1).forEach((f, i) => { all++; same += f === from[i]; });
      assert.ok(new Set(from).size >= n - 2, `${n}人の${no}番に頼んだのは${new Set(from).size}人`);
    }
    assert.ok(same / all < 0.15, `${n}人で続いた割合 ${same / all}`);
  }
});

test('注文の枠を2つにすると、3〜5人の見える回だけ2つになり、届いた枠だけが替わる', () => {
  for (const [n, size] of [[2, 1], [3, 2], [4, 2], [5, 2], [6, 1]]) {
    const t = table(n, 'both'), { room } = t;
    assert.ok(t.act('HOST', 'ORDERS', { n: 2 }));
    t.act('HOST', 'START'); t.play();
    for (let i = 0; i < 60; i++) {
      const id = `P-${1 + (i % n)}`, k = i % size, before = room.slips[id].map((s) => s.shape);
      assert.equal(before.length, size);
      assert.ok(t.act(t.owner(before[k]), 'TAP', { shape: before[k], to: room.players[id].no }));
      assert.equal(room.last.slot, k);
      const after = room.slips[id].map((s) => s.shape);
      assert.notEqual(after[k], before[k]);
      if (size > 1) assert.equal(after[1 - k], before[1 - k]);
      const all = Object.values(room.slips).flat().map((s) => s.shape);
      assert.equal(new Set(all).size, n * size); // 同じ形は、同時に2か所に出ない
    }
    assert.deepEqual([room.sent, room.missed], [60, 0]);
    t.next(TIME.open); t.go(); t.next(TIME.open); t.go();
    assert.equal(room.open, false);
    assert.ok(Object.values(room.slips).every((s) => s.length === 1)); // 声だけの回は変えない
  }
});

test('グラフの線は、最後がチームの合計と同じ。くらべるのは同じ種類の1つ前の回だけで、スマホには送らない', () => {
  const t = table(4, 'both'), { room } = t, view = (id = 'HOST') => viewFor(room, id, { here: t.here });
  const play = (count) => {
    if (room.phase === 'MEET') t.go(); else t.play();
    for (let i = 0; i < count; i++) { wait(2); assert.ok(t.deliver(`P-${(i % 4) + 1}`)); }
    const [from, to] = ['P-1', 'P-2'], wrong = room.shelves[from].find((s) => !Object.values(room.slips).flat().some((o) => o.shape === s));
    wait(LOCK); wait(2);
    if (wrong) assert.ok(t.act(from, 'TAP', { shape: wrong, to: room.players[to].no }));
    const live = view();
    assert.equal(live.chart.now.at(-1)[1], live.score);
    assert.ok(live.chart.now.every(([at], i, all) => at >= (all[i - 1]?.[0] ?? 0) && at <= live.chart.length));
    assert.equal(view('P-1').chart, null);
    t.next(TIME.play);
    assert.equal(room.phase, 'MEET');
    assert.deepEqual(view().chart.now, live.chart.now); // 終わっても線は残る
    if (room.open) { // 1人ずつの線は、見える回のあとの親機だけ。隠すこともできる
      assert.equal(live.lines, null);
      const { lines, race, chart } = view();
      for (const [i, c] of race.entries()) {
        assert.deepEqual([lines[i].no, lines[i].now.at(-1)?.[1] ?? 0], [c.no, c.gave]);
        assert.equal(lines[i].before && (lines[i].before.at(-1)?.[1] ?? 0), chart.before && c.before);
      }
      assert.equal(view('P-1').lines, null);
      assert.ok(t.act('HOST', 'LINES', { on: false })); assert.equal(view().lines, null);
      assert.ok(t.act('HOST', 'LINES', { on: true })); assert.ok(view().lines);
      assert.equal(t.act('P-1', 'LINES', { on: false }), false);
    } else assert.equal(view().lines, null);
    return view().chart;
  };
  t.act('HOST', 'START');
  const seen = [play(3), play(5)], voice = [play(2), play(4)];
  assert.deepEqual([seen[0].length, voice[0].length], [TIME.open, TIME.play]);
  assert.deepEqual([seen[0].before, seen[1].before], [null, seen[0].now]);
  assert.deepEqual([voice[0].before, voice[1].before], [null, voice[0].now]);
});

test('夜の前に、全部の形を番号つきで親機に出す。番号は最後まで変わらず、伝票に出すかは選べる', () => {
  for (const course of ['both', 'blind']) {
    const t = table(4, course), { room } = t, view = (id = 'HOST') => viewFor(room, id, { here: t.here });
    t.act('HOST', 'START');
    if (course === 'both') { t.play(); t.next(TIME.open); assert.equal(view().board, null); t.go(); t.next(TIME.open); assert.ok(t.act('HOST', 'NEXT')); }
    assert.equal(room.phase, 'LOOK');
    assert.equal(t.next(3600), false);
    assert.equal(room.numbers, true);
    assert.ok(t.act('HOST', 'NUMBERS', { on: false }));
    const { board } = view();
    assert.deepEqual([...board].sort(), Object.values(room.shelves).flat().sort());
    assert.equal(view('P-1').board, null);
    assert.equal(view('P-1').me.shelf.length, 4);
    t.here = ['P-1', 'P-2', 'P-3']; // 見ている間に1人抜けたら、並べ直してもう一度見せる
    assert.ok(t.act('HOST', 'NEXT'));
    assert.deepEqual([room.phase, view().moved, view().board.length], ['LOOK', true, 15]);
    const numbered = view().board;
    assert.deepEqual([...numbered].sort(), Object.values(room.shelves).flat().sort());
    assert.ok(t.act('HOST', 'NEXT'));
    assert.equal(room.phase, 'READY');
    t.play();
    assert.equal(room.round, 1);
    assert.deepEqual([view().board, view('P-1').me.nos], [null, null]);
    t.next(TIME.play);
    assert.equal(t.act('P-1', 'NUMBERS', { on: true }), false);
    assert.ok(t.act('HOST', 'NUMBERS', { on: true }));
    t.go(); // 2回目からは、一覧を出さずに始まる
    const { slips, nos } = view('P-2').me;
    assert.deepEqual(nos.map((no) => numbered[no - 1]), slips);
  }
});
