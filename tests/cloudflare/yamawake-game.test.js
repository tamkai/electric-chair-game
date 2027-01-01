import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealSecrets, handle, LAPS, MAX_PLAYERS, newRoom, SIZES, viewFor } from '../../yamawake/js/game.js';

/** 4人。P-1 が壺0と1、P-2 が2と3、P-3 が4、P-4 が5を持つ。当たりは P-1 と P-2 が4、P-3 と P-4 が0。 */
function setup(count = 4) {
  const room = newRoom(), away = [];
  const at = (host) => ({ host, here: Object.keys(room.players).filter((id) => !away.includes(id)) });
  const g = {
    room, away,
    lead: (type) => handle(room, 'HOST-1', type, {}, at(true)),
    say: (n, type, data = {}) => handle(room, `P-${n}`, type, data, at(false)),
    view: (id) => viewFor(room, id, at()),
    begin() {
      assert.ok(g.lead('START'));
      ['P-1', 'P-1', 'P-2', 'P-2', 'P-3', 'P-4'].forEach((id, i) => { room.items[i].at = id; });
      Object.assign(room, {
        hit: { 'P-1': 4, 'P-2': 4, 'P-3': 0, 'P-4': 0 }, dud: { 'P-1': 1, 'P-2': 5, 'P-3': 2, 'P-4': 3 },
        hitBy: { 'P-1': 'P-2', 'P-2': 'P-3', 'P-3': 'P-4', 'P-4': 'P-1' }, dudBy: { 'P-1': 'P-3', 'P-2': 'P-4', 'P-3': 'P-1', 'P-4': 'P-2' },
      });
      assert.ok(g.lead('BEGIN'));
    },
  };
  for (let i = 1; i <= count; i++) g.say(i, 'JOIN', { name: `P${i}` });
  return g;
}

test('配り方：持つのは1〜2つ、最初はだれも当たりを持たず、秘密は自分以外の別々の2人が知る', () => {
  for (const n of [3, 4, 5, 6]) {
    const ids = Array.from({ length: n }, (_, i) => `P-${i}`);
    for (let r = 0; r < 200; r++) {
      const { at, hit, dud, hitBy, dudBy } = dealSecrets(ids);
      assert.equal(at.length, SIZES[n].items);
      for (const id of ids) {
        assert.ok([1, 2].includes(at.filter((x) => x === id).length));
        assert.notEqual(at[hit[id]], id);
        assert.notEqual(hit[id], dud[id]);
        assert.equal(new Set([id, hitBy[id], dudBy[id]]).size, 3);
        assert.ok(ids.filter((x) => hit[x] === hit[id]).length <= 2);
      }
      assert.equal(new Set(Object.values(hit)).size, SIZES[n].hits);
      assert.deepEqual([new Set(Object.values(hitBy)).size, new Set(Object.values(dudBy)).size], [n, n]);
    }
  }
});

test('3人から始まり、7人目は入れない', () => {
  assert.ok(!setup(2).lead('START'));
  const g = setup(MAX_PLAYERS + 1);
  assert.equal(Object.keys(g.room.players).length, MAX_PLAYERS);
  assert.ok(g.lead('START'));
});

test('本人に届くのは、ほかの人の秘密だけ。親機には何も届かない', () => {
  const g = setup();
  g.begin();
  assert.deepEqual(g.view('P-1').me.knows, { hit: { no: 4, item: 0 }, dud: { no: 3, item: 2 } });
  const host = g.view('HOST-1');
  assert.equal(host.me, null);
  assert.ok(host.players.every((p) => p.truth === null));
  for (const id of ['P-1', 'HOST-1']) assert.ok(!JSON.stringify(g.view(id)).includes('P-'));
});

test('全員が秘密を見たら、最初の番になる', () => {
  const g = setup();
  g.lead('START');
  for (const n of [1, 2, 3, 4]) { assert.equal(g.room.phase, 'LOOK'); g.say(n, 'READY'); }
  assert.equal(g.view('P-1').now, 1);
});

test('交換は、番の人が持ちかけ、相手が受けたら成立して次の番へ。断られたら、もう一度選べる', () => {
  const g = setup();
  g.begin();
  assert.ok(!g.say(2, 'OFFER', { give: 2, take: 0 }), '番ではない');
  assert.ok(!g.say(1, 'OFFER', { give: 2, take: 4 }), '持っていない物は出せない');
  assert.ok(!g.say(1, 'OFFER', { give: 0, take: 1 }), '自分とは交換できない');
  assert.ok(g.say(1, 'OFFER', { give: 1, take: 4 }));
  assert.ok(!g.say(1, 'PASS'));
  assert.ok(!g.say(2, 'ANSWER', { yes: true }), '返事は相手だけ');
  assert.ok(g.say(3, 'ANSWER', { yes: false }));
  assert.deepEqual([g.room.turn, g.room.refused, g.room.items[4].at], [0, true, 'P-3']);
  assert.ok(g.say(1, 'OFFER', { give: 1, take: 4 }));
  assert.ok(g.say(1, 'CANCEL'));
  g.say(1, 'OFFER', { give: 1, take: 4 });
  assert.ok(g.say(3, 'ANSWER', { yes: true }));
  assert.deepEqual([g.room.turn, g.room.items[4].at, g.room.items[1].at, g.view('P-1').now], [1, 'P-1', 'P-3', 2]);
});

test('渡せるのは、2つ持つ人から1つの人へだけ', () => {
  const g = setup();
  g.begin();
  assert.ok(!g.say(1, 'OFFER', { give: 0, to: 2 }), '相手が2つ持っている');
  assert.ok(!g.say(1, 'OFFER', { give: 0, to: 9 }));
  assert.ok(g.say(1, 'OFFER', { give: 0, to: 3 }));
  g.say(3, 'ANSWER', { yes: true });
  g.say(2, 'PASS');
  g.say(3, 'PASS');
  assert.ok(!g.say(4, 'OFFER', { give: 5, to: 1 }), '1つしかない');
});

test('2周で公開。当たりを持っていても、ドボンがあれば負け。勝ちは次の回へ積み上がる', () => {
  const g = setup();
  g.begin();
  g.say(1, 'OFFER', { give: 0, take: 4 }); g.say(3, 'ANSWER', { yes: true }); // P-1 は当たり4とドボン1、P-3 は当たり0
  for (const n of [2, 3, 4, 1, 2, 3]) { assert.ok(g.say(n, 'PASS')); assert.equal(g.room.phase, 'TURN'); }
  g.say(4, 'PASS');
  assert.equal(g.room.turn, 4 * LAPS);
  const v = g.view('HOST-1');
  assert.deepEqual(v.players.map((p) => p.truth.win), [false, false, true, false]);
  assert.deepEqual(v.players[0].truth, { hit: 4, dud: 1, hitBy: 2, dudBy: 3, win: false });
  g.lead('START');
  assert.deepEqual(g.view('HOST-1').players.map((p) => p.score), [0, 0, 1, 0]);
  g.lead('BEGIN');
  assert.equal(g.view('HOST-1').now, 2);
});

test('番の人や返事をする人が抜けたら、親機でとばせる', () => {
  const g = setup();
  g.begin();
  assert.ok(!g.lead('SKIP'));
  g.say(1, 'OFFER', { give: 0, take: 4 });
  g.away.push('P-3');
  assert.ok(g.lead('SKIP'));
  assert.deepEqual([g.room.offer, g.room.turn], [null, 0]);
  g.away.push('P-1');
  assert.ok(g.lead('SKIP'));
  assert.equal(g.room.turn, 1);
});
