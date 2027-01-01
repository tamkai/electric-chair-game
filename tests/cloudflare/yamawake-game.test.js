import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealSecrets, handle, HITS, LAPS, MAX_PLAYERS, newRoom, settleBids, viewFor } from '../../yamawake/js/game.js';

/** 4人、お宝8つ。begin で、P-1 が 0と1、P-2 が 2と3、P-3 が 4と5、P-4 が 6と7 を落札した状態にする。 */
function setup(count = 4) {
  const room = newRoom(), away = [];
  const at = (host) => ({ host, here: Object.keys(room.players).filter((id) => !away.includes(id)) });
  const g = {
    room, away,
    lead: (type) => handle(room, 'HOST-1', type, {}, at(true)),
    say: (n, type, data = {}) => handle(room, `P-${n}`, type, data, at(false)),
    view: (id) => viewFor(room, id, at()),
    rig() {
      assert.ok(g.lead('START'));
      Object.assign(room, {
        hit: { 'P-1': 4, 'P-2': 4, 'P-3': 0, 'P-4': 0 }, dud: { 'P-1': 1, 'P-2': 6, 'P-3': 2, 'P-4': 7 },
        dudBy: { 'P-1': 'P-3', 'P-2': 'P-4', 'P-3': 'P-1', 'P-4': 'P-2' },
      });
    },
    begin() {
      g.rig();
      for (let n = 0; n < 4; n++) assert.ok(g.say(n + 1, 'BID', { coins: Array.from({ length: 8 }, (_, i) => (i >> 1 === n ? 5 : 0)) }));
      assert.ok(g.lead('BEGIN'));
    },
    swap(a, give, b, take) { assert.ok(g.say(a, 'OFFER', { give, take })); assert.ok(g.say(b, 'ANSWER', { yes: true })); },
  };
  for (let i = 1; i <= count; i++) g.say(i, 'JOIN', { name: `P${i}` });
  return g;
}

test('秘密：当たりは2人までかぶり、自分のドボンは当たりと別で、知っているのは自分以外の1人', () => {
  for (const n of [3, 4, 5, 6]) {
    const ids = Array.from({ length: n }, (_, i) => `P-${i}`);
    for (let r = 0; r < 200; r++) {
      const { hit, dud, dudBy } = dealSecrets(ids);
      assert.equal(new Set(Object.values(hit)).size, HITS[n]);
      assert.equal(new Set(Object.values(dudBy)).size, n);
      for (const id of ids) {
        assert.notEqual(hit[id], dud[id]);
        assert.notEqual(dudBy[id], id);
        assert.ok(ids.filter((x) => hit[x] === hit[id]).length <= 2);
      }
    }
  }
});

test('入札：多い人が落札し、同額は流れ、2つ持った人は降りる。余りも配って全員が2つ持つ', () => {
  for (let r = 0; r < 50; r++) {
    const won = settleBids(['a', 'b', 'c'], { a: [4, 3, 3, 0, 0, 0], b: [0, 2, 0, 5, 3, 0], c: [0, 0, 0, 5, 1, 0] }, 6);
    assert.deepEqual(won.slice(0, 2), [{ at: 'a', tagged: true, tied: false }, { at: 'a', tagged: true, tied: false }]);
    assert.deepEqual(won[4], { at: 'b', tagged: true, tied: false });
    assert.deepEqual([won[3].tagged, won[3].tied], [false, true]);
    assert.equal(won[2].tagged, false, 'a は、もう2つ持っている');
    for (const id of ['a', 'b', 'c']) assert.equal(won.filter((w) => w.at === id).length, 2);
  }
  const ids = ['a', 'b', 'c', 'd'], rnd = () => Math.floor(Math.random() * 4);
  for (let r = 0; r < 300; r++) {
    const won = settleBids(ids, Object.fromEntries(ids.map((id) => [id, Array.from({ length: 8 }, rnd)])), 8);
    for (const id of ids) assert.equal(won.filter((w) => w.at === id).length, 2);
  }
  assert.equal(settleBids(ids, {}, 8).filter((w) => w.tagged).length, 0);
});

test('同額で流れたお宝は、同額だった本人には回らない', () => {
  for (let r = 0; r < 100; r++) {
    const won = settleBids(['a', 'b', 'c', 'd'], { a: [10, 0, 0, 0, 0, 0, 0, 0], b: [10, 0, 0, 0, 0, 0, 0, 0] }, 8);
    assert.ok(['c', 'd'].includes(won[0].at));
  }
});

test('3人から始まり、7人目は入れない。コインは10枚まで', () => {
  assert.ok(!setup(2).lead('START'));
  const g = setup(MAX_PLAYERS + 1);
  assert.equal(Object.keys(g.room.players).length, MAX_PLAYERS);
  assert.ok(g.lead('START'));
  const coins = (...list) => ({ coins: [...list, ...Array(12 - list.length).fill(0)] });
  for (const bad of [{}, { coins: [1] }, coins(11), coins(-1, 5), coins(0.5), coins('3')]) assert.ok(!g.say(1, 'BID', bad));
  assert.ok(g.say(1, 'BID', coins(5, 5)));
  assert.ok(!g.say(1, 'BID', coins(1)));
});

test('自分のドボンは本人に送らず、知っている人にだけ送る。入札は、そろうまで送らない', () => {
  const g = setup();
  g.rig();
  g.say(1, 'BID', { coins: [9, 0, 0, 0, 0, 0, 0, 0] });
  const v = g.view('P-1');
  assert.deepEqual([v.me.hit, v.me.knows], [4, { no: 3, item: 2 }]);
  const host = g.view('HOST-1');
  assert.equal(host.me, null);
  assert.ok([v, host].every((s) => s.items.every((i) => i.bids === null && i.fate === null) && s.players.every((p) => p.truth === null) && !JSON.stringify(s).includes('P-')));
  g.away.push('P-4');
  for (const n of [2, 3]) g.say(n, 'BID', { coins: Array(8).fill(0) });
  assert.equal(g.room.phase, 'BID');
  assert.ok(g.lead('CLOSE'));
  assert.deepEqual(g.view('P-2').items[0].bids, [{ no: 1, coins: 9 }]);
});

test('交換すると両方の札がはがれる。断られたら、もう一度選べる', () => {
  const g = setup();
  g.begin();
  assert.ok(g.room.items.every((i) => i.tagged));
  assert.ok(!g.say(2, 'OFFER', { give: 2, take: 0 }), '番ではない');
  assert.ok(!g.say(1, 'OFFER', { give: 2, take: 4 }), '持っていない');
  assert.ok(!g.say(1, 'OFFER', { give: 0, take: 1 }), '自分とは交換できない');
  assert.ok(!g.say(1, 'OFFER', { give: 0 }));
  assert.ok(g.say(1, 'OFFER', { give: 0, take: 4 }));
  assert.ok(!g.say(1, 'PASS'));
  assert.ok(!g.say(2, 'ANSWER', { yes: true }), '返事は相手だけ');
  assert.ok(g.say(3, 'ANSWER', { yes: false }));
  assert.deepEqual([g.room.turn, g.room.refused, g.room.items[4].at], [0, true, 'P-3']);
  g.swap(1, 0, 3, 4);
  assert.deepEqual([g.room.turn, g.room.items[4], g.view('P-1').now], [1, { ...g.room.items[4], at: 'P-1', tagged: false }, 2]);
  assert.deepEqual([g.room.items[0].tagged, g.room.items[1].tagged], [false, true]);
});

test('ろうそくは、1周するまで変わらず、最後の1周のあとは数え直さない', () => {
  const g = setup();
  g.begin();
  assert.equal(g.room.flames, 2); // P-1 は 1、P-4 は 7 を持っている
  g.swap(1, 1, 2, 3);
  for (const n of [2, 3]) { g.say(n, 'PASS'); assert.equal(g.view('HOST-1').flames, 2); }
  g.say(4, 'PASS');
  assert.equal(g.view('HOST-1').flames, 1);
  g.swap(1, 3, 2, 1);
  for (const n of [2, 3, 4]) g.say(n, 'PASS');
  assert.deepEqual([g.room.phase, g.room.items[1].at, g.view('HOST-1').flames], ['DAWN', 'P-1', 1]);
});

test('夜明け前に1つ捨てられる。没収と捨てた品は0点で、当たり+3、ふつう+1、ドボン−3', () => {
  const g = setup();
  g.begin();
  g.swap(1, 0, 3, 4); // P-1: 1👣(ドボン) 4(当たり) / P-3: 0(当たり) 5👣
  g.swap(2, 3, 4, 6); // P-2: 2👣 6(ドボン) / P-4: 3 7👣(ドボン)
  for (let t = 2; t < 4 * LAPS; t++) { assert.equal(g.room.phase, 'TURN'); g.say((t % 4) + 1, 'PASS'); }
  assert.equal(g.room.phase, 'DAWN');
  assert.ok(!g.say(1, 'DROP', { item: 0 }), '持っていない');
  assert.ok(g.say(1, 'DROP', { item: null }));
  assert.ok(!g.say(1, 'DROP', { item: 4 }));
  g.say(2, 'DROP', { item: null });
  g.say(3, 'DROP', { item: 0 });
  assert.ok(!JSON.stringify(g.view('HOST-1')).includes('"dropped":true'));
  g.say(4, 'DROP', { item: null });
  const v = g.view('HOST-1');
  assert.deepEqual(v.players.map((p) => p.truth.gain), [3, -3, 0, 1]);
  assert.deepEqual([v.items[1].fate, v.items[4].fate, v.items[6].fate, v.items[0].dropped], ['lost', 'hit', 'dud', true]);
  g.lead('START');
  assert.deepEqual(g.view('HOST-1').players.map((p) => p.score), [3, -3, 0, 1]);
  assert.equal(g.room.seats[0], 'P-2');
});

test('番の人や返事をする人が抜けたら、親機でとばせる。夜明け前は、両方持ち帰ったことになる', () => {
  const g = setup();
  g.begin();
  assert.ok(!g.lead('SKIP'));
  g.say(1, 'OFFER', { give: 0, take: 4 });
  g.away.push('P-3');
  assert.ok(g.lead('SKIP'));
  assert.deepEqual([g.room.offer, g.room.turn], [null, 0]);
  for (let t = 0; t < 4 * LAPS; t++) if (t % 4 === 2) assert.ok(g.lead('SKIP')); else g.say((t % 4) + 1, 'PASS');
  for (const n of [1, 2, 4]) g.say(n, 'DROP');
  assert.ok(g.lead('CLOSE'));
  assert.equal(g.room.phase, 'REVEAL');
});
