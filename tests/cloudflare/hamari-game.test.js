import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANSWER_SECONDS, BLANK, HAND, handle, newRoom, toQuestion, viewFor } from '../../hamari/js/game.js';
import { QUESTIONS, WORDS } from '../../hamari/js/words.js';

/** 人数ぶんの参加者がいて、P-1 が親の1問目。 */
function setup(count = 4, cpus = 0) {
  const room = newRoom();
  const g = {
    room, away: [],
    at: (host) => ({ host, here: Object.keys(room.players).filter((id) => !g.away.includes(id)) }),
    lead: (type, data = {}) => handle(room, 'HOST-1', type, data, g.at(true)),
    say: (id, type, data = {}) => handle(room, id, type, data, g.at(false)),
    view: (id) => viewFor(room, id, g.at(id.startsWith('HOST-'))),
    writers: () => Object.keys(room.players).filter((id) => id !== room.reader && !id.startsWith('CPU-')),
    answers() { for (const id of g.writers()) assert.ok(g.say(id, 'ANSWER', { text: `答え${id}` })); assert.equal(room.phase, 'OPEN'); },
    open() { for (const { id } of room.cards) assert.ok(g.say(room.reader, 'OPEN', { id })); },
    choose(match) { g.answers(); g.open(); assert.ok(g.say(room.reader, 'PICK', { id: room.cards.find(match).id })); return room.result; },
    scores: () => Object.values(room.players).map((p) => p.score),
  };
  for (let i = 1; i <= count; i++) g.say(`P-${i}`, 'JOIN', { name: `P${i}` });
  for (let i = 0; i < cpus; i++) g.lead('ADD_CPU');
  const { random } = Math;
  Math.random = () => 0;
  g.lead('START');
  Math.random = random;
  assert.equal(room.reader, 'P-1');
  return g;
}
const by = (id) => (c) => c.by.includes(id);
const stray = (c) => !c.by.length;

test('お題は空欄が1つで重複なし。言葉も重複なし', () => {
  assert.equal(new Set(QUESTIONS).size, QUESTIONS.length);
  assert.equal(new Set(WORDS).size, WORDS.length);
  for (const q of QUESTIONS) assert.equal(q.split(BLANK).length, 2, q);
  assert.ok(WORDS.length > 9 * HAND * 2);
});

test('自分で書いたお題は、空欄を1つにそろえる', () => {
  assert.equal(toQuestion('社長の〇〇がすごい'), '社長の＿がすごい');
  assert.equal(toQuestion('社長の秘密は'), '社長の秘密は＿');
  assert.equal(toQuestion('__と＿＿'), '＿と');
  assert.equal(toQuestion('  '), '');
});

test('親以外に8つずつ、重ならない言葉を配る。親は答えられない', () => {
  const g = setup(10);
  const hands = Object.values(g.room.hands).flat();
  assert.equal(hands.length, 9 * HAND);
  assert.equal(new Set(hands).size, hands.length);
  assert.equal(g.say('P-1', 'ANSWER', { text: 'x' }), false);
  assert.equal(g.say('P-11', 'JOIN', { name: '11' }), false);
});

test('選ばれた人に1枚、親は参加順に回る', () => {
  const g = setup();
  assert.deepEqual(g.choose(by('P-3')).gains, { 3: 1 });
  assert.deepEqual(g.scores(), [0, 0, 1, 0]);
  g.away = ['P-2'];
  g.say('P-1', 'NEXT');
  assert.equal(g.room.reader, 'P-3'); // つながっていない人は飛ばす
});

test('山札を選ぶと親も含む全員が1枚失い、0枚より下にはならない', () => {
  const g = setup();
  g.room.players['P-1'].score = 2;
  g.room.players['P-2'].score = 1;
  assert.deepEqual(g.choose(stray).gains, { 1: -1, 2: -1 });
  assert.deepEqual(g.scores(), [1, 0, 0, 0]);
  assert.equal(g.room.cards.filter(stray).length, 1);
  assert.equal((() => { const three = setup(3); three.answers(); return three.room.cards.filter(stray).length; })(), 2);
});

test('同じ言葉は1枚にまとまり、選ばれたら全員がもらう', () => {
  const g = setup();
  for (const id of ['P-2', 'P-3', 'P-4']) g.say(id, 'ANSWER', { text: id === 'P-4' ? '別' : '同じ' });
  assert.equal(g.room.cards.length, 3);
  g.open();
  g.say('P-1', 'PICK', { id: g.room.cards.find(by('P-2')).id });
  assert.deepEqual(g.scores(), [0, 1, 1, 0]);
});

test('開くのは順番に1枚ずつ、選ぶのは全部開いてから。親と親機だけができる', () => {
  const g = setup();
  g.answers();
  assert.equal(g.say('P-2', 'OPEN', { id: 1 }), false);
  assert.equal(g.say('P-1', 'PICK', { id: 1 }), false);
  assert.ok(g.say('P-1', 'OPEN', { id: 1 }));
  assert.equal(g.say('P-1', 'OPEN', { id: 1 }), false); // 二度押し
  for (const id of [2, 3, 4]) assert.ok(g.lead('OPEN', { id }));
  assert.equal(g.say('P-2', 'PICK', { id: 1 }), false);
  assert.ok(g.lead('LOOK', { id: 2 }));
  assert.equal(g.view('P-3').look, 2);
  assert.ok(g.lead('PICK', { id: 2 }));
});

test('選ばれるまで、誰の回答か、どれが山札か、まだ開いていない言葉は、どこにも届かない', () => {
  const g = setup();
  g.say('P-2', 'ANSWER', { text: 'ひみつ' });
  for (const id of ['HOST-1', 'P-1', 'P-3']) assert.ok(!JSON.stringify(g.view(id)).includes('ひみつ'));
  g.say('P-3', 'ANSWER', { text: 'x' });
  g.say('P-4', 'ANSWER', { text: 'y' });
  for (const id of ['HOST-1', 'P-1', 'P-3']) {
    assert.ok(!JSON.stringify(g.view(id)).includes('ひみつ'));
    for (const c of g.view(id).cards) assert.deepEqual(Object.keys(c), ['id', 'open', 'text']);
  }
  assert.ok(!JSON.stringify(g.view('HOST-1')).includes('P-2')); // 接続用の id も出さない
});

test('3枚で優勝し、もう一度始めると0枚に戻る', () => {
  const g = setup();
  g.room.players['P-4'].score = 2;
  assert.deepEqual(g.choose(by('P-4')).winners, [4]);
  g.lead('NEXT');
  assert.equal(g.room.phase, 'GAME_OVER');
  g.lead('START');
  assert.deepEqual(g.scores(), [0, 0, 0, 0]);
});

test('時間切れは本当に時間が来たときだけ。誰も答えなくても次へ進める', () => {
  const g = setup();
  assert.equal(g.say('P-2', 'TIMEOUT'), false);
  g.room.startedAt -= ANSWER_SECONDS + 1;
  assert.ok(g.say('P-2', 'TIMEOUT'));
  assert.equal(g.room.phase, 'RESULT');
  assert.ok(g.lead('NEXT', { question: '社長の〇〇' }));
  assert.equal(g.room.question, '社長の＿');
});

test('途中参加の人にも言葉が配られる。親は、人の回答が届いたらお題を変えられない', () => {
  const g = setup();
  assert.ok(g.say('P-5', 'JOIN', { name: 'P5' }));
  assert.equal(g.view('P-5').me.hand.length, HAND);
  assert.ok(g.say('P-1', 'SKIP'));
  assert.equal(g.room.round, 1);
  g.say('P-2', 'ANSWER', { text: 'x' });
  assert.equal(g.say('P-1', 'SKIP'), false);
});

test('CPUだけが書く回はすぐ開き、CPUの親も最後まで選べる', () => {
  const g = setup(1, 3);
  assert.equal(g.room.phase, 'OPEN');
  assert.equal(g.lead('CPU_PICK'), false);
  g.open();
  g.say('P-1', 'PICK', { id: 1 });
  g.lead('NEXT');
  assert.ok(g.room.reader.startsWith('CPU-'));
  g.say('P-1', 'ANSWER', { text: 'x' });
  g.open();
  assert.ok(g.lead('CPU_PICK'));
  assert.equal(g.room.phase, 'RESULT');
});
