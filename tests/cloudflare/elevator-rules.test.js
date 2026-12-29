import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOORS, cpuPick, departIfReady, judge, newGame, play, viewFor } from '../../elevator/js/rules.js';

const PLAYERS = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, char: 'cat' }));
const pickAll = (game, counts) => {
  Object.entries(counts).forEach(([id, count]) => play(game, id, 'PICK', { count }));
  return departIfReady(game, () => true);
};

test('制限ちょうどなら、だれも落ちない', () => {
  assert.deepEqual(judge({ a: 5, b: 5, c: 10 }, 20).falls, []);
});

test('重すぎたら、軽くなるまで重い人から順に落ちる', () => {
  const result = judge({ a: 3, b: 9, c: 10, d: 8 }, 12);
  assert.deepEqual(result.falls, [['c'], ['b']]);
  assert.deepEqual(result.riding, ['a', 'd']);
  assert.deepEqual(result.order, ['a', 'd', 'b', 'c']);
});

test('同じ本数の人は一緒に落ちる。全員が同じなら全員落ちる', () => {
  assert.deepEqual(judge({ a: 7, b: 7, c: 2 }, 10).falls, [['a', 'b']]);
  assert.deepEqual(judge({ a: 10, b: 10, c: 10 }, 15).riding, []);
});

test('発表が終わるまで点は入らず、ほかの人の本数はスマホに届かない', () => {
  const game = newGame(PLAYERS);
  game.gs.limit = 16;
  play(game, 'a', 'PICK', { count: 9 });
  assert.equal(viewFor(game, 'HOST-1', true).picks, null);
  assert.equal(viewFor(game, 'b').my_pick, null);
  assert.deepEqual(viewFor(game, 'b').chosen, ['a']);
  assert.equal(departIfReady(game, () => true), false);
  pickAll(game, { b: 3, c: 4, d: 5 });
  assert.equal(game.phase, 'REVEAL');
  const phone = viewFor(game, 'a');
  assert.deepEqual([phone.picks, phone.result, phone.my_pick], [null, null, 9]);
  assert.ok(viewFor(game, 'HOST-1', true).result);
  assert.equal(game.gs.players[0].score, 0);
  play(game, 'HOST-1', 'SHOWN');
  assert.deepEqual(game.gs.players.map((p) => p.score), [-9, 3, 4, 5]);
  assert.equal(play(game, 'HOST-1', 'SHOWN'), false, '二重に届いても点は1回だけ');
});

test('おかしな本数や、参加していない人の操作は受け付けない', () => {
  const game = newGame(PLAYERS);
  for (const count of [0, 11, 2.5, '3', null]) assert.equal(play(game, 'a', 'PICK', { count }), false);
  assert.equal(play(game, 'x', 'PICK', { count: 3 }), false);
  assert.equal(play(game, 'a', 'SAY', { say: 99 }), false);
});

test('時間切れは本当に時間が来るまで受け付けず、決めなかった人は1本になる', () => {
  const game = newGame(PLAYERS);
  play(game, 'a', 'PICK', { count: 4 });
  assert.equal(play(game, 'b', 'TIMEOUT'), false);
  game.gs.timer_started_at -= 61;
  assert.equal(play(game, 'b', 'TIMEOUT'), true);
  assert.deepEqual(game.gs.picks, { a: 4, b: 1, c: 1, d: 1 });
});

test('最上階は2倍で、同点なら同時優勝', () => {
  const game = newGame(PLAYERS);
  for (let floor = 1; floor <= FLOORS; floor++) {
    assert.equal(game.gs.floor, floor);
    assert.equal(game.gs.bonus, floor === FLOORS ? 2 : 1);
    pickAll(game, { a: 2, b: 2, c: 1, d: 1 });
    play(game, 'HOST-1', 'SHOWN');
    play(game, 'HOST-1', 'NEXT');
  }
  assert.equal(game.phase, 'GAME_OVER');
  assert.equal(game.gs.players[0].score, 12);
  assert.deepEqual(game.gs.winners, ['a', 'b']);
});

test('CPUはいつも選べる本数を返す', () => {
  const { gs } = newGame(PLAYERS);
  for (let i = 0; i < 500; i++) { const n = cpuPick(gs, 'a'); assert.ok(Number.isInteger(n) && n >= 1 && n <= 10); }
});
