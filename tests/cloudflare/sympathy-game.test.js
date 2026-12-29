import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QUESTIONS } from '../../sympathy/js/questions.js';
import { ANSWER_SECONDS, handle, newRoom, normalize, viewFor, wordsOf } from '../../sympathy/js/game.js';

/** 人数ぶんの参加者がいる部屋。lead は親機、say は参加者の操作。 */
function setup(count = 4, options = {}) {
  const room = newRoom();
  const ids = Array.from({ length: count }, (_, i) => `P-${i + 1}`);
  const at = (host) => ({ host, here: Object.keys(room.players) });
  const g = {
    room, ids,
    lead: (type, data = {}) => handle(room, 'HOST-1', type, data, at(true)),
    say: (id, type, data = {}) => handle(room, id, type, data, at(false)),
    view: (id) => viewFor(room, id, at(id.startsWith('HOST-'))),
    answers(texts) { texts.forEach((text, i) => { assert.ok(g.say(ids[i], 'ANSWER', { text })); room.answers[ids[i]] && (room.answers[ids[i]].at = i); }); },
    round(texts) { g.answers(texts); assert.equal(room.phase, 'GROUP'); g.lead('DECIDE'); return room.result; },
    scores: () => ids.map((id) => room.players[id].score),
  };
  for (const id of ids) g.say(id, 'JOIN', { name: id });
  g.lead('OPTIONS', options);
  g.lead('START');
  return g;
}

test('表記の揺れは同じ答え、別の言葉は別の答え', () => {
  for (const [a, b] of [['リンゴ', 'りんご！'], ['ＡＢＣ', 'abc'], ['お 寿司', 'お寿司']]) assert.equal(normalize(a), normalize(b));
  assert.notEqual(normalize('ビール'), normalize('ビル'));
  assert.notEqual(normalize('！'), '');
});

test('まとめた答えは、書いた人が多い言葉と書き方で見せる', () => {
  assert.deepEqual(wordsOf(['包丁', 'ないふ', 'ナイフ', 'ナイフ'].map((text) => ({ text }))), ['ナイフ', '包丁']);
});

test('お題は重複せず、CPUの候補がある', () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.text)).size, QUESTIONS.length);
  for (const q of QUESTIONS) assert.ok(q.answers.length >= 3 && q.answers.every(Boolean), q.text);
});

test('多数派に1点、いちばん早い人にもう1点、1人だけの人に爆弾', () => {
  const g = setup();
  const result = g.round(['りんご', 'リンゴ', 'りんご', '梨']);
  assert.deepEqual(g.scores(), [2, 1, 1, 0]);
  assert.equal(result.fastest, 1);
  assert.equal(g.room.bomb, 'P-4');
});

test('全員ばらばらなら誰にも入らない。同数で並んだら両方に入る', () => {
  const g = setup(4, { speed: false });
  g.round(['a', 'b', 'c', 'd']);
  assert.deepEqual(g.scores(), [0, 0, 0, 0]);
  const holder = g.room.bomb;
  assert.ok(holder);
  g.lead('NEXT');
  g.round(['a', 'a', 'b', 'b']);
  assert.deepEqual(g.scores(), [1, 1, 1, 1]);
  assert.equal(g.room.bomb, holder); // 1人だけの人がいなければ動かない
});

test('爆弾を持っていると目標点でも勝てず、手放せば勝てる', () => {
  const g = setup(4, { goal: 5, speed: false });
  g.room.players['P-1'].score = 4;
  g.room.bomb = 'P-1';
  assert.deepEqual(g.round(['a', 'a', 'a', 'a']).winners, []);
  g.lead('NEXT');
  assert.deepEqual(g.round(['a', 'a', 'a', 'b']).winners, [1]);
  g.lead('NEXT');
  assert.equal(g.room.phase, 'GAME_OVER');
  g.lead('START');
  assert.deepEqual(g.scores(), [0, 0, 0, 0]);
});

test('親機でまとめ直せて、発表のあとでも得点が二重に入らない', () => {
  const g = setup(4, { speed: false });
  g.answers(['水', 'ウォーター', 'お茶', 'お茶']);
  const card = (text) => g.view('HOST-1').cards.find((c) => c.text === text);
  g.lead('MERGE', { from: card('水').group, to: card('ウォーター').group });
  g.lead('DECIDE');
  assert.deepEqual(g.scores(), [1, 1, 1, 1]);
  g.lead('REGROUP');
  assert.deepEqual(g.scores(), [0, 0, 0, 0]);
  g.lead('SPLIT', { group: card('水').group });
  g.lead('DECIDE');
  assert.deepEqual(g.scores(), [0, 0, 1, 1]);
  assert.equal(g.lead('MERGE', { from: 1, to: 99 }), false);
});

test('シャッフルは答えを入れ替え、1人1回だけ使える', () => {
  const g = setup(5);
  g.say('P-1', 'ANSWER', { text: 'a', shuffle: true });
  for (const [i, text] of ['b', 'c', 'd', 'e'].entries()) g.say(`P-${i + 2}`, 'ANSWER', { text });
  assert.deepEqual(g.room.cards.map((c) => c.text).sort(), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(g.room.shuffledBy, [1]);
  g.lead('DECIDE'); g.lead('NEXT');
  g.say('P-1', 'ANSWER', { text: 'a', shuffle: true });
  assert.equal(g.room.answers['P-1'].shuffle, false);
});

test('発表まで、ほかの人の答えは見えない。親機にも名前は届かない', () => {
  const g = setup();
  g.say('P-1', 'ANSWER', { text: 'ひみつ' });
  assert.ok(!JSON.stringify(g.view('P-2')).includes('ひみつ'));
  assert.ok(!JSON.stringify(g.view('HOST-1')).includes('ひみつ'));
  for (const id of ['P-2', 'P-3', 'P-4']) g.say(id, 'ANSWER', { text: 'x' });
  assert.deepEqual(g.view('P-2').cards, []);
  assert.deepEqual(Object.keys(g.view('HOST-1').cards[0]), ['id', 'text', 'group']);
});

test('時間切れは本当に時間が来たときだけ。誰も答えなくても進める', () => {
  const g = setup();
  assert.equal(g.say('P-1', 'TIMEOUT'), false);
  g.room.startedAt -= ANSWER_SECONDS + 1;
  assert.ok(g.say('P-1', 'TIMEOUT'));
  assert.equal(g.room.phase, 'RESULT');
  assert.deepEqual(g.room.result.groups, []);
  assert.ok(g.lead('NEXT', { question: '自分で書いたお題' }));
  assert.equal(g.room.question, '自分で書いたお題');
});
