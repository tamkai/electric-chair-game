import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newGame, play, viewFor } from '../../static/js/rules.js';

const PLAYERS = [{ player_id: 'P-1', name: 'カイ' }, { player_id: 'P-2', name: 'ミナ' }];
const begin = () => {
  const game = newGame(PLAYERS, { defense_time: 60, attack_time: 120 });
  play(game, 'HOST-1', 'START_ROUND');
  return game;
};
/** 1回分を進める。 */
const round = (game, trap, seat) => {
  const { defender_id: d, attacker_id: a } = game.gs;
  play(game, d, 'SELECT_CHAIR', { chair_number: trap });
  play(game, d, 'CONFIRM_SELECTION');
  play(game, a, 'SELECT_CHAIR', { chair_number: seat });
  play(game, a, 'CONFIRM_SELECTION');
  play(game, d, 'EXECUTE_SHOCK');
};

test('時間切れは本当に時間が来るまで受け付けず、二重に届いても次の番を飛ばさない', () => {
  const game = begin();
  assert.equal(play(game, 'P-1', 'TIMEOUT'), false);
  game.gs.timer_started_at -= 61;
  assert.equal(play(game, 'P-1', 'TIMEOUT'), true);
  assert.equal(game.phase, 'ATTACK_SELECT');
  assert.equal(play(game, 'P-2', 'TIMEOUT'), false);
});

test('結果が出るまで、仕掛けた場所は本人にしか届かない', () => {
  const game = begin();
  const { attacker_id, defender_id } = game.gs;
  play(game, defender_id, 'SELECT_CHAIR', { chair_number: 7 });
  for (const who of [attacker_id, 'HOST-1', 'P-watching']) assert.equal(viewFor(game, who).trapped_chair, null);
  assert.equal(viewFor(game, defender_id).trapped_chair, 7);
});

test('番でない人の操作や、もうないイスは受け付けない', () => {
  const game = begin();
  assert.equal(play(game, game.gs.attacker_id, 'SELECT_CHAIR', { chair_number: 3 }), false);
  round(game, 1, 12);
  play(game, 'P-1', 'NEXT_ROUND');
  assert.equal(play(game, game.gs.defender_id, 'SELECT_CHAIR', { chair_number: 12 }), false);
});

test('感電で0点に戻り、3回目で負ける', () => {
  const game = begin();
  const loser = game.gs.attacker_id;
  for (const [trap, seat] of [[1, 5], [1, 2], [6, 6], [1, 3], [6, 6], [1, 4], [6, 6]]) {
    round(game, trap, seat);
    play(game, 'P-1', 'NEXT_ROUND');
  }
  assert.equal(game.phase, 'GAME_OVER');
  assert.equal(game.gs.win_reason, '電流3回');
  assert.notEqual(game.gs.winner_id, loser);
  assert.equal(viewFor(game, loser)[loser === 'P-1' ? 'player1_score' : 'player2_score'], 0);
});
