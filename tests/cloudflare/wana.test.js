import assert from 'node:assert/strict';
import test from 'node:test';
import { HAND_IDS, legal, actor, newRound, pickPool, step, viewFor } from '../../wana/js/rules.js';
import { Mind, choosePlacement } from '../../wana/js/cpu.js';

const start = (over = {}) => newRound({ traps: [[3, 8], [2, 9]], hands: ['peek', 'peek'], first: 0, ...over });
const run = (s, ...list) => { const seen = []; for (const a of list) step(s, typeof a === 'number' ? { type: 'move', to: a } : typeof a === 'string' ? { type: a } : a, (e) => seen.push(e)); return seen; };

test('相手の罠で2、倍で4。降りると1で、罠があったかは伝えない', () => {
  let s = start(); run(s, 2, 'pass'); assert.deepEqual(s.hp, [3, 5]);
  s = start(); run(s, 2, 'double', 'accept'); assert.deepEqual(s.hp, [1, 5]);
  s = start(); const seen = run(s, 2, 'double', 'fold'); assert.deepEqual(s.hp, [4, 5]);
  assert.deepEqual(seen.at(-1), { type: 'fold', p: 0, at: 2, n: 1 });
  s = start(); run(s, 1, 'double', 'accept'); assert.deepEqual(s.hp, [5, 4]);
  assert.equal(s.doubles[1], 1);
});

test('自分の罠も痛い。毒を薬に・道連れ・倍返しは1回だけ', () => {
  let s = start(); run(s, 3, 'pass'); assert.deepEqual(s.hp, [3, 5]);
  s = start({ hands: ['medicine', 'peek'] }); run(s, 3, 'double', 'accept'); assert.deepEqual(s.hp, [7, 5]); assert.ok(s.used[0]);
  s = start({ hands: ['tie', 'peek'] }); run(s, 2, 'pass'); assert.deepEqual(s.hp, [3, 4]);
  s = start({ hands: ['counter', 'peek'] }); run(s, 2, 'double', 'accept'); assert.deepEqual(s.hp, [5, 1]);
  s = start({ hands: ['counter', 'peek'] }); run(s, 1, 'double', 'accept'); assert.deepEqual(s.hp, [5, 3]);
});

test('足かせ・待った・見破り・のぞき見・罠ずらし', () => {
  let s = start({ hands: ['shackle', 'peek'] }); run(s, 'shackle', 1, 'pass');
  assert.deepEqual(legal(s).filter((a) => a.type === 'move').map((a) => a.to), [2, 3]);
  s = start({ hands: ['peek', 'stop'] }); run(s, 1, 'stop');
  assert.equal(actor(s), 0); assert.deepEqual(legal(s).filter((a) => a.type === 'move').map((a) => a.to), [2, 3]);
  s = start({ hands: ['spot', 'peek'] }); run(s, { type: 'spot', at: 9 }); assert.deepEqual(s.hp, [5, 1]); assert.deepEqual(s.traps[1], [2, 0]);
  s = start({ hands: ['spot', 'peek'] }); run(s, { type: 'spot', at: 5 }); assert.deepEqual(s.hp, [4, 5]);
  s = start(); const seen = run(s, 'peek'); assert.deepEqual(s.known[0], [2, 9]); assert.deepEqual(seen, [{ type: 'peek', p: 0 }]);
  s = start({ hands: ['shift', 'peek'] }); assert.deepEqual(run(s, { type: 'shift', from: 3, to: 5 }), []); assert.deepEqual(s.traps[0], [5, 8]);
});

test('ゴールは1ダメージ。同じライフならゴールした人の勝ち', () => {
  const end = (hp) => { const s = start(); s.pos = 12; s.hp = hp; run(s, 13); return s.winner; };
  assert.equal(end([3, 4]), 0); assert.equal(end([3, 5]), 1); assert.equal(end([1, 1]), 0);
});

test('相手に渡す状態に、罠・裏の手・のぞき見の結果が入らない', () => {
  const s = start({ hands: ['shift', 'medicine'] }); s.used[1] = true; s.known[1] = [3];
  const v = viewFor(s, 0);
  for (const key of ['traps', 'hand', 'used', 'known']) assert.equal(v[key][1], null);
});

test('CPU同士で、どの組み合わせでも最後まで終わる', () => {
  for (let i = 0; i < 60; i++) {
    const pool = pickPool(); const s = newRound({ traps: [0, 1].map(() => choosePlacement(start().rules)), hands: [pool[i % 3], pool[(i >> 1) % 3]], first: i % 2 });
    const minds = [0, 1].map((me) => new Mind({ me, pool, rules: s.rules, tries: 40 }));
    let n = 0;
    while (s.phase !== 'OVER') {
      assert.ok(++n < 80);
      const p = actor(s), views = [viewFor(s, 0), viewFor(s, 1)], a = minds[p].choose(views[p]), seen = [];
      step(s, a, (e) => seen.push(e));
      if (a.type !== 'shift') for (const m of [0, 1]) minds[m].observe(views[m], a, seen, a.type === 'peek' && m === p ? s.known[p] : null);
    }
    assert.ok([0, 1].includes(s.winner));
  }
  assert.equal(HAND_IDS.length, 8);
});
