import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOORS, advanceIfReady, cpuFinal, cpuPick, cpuSay, judge, newGame, play, viewFor } from '../../elevator/js/rules.js';

const PLAYERS = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id, char: 'cat' }));
const pickAll = (game, counts) => {
  Object.entries(counts).forEach(([id, count]) => play(game, id, 'PICK', { count }));
  return advanceIfReady(game, () => true);
};
/** 1回目を選び、最終決定で変える分だけ changes に書く。 */
const wholeFloor = (game, counts, changes = {}) => { pickAll(game, counts); pickAll(game, { ...counts, ...changes }); };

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
  assert.equal(advanceIfReady(game, () => true), false);
  pickAll(game, { b: 3, c: 4, d: 5 });
  assert.equal(game.phase, 'FINAL');
  assert.equal(viewFor(game, 'HOST-1', true).picks, null);
  pickAll(game, { a: 9, b: 3, c: 4, d: 5 });
  assert.equal(game.phase, 'REVEAL');
  const phone = viewFor(game, 'a');
  assert.deepEqual([phone.picks, phone.result, phone.my_pick], [null, null, 9]);
  assert.ok(viewFor(game, 'HOST-1', true).result);
  assert.equal(game.gs.players[0].score, 0);
  play(game, 'HOST-1', 'SHOWN');
  assert.deepEqual(game.gs.players.map((p) => p.score), [-9, 3, 4, 10]);
  assert.equal(play(game, 'HOST-1', 'SHOWN'), false, '二重に届いても点は1回だけ');
});

test('おかしな本数や、参加していない人の操作は受け付けない', () => {
  const game = newGame(PLAYERS);
  for (const count of [0, 11, 2.5, '3', null]) assert.equal(play(game, 'a', 'PICK', { count }), false);
  assert.equal(play(game, 'x', 'PICK', { count: 3 }), false);
});

test('時間切れは本当に時間が来るまで受け付けず、決めなかった人は1本になる', () => {
  const game = newGame(PLAYERS);
  play(game, 'a', 'PICK', { count: 4 });
  assert.equal(play(game, 'b', 'TIMEOUT'), false);
  game.gs.timer_started_at -= 61;
  assert.equal(play(game, 'b', 'TIMEOUT'), true);
  assert.deepEqual(game.gs.picks, { a: 4, b: 1, c: 1, d: 1 });
  assert.equal(game.phase, 'FINAL');
  assert.equal(play(game, 'b', 'TIMEOUT'), false, '最終決定の時間はあらためて数える');
});

test('最上階は3倍で、同点なら同時優勝', () => {
  const game = newGame(PLAYERS);
  for (let floor = 1; floor <= FLOORS; floor++) {
    assert.equal(game.gs.floor, floor);
    assert.equal(game.gs.bonus, floor === FLOORS ? 3 : 1);
    wholeFloor(game, { a: 2, b: 2, c: 1, d: 1 });
    play(game, 'HOST-1', 'SHOWN');
    play(game, 'HOST-1', 'NEXT');
  }
  assert.equal(game.phase, 'GAME_OVER');
  assert.equal(game.gs.players[0].score, 14);
  assert.deepEqual(game.gs.winners, ['a', 'b']);
});

test('CPUはいつも選べる本数を返す', () => {
  const { gs } = newGame(PLAYERS);
  for (let i = 0; i < 500; i++) {
    gs.picks.a = cpuPick(gs, 'a');
    gs.says.b = cpuSay(gs, gs.picks.a);
    for (const n of [gs.picks.a, cpuFinal(gs, 'a')]) assert.ok(Number.isInteger(n) && n >= 1 && n <= 10);
  }
});

test('セリフは全員そろうまで見えず、そろったあとに本数だけ変えられる', () => {
  const game = newGame(PLAYERS);
  play(game, 'a', 'PICK', { count: 4, say: 0 });
  assert.deepEqual(viewFor(game, 'HOST-1', true).says, {});
  assert.equal(viewFor(game, 'a').my_say, 0);
  play(game, 'b', 'PICK', { count: 2, say: 99 });
  pickAll(game, { c: 2, d: 2 });
  assert.deepEqual(viewFor(game, 'b').says, { a: 0 });
  pickAll(game, { a: 7, b: 2, c: 2, d: 2 });
  assert.equal(game.phase, 'REVEAL');
  assert.equal(game.gs.picks.a, 7);
  assert.equal(game.gs.firsts.a, 4);
});

test('単独でいちばん多く乗りきると2倍、最下位なら3倍。重なっても大きいほうだけ', () => {
  const game = newGame(PLAYERS);
  game.gs.limit = 16;
  wholeFloor(game, { a: 5, b: 4, c: 3, d: 2 });
  assert.deepEqual(game.gs.result.gains, { a: 10, b: 4, c: 3, d: 2 });
  play(game, 'HOST-1', 'SHOWN');
  play(game, 'HOST-1', 'NEXT');
  assert.deepEqual(game.gs.underdogs, ['d']);
  game.gs.limit = 16;
  wholeFloor(game, { a: 1, b: 4, c: 4, d: 5 });
  assert.deepEqual(game.gs.result.gains, { a: 1, b: 4, c: 4, d: 15 });
  assert.equal(judge({ a: 4, b: 4, c: 1 }, 20).king, null);
});
