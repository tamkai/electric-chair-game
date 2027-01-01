import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CASES } from '../../mado/js/cases.js';
import { handle, newRoom, viewFor } from '../../mado/js/game.js';
import { SCENE, fits } from '../../mado/js/world.js';
import { judge } from '../../mado/tools/cases.mjs';

const host = { host: true }, ids = (n) => Array.from({ length: n }, (_, i) => `P-${i + 1}`);
function begin(n, pick = 0) {
  const room = newRoom(), here = ids(n);
  here.forEach((id, i) => assert.ok(handle(room, id, 'JOIN', { name: id }, { here: here.slice(0, i) })));
  handle(room, 'HOST-1', 'CASE', { n: pick }, { ...host, here });
  assert.ok(handle(room, 'HOST-1', 'START', {}, { ...host, here }));
  return { room, here, lead: (type, data) => handle(room, 'HOST-1', type, data, { ...host, here }) };
}

test('どの事件も、手がかりがすべて本当で、条件（調べずには決まらない、むだな手がかりがない、読みちがえると行き止まり）を満たす', () => {
  for (const { at, clues } of CASES) {
    assert.deepEqual([...at].sort(), [0, 1, 2, 3, 4, 5]);
    for (const c of clues) assert.ok(fits(at, c), JSON.stringify(c));
    assert.ok(judge(at, clues));
  }
  assert.equal(new Set(CASES.map((c) => c.at[SCENE])).size, CASES.length);
});

test('手がかりは2〜6人に残らず配られ、本人にだけ見える。正しい配置は真相まで出ない', () => {
  for (let n = 2; n <= 6; n++) {
    const { room, here } = begin(n);
    assert.equal(here.flatMap((id) => room.hands[id]).length, 8);
    assert.ok(here.every((id) => room.hands[id].length));
    const seen = viewFor(room, 'P-1', { here });
    assert.equal(seen.me.hand.length, room.hands['P-1'].length);
    assert.equal(seen.truth, null);
    assert.ok(!('hands' in seen));
    assert.ok(here.every((id) => viewFor(room, id, { here }).me.hand.every((c) => ['pond', 'back'].includes(c.type) || !('pos' in c))));
    assert.equal(viewFor(room, 'HOST-1', { here }).me, null);
  }
});

test('調べられるのは3回、同じ部屋は1回。跡は、手がかりのいちばん少ない人に届く', () => {
  const { room, lead } = begin(3);
  assert.ok(lead('SEARCH', { pos: 0 }));
  assert.equal(room.last.no, 3);
  assert.ok(!lead('SEARCH', { pos: 0 }));
  assert.ok(lead('SEARCH', { pos: 1 }) && lead('SEARCH', { pos: 2 }));
  assert.ok(!lead('SEARCH', { pos: 3 }));
});

test('全員正解で解決。1人でもちがえば、話し合いに戻れる。だれが正解したかは出さない', () => {
  const { room, here, lead } = begin(3), right = CASES[0].at[SCENE], say = (id, who) => handle(room, id, 'ANSWER', { who }, { here });
  lead('ASK');
  say('P-1', right); say('P-2', right); say('P-3', (right + 1) % 6);
  assert.equal(room.phase, 'SPLIT');
  assert.deepEqual([room.last.right, room.last.of], [2, 3]);
  assert.equal(viewFor(room, 'HOST-1', { here }).truth, null);
  lead('BACK'); lead('ASK');
  for (const id of here) say(id, right);
  assert.equal(room.phase, 'TRUTH');
  assert.equal(room.tries, 2);
  assert.deepEqual(viewFor(room, 'HOST-1', { here }).truth.at, CASES[0].at);
  lead('RESET');
  assert.deepEqual([room.phase, room.pick], ['LOBBY', 1]);
});

test('コマは置く・どかす・「？」を付ける。参加者や、おかしな値では動かない', () => {
  const { room, here, lead } = begin(2);
  assert.ok(lead('PUT', { who: 2, pos: 4 }) && lead('MAYBE', { who: 2 }));
  assert.deepEqual(room.board[2], { pos: 4, maybe: true });
  assert.ok(lead('PUT', { who: 2, pos: null }));
  assert.equal(room.board[2], null);
  for (const data of [{ who: 9, pos: 0 }, { who: 0, pos: 6 }, { who: '0', pos: 0 }, {}]) assert.ok(!lead('PUT', data));
  assert.ok(!handle(room, 'P-1', 'PUT', { who: 0, pos: 0 }, { here }));
});

test('いなくなった人を待たずに決められる', () => {
  const { room, here, lead } = begin(3);
  lead('ASK');
  for (const id of ['P-1', 'P-2']) handle(room, id, 'ANSWER', { who: CASES[0].at[SCENE] }, { here });
  assert.ok(!lead('CLOSE'));
  assert.ok(handle(room, 'HOST-1', 'CLOSE', {}, { ...host, here: ['P-1', 'P-2'] }));
  assert.equal(room.phase, 'TRUTH');
});
