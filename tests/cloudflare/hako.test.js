import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RULES, TRICKS, dealTricks, left, legal, newGame, step } from '../../hako/js/rules.js';
import { Cpu } from '../../hako/js/cpu.js';

const game = (box, over = {}) => Object.assign(newGame(), { box, row: ['fish', 'bomb', 'fish', 'bomb'] }, over);

test('自分で開けた魚は1匹、つき返された魚は3匹、ドカンは開けた人が痛い', () => {
  let s = game('fish'); step(s, 'open'); assert.deepEqual(s.fish, [1, 0]); assert.equal(s.turn, 1);
  s = game('fish'); step(s, 'pass'); step(s, 'push'); assert.deepEqual(s.fish, [RULES.bonus, 0]);
  s = game('bomb'); step(s, 'pass'); step(s, 'open'); assert.deepEqual(s.hp, [3, 2]);
  s = game('bomb'); step(s, 'pass'); step(s, 'push'); assert.deepEqual(s.hp, [2, 3]);
});

test('魚5匹かドカン3回で終わり、終わったら動けない', () => {
  let s = game('fish', { fish: [4, 0] }); step(s, 'open'); assert.equal(s.winner, 0); assert.deepEqual(legal(s), []);
  s = game('bomb', { hp: [3, 1] }); step(s, 'pass'); step(s, 'open'); assert.equal(s.winner, 0);
});

test('残りの中身が1種類になったら、8箱に並べなおす', () => {
  const s = game('bomb', { row: ['fish', 'fish'] });
  step(s, 'pass'); assert.equal(step(s, 'open').redeal, true);
  assert.deepEqual(left(s), { n: RULES.boxes, b: RULES.bombs });
});

test('裏の手は決まった場面で1回だけ使える', () => {
  let s = game('bomb', { tricks: ['nail', 'guard'] });
  step(s, 'nail'); assert.deepEqual(legal(s), ['open', 'guard']);
  step(s, 'guard'); assert.deepEqual(s.hp, [3, 3]); assert.deepEqual(s.used, [true, true]);
  s = game('fish', { tricks: ['again', null] });
  step(s, 'again'); step(s, 'open'); assert.equal(s.turn, 0); assert.ok(!legal(s).includes('again'));
  for (let i = 0; i < 50; i++) assert.equal(new Set(dealTricks().map((k) => TRICKS[k].when)).size, 2);
});

test('CPUは、まだ知らない箱の中身を見て決めない', () => {
  const pick = (box) => { const row = box === 'fish' ? ['bomb', 'fish', 'bomb'] : ['fish', 'fish', 'bomb']; const s = game(box, { row }); step(s, 'pass'); return new Cpu(1, () => 0.4).reply(s, 'fish'); };
  assert.deepEqual(pick('fish'), pick('bomb'));
});
