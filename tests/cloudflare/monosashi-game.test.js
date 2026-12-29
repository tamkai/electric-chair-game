import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIN_GAP, drawNumbers, handle, heartsFor, isNumber, newRoom, viewFor } from '../../monosashi/js/game.js';
import { QUESTIONS } from '../../monosashi/js/questions.js';

/** 人数ぶんの参加者がいて、P-1 から順に numbers を持っている部屋。 */
function setup(numbers, options = {}) {
  const room = newRoom();
  const ids = numbers.map((_, i) => `P-${i + 1}`);
  const at = (host) => ({ host, here: Object.keys(room.players) });
  const g = {
    room, ids,
    lead: (type, data = {}) => handle(room, 'HOST-1', type, data, at(true)),
    say: (id, type, data = {}) => handle(room, id, type, data, at(false)),
    view: (id) => viewFor(room, id, at(id.startsWith('HOST-'))),
    give(list) { list.forEach((n, i) => { room.cards[ids[i]].number = n; }); },
    words() { for (const id of ids) assert.ok(g.say(id, 'WORD', { text: 'ことば' })); assert.equal(room.phase, 'PLAY'); },
    play(id) { room.busyUntil = 0; return g.say(id, 'PLAY'); },
    states: () => ids.map((id) => room.cards[id].state),
  };
  for (const id of ids) g.say(id, 'JOIN', { name: id });
  g.lead('OPTIONS', options);
  g.lead('START');
  g.give(numbers);
  return g;
}

test('配る数字は1〜100で、必ず離れている', () => {
  for (let i = 0; i < 2000; i++) {
    const n = drawNumbers(3 + i % 8).sort((a, b) => a - b);
    assert.ok(n[0] >= 1 && n.at(-1) <= 100);
    n.slice(1).forEach((v, j) => assert.ok(v - n[j] >= MIN_GAP));
  }
});

test('お題は重複せず、両端とCPUの言葉がある。言葉は数字だけではない', () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.text)).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.ok(q.low && q.high && q.words.length >= 7, q.text); // CPUは最大5人
    for (const [word, at] of q.words) assert.ok(word.length <= 16 && !isNumber(word) && at >= 1 && at <= 100, `${q.text} ${word}`);
  }
});

test('数字だけの言葉は受け付けない', () => {
  for (const text of ['53', '５３', '五十三', '約50', '80%']) assert.ok(isNumber(text), text);
  for (const text of ['100円ショップ', '十五夜', '一輪車']) assert.ok(!isNumber(text), text);
  const g = setup([10, 50, 90]);
  assert.equal(g.say('P-1', 'WORD', { text: '10' }), false);
});

test('小さい順に出せたらまちがいなし。最後の1枚は自動で並ぶ', () => {
  const g = setup([50, 10, 90]);
  g.words();
  assert.ok(g.play('P-2'));
  assert.ok(g.play('P-1'));
  assert.equal(g.room.phase, 'RESULT');
  assert.deepEqual(g.states(), ['ok', 'ok', 'ok']);
  assert.equal(g.room.hearts, heartsFor(3));
});

test('早く出すとハートが1つ減り、小さい人は飛ばされる。次がノーミスなら1つ戻る', () => {
  const g = setup([50, 10, 20, 90, 95]);
  g.words();
  g.play('P-1');
  assert.deepEqual(g.states(), ['early', 'passed', 'passed', 'hand', 'hand']);
  assert.deepEqual(g.room.last.passed.map((c) => c.number), [10, 20]);
  assert.equal(g.room.hearts, 2);
  assert.equal(g.play('P-2'), false); // 飛ばされた札はもう出せない
  g.play('P-4');
  assert.equal(g.room.phase, 'RESULT');
  g.lead('NEXT');
  g.give([1, 11, 21, 31, 41]);
  g.words();
  for (const id of ['P-1', 'P-2', 'P-3', 'P-4']) g.play(id);
  assert.equal(g.room.hearts, 3);
});

test('ハートがなくなるとそこで終わり。残りの数字も見せる', () => {
  const g = setup([10, 20, 30, 40, 50, 60]);
  g.words();
  g.room.hearts = 1;
  g.play('P-3');
  assert.equal(g.room.phase, 'RESULT');
  assert.deepEqual(g.states(), ['passed', 'passed', 'early', 'left', 'left', 'left']);
  g.lead('NEXT');
  assert.equal(g.room.phase, 'GAME_OVER');
});

test('演出の間は、次のカードを出せない', () => {
  const g = setup([10, 50, 70, 90]);
  g.words();
  assert.ok(g.play('P-1'));
  assert.equal(g.say('P-2', 'PLAY'), false);
});

test('手元の数字は本人にしか届かない。言葉は全員そろうまで親機にも見せない', () => {
  const g = setup([11, 57, 93]);
  g.say('P-1', 'WORD', { text: 'ひみつ' });
  assert.ok(!JSON.stringify(g.view('HOST-1')).includes('ひみつ'));
  g.say('P-2', 'WORD', { text: 'b' }); g.say('P-3', 'WORD', { text: 'c' });
  for (const who of ['HOST-1', 'P-1']) assert.deepEqual(g.view(who).players.map((p) => p.card.number), [null, null, null]);
  assert.equal(g.view('P-2').me.number, 57);
  assert.ok(g.view('HOST-1').players[0].card.word);
});

test('言葉を書かない人がいても親機で進められ、切れた人のカードは親機で出せる', () => {
  const g = setup([10, 50, 90]);
  g.say('P-2', 'WORD', { text: 'まんなか' });
  assert.ok(g.lead('OPEN'));
  assert.equal(g.say('P-2', 'PLAY_FOR', { no: 1 }), false);
  assert.ok(g.lead('PLAY_FOR', { no: 1 }));
  assert.equal(g.room.cards['P-1'].state, 'ok');
});

test('途中参加の人は、次のお題から数字をもらう', () => {
  const g = setup([10, 50, 90]);
  handle(g.room, 'P-9', 'JOIN', { name: '9' }, { host: false, here: [...g.ids, 'P-9'] });
  assert.equal(g.view('P-9').me.number, null);
  g.words(); g.play('P-1'); g.play('P-2');
  g.lead('NEXT');
  assert.ok(g.view('P-9').me.number);
});

test('CPUは時間が来たら出し、最後まで止まらない', () => {
  for (let i = 0; i < 200; i++) {
    const room = newRoom(), lead = (type, data = {}) => handle(room, 'HOST-1', type, data, { host: true, here: Object.keys(room.players) });
    for (let n = 0; n < 5; n++) lead('ADD_CPU');
    lead('START');
    while (room.phase !== 'GAME_OVER') {
      if (room.phase === 'WORD') lead('OPEN');
      if (room.phase === 'PLAY') { assert.equal(lead('TICK'), false); room.cpuAt = 1; room.busyUntil = 0; assert.ok(lead('TICK')); }
      if (room.phase === 'RESULT') lead('NEXT');
    }
    assert.ok(room.history.length <= 3);
  }
});
