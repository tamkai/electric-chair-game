import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealWorth, handle, MAX_PLAYERS, newRoom, VALUES, viewFor } from '../../yamawake/js/game.js';

function setup(count = 4) {
  const room = newRoom(), away = [];
  const at = (host) => ({ host, here: Object.keys(room.players).filter((id) => !away.includes(id)) });
  const g = {
    room, away,
    lead: (type) => handle(room, 'HOST-1', type, {}, at(true)),
    say: (n, type, data = {}) => handle(room, `P-${n}`, type, data, at(false)),
    view: (id) => viewFor(room, id, at()),
    /** 議長（P-c）が、全部を P-to に置いて採決する。 */
    call(c, to) { room.items.forEach((item, i) => { if (!item.sunk) assert.ok(g.say(c, 'PLACE', { item: i, to })); }); assert.ok(g.say(c, 'CALL')); },
    vote: (...list) => list.forEach((yes, i) => assert.ok(g.say(i + 1, 'VOTE', { yes }))),
  };
  for (let i = 1; i <= count; i++) g.say(i, 'JOIN', { name: `P${i}` });
  return g;
}

test('値打ちの合計は全員100。一番ほしい物が、必ずだれかとぶつかる', () => {
  for (const n of [3, 4, 5, 6]) {
    const ids = Array.from({ length: n }, (_, i) => `P-${i}`);
    for (let r = 0; r < 50; r++) {
      const worth = dealWorth(ids);
      for (const id of ids) assert.equal(worth[id].reduce((a, b) => a + b), 100);
      assert.ok(new Set(ids.map((id) => worth[id].indexOf(VALUES[n][0]))).size < n);
    }
  }
});

test('3人から始まり、7人目は入れない', () => {
  assert.ok(!setup(2).lead('START'));
  const g = setup(MAX_PLAYERS + 1);
  assert.equal(Object.keys(g.room.players).length, MAX_PLAYERS);
  assert.ok(g.lead('START'));
  assert.equal(g.room.items.length, 8);
});

test('議長は自分の前に置けない。ほかの人だけが、未定の物か自分の分を議長にすすめられる', () => {
  const g = setup();
  g.lead('START');
  assert.ok(!g.say(1, 'PLACE', { item: 0, to: 1 }));
  assert.ok(!g.say(1, 'OFFER', { item: 0 }));
  assert.ok(!g.say(2, 'PLACE', { item: 0, to: 3 }));
  assert.ok(!g.say(1, 'PLACE', { item: 99, to: 2 }));
  assert.ok(!g.say(1, 'PLACE', { item: 0, to: 9 }));
  assert.ok(g.say(1, 'PLACE', { item: 0, to: 2 }));
  assert.ok(!g.say(3, 'OFFER', { item: 0 }));
  assert.ok(g.say(2, 'OFFER', { item: 0 }));
  assert.deepEqual([g.view('HOST-1').items[0].to, g.view('HOST-1').items[0].by], [1, 2]);
  assert.ok(!g.say(1, 'CALL'));
});

test('値打ちは本人だけ、賛否はそろうまでだれにも見せない。結果で全部見せる', () => {
  const g = setup();
  g.lead('START'); g.call(1, 2);
  for (const n of [1, 2, 3]) g.say(n, 'VOTE', { yes: true });
  for (const id of ['HOST-1', 'P-4']) {
    const v = g.view(id);
    assert.ok(v.players.every((p) => p.worth === null && p.vote === null && p.gain === null));
    assert.ok(!JSON.stringify(v).includes('P-'));
    assert.equal(v.passed, null);
  }
  assert.equal(g.view('HOST-1').me, null);
  g.say(4, 'VOTE', { yes: false });
  assert.deepEqual(g.view('HOST-1').players.map((p) => p.vote), [true, true, true, false]);
  assert.ok(g.view('HOST-1').players.every((p) => p.worth === null));
  g.lead('NEXT');
  assert.deepEqual(g.view('HOST-1').players.map((p) => p.gain), [0, 100, 0, 0]);
  assert.ok(g.view('HOST-1').players.every((p) => p.worth.length === 6));
});

test('同数は否決。予告した1つが沈み、次の人が議長になって案はまっさらに戻る', () => {
  const g = setup();
  g.lead('START'); g.call(1, 2); g.vote(true, true, false, false);
  assert.equal(g.room.passed, false);
  g.lead('NEXT');
  const v = g.view('HOST-1');
  assert.deepEqual([v.phase, v.chair, v.items[0].sunk, v.items[1].next], ['TALK', 2, true, true]);
  assert.ok(v.items.every((item) => item.to === null));
});

test('否決が続いて全部沈むと、全員0。もう1回で点は積み上がり、議長は次の人から', () => {
  const g = setup(3);
  g.lead('START');
  for (let i = 0; i < 6; i++) { const c = (i % 3) + 1; g.call(c, (c % 3) + 1); g.vote(false, false, false); g.lead('NEXT'); }
  assert.equal(g.room.phase, 'RESULT');
  assert.deepEqual(g.view('HOST-1').players.map((p) => p.gain), [0, 0, 0]);
  g.lead('START');
  assert.equal(g.view('HOST-1').chair, 1);
  g.call(1, 2); g.vote(true, true, false); g.lead('NEXT');
  assert.deepEqual(g.view('HOST-1').players.map((p) => p.score), [0, 100, 0]);
});

test('切れている人の票は待ち、戻らなければ親機で締め切る。議長が抜けたら次の人へ', () => {
  const g = setup();
  g.lead('START');
  assert.ok(!g.lead('PASS_CHAIR'));
  g.away.push('P-1');
  assert.ok(g.lead('PASS_CHAIR'));
  assert.equal(g.view('HOST-1').chair, 2);
  g.call(2, 3);
  assert.ok(!g.lead('CLOSE'));
  for (const n of [2, 3, 4]) g.say(n, 'VOTE', { yes: n !== 4 });
  assert.equal(g.room.phase, 'VOTE');
  assert.ok(g.lead('CLOSE'));
  assert.equal(g.room.passed, true);
});
