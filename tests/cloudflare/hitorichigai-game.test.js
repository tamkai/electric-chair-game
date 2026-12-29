import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle, MAX_LINE, newRoom, viewFor } from '../../hitorichigai/js/game.js';
import { TOPICS } from '../../hitorichigai/js/topics.js';

/** 人数ぶんの参加者がいて、P-2 だけ言葉が違う1回戦。 */
function setup(count = 4, cpus = 0) {
  const room = newRoom();
  const g = {
    room, away: [],
    at: (host) => ({ host, here: Object.keys(room.players).filter((id) => !g.away.includes(id)) }),
    lead: (type, data = {}) => handle(room, 'HOST-1', type, data, g.at(true)),
    say: (id, type, data = {}) => handle(room, id, type, data, g.at(false)),
    view: (id) => viewFor(room, id, g.at(id.startsWith('HOST-'))),
    odd(id) { room.odd = id; },
    vote(map) { g.lead('TALK'); g.lead('VOTE'); for (const [from, to] of Object.entries(map)) assert.ok(g.say(`P-${from}`, 'VOTE', { no: to })); },
    scores: () => Object.values(room.players).map((p) => p.score),
    major: () => room.topic.words[room.major],
  };
  for (let i = 1; i <= count; i++) g.say(`P-${i}`, 'JOIN', { name: `P${i}` });
  for (let i = 0; i < cpus; i++) g.lead('ADD_CPU');
  assert.ok(g.lead('START'));
  g.odd('P-2');
  return g;
}

test('お題は重複がなく、発言は長さに収まり、言葉そのものを言わない', () => {
  assert.equal(new Set(TOPICS.map((t) => t.words.join())).size, TOPICS.length);
  for (const { words, both, only } of TOPICS) {
    assert.equal(words.length, 2);
    assert.notEqual(words[0], words[1]);
    assert.deepEqual([both.length, only[0].length, only[1].length], [3, 2, 2], words.join());
    for (const line of [...both, ...only.flat()]) {
      assert.ok(line.length <= MAX_LINE, line);
      for (const w of words) assert.ok(!line.includes(w), `${w}: ${line}`);
    }
  }
});

test('違う言葉は1人だけ。発表までは、親機にも本人にも知らせない', () => {
  const g = setup();
  const words = [1, 2, 3, 4].map((n) => g.view(`P-${n}`).me.word);
  assert.equal(new Set([words[0], words[2], words[3]]).size, 1);
  assert.notEqual(words[1], words[0]);
  g.lead('TALK'); g.lead('VOTE'); g.say('P-1', 'VOTE', { no: 2 });
  const host = JSON.stringify(g.view('HOST-1'));
  for (const w of g.room.topic.words) assert.ok(!host.includes(w));
  for (const id of ['HOST-1', 'P-2', 'P-3']) {
    const v = g.view(id);
    assert.deepEqual([v.odd, v.votes, v.words, v.accused], [null, null, null, null]);
    assert.ok(!JSON.stringify(v).includes('P-'));
  }
  assert.ok(!JSON.stringify(g.view('P-2')).includes(g.major()));
});

test('全員が覚えたら話し合いになる。切れている人は待たない', () => {
  const g = setup();
  g.away = ['P-4'];
  for (const n of [1, 2]) g.say(`P-${n}`, 'READY');
  assert.equal(g.room.phase, 'DEAL');
  g.say('P-3', 'READY');
  assert.equal(g.room.phase, 'TALK');
});

test('見つかって、当てられなければ、みんなに1点', () => {
  const g = setup();
  g.vote({ 1: 2, 2: 1, 3: 2, 4: 2 });
  assert.equal(g.room.phase, 'GUESS');
  assert.ok(!JSON.stringify(g.view('P-2')).includes(g.major()), '答える前に、みんなの言葉を送らない');
  assert.equal(g.view('P-2').words, null);
  assert.equal(g.say('P-1', 'GUESS', { text: g.major() }), false);
  g.say('P-2', 'GUESS', { text: 'ちがう答え' });
  assert.equal(g.room.result.outcome, 'caught');
  assert.deepEqual(g.scores(), [1, 0, 1, 1]);
  assert.ok(g.lead('JUDGE', { ok: true })); // 親機で「当たり」に直す
  assert.equal(g.lead('JUDGE', { ok: true }), false);
  assert.deepEqual(g.scores(), [0, 2, 0, 0]);
  g.lead('JUDGE', { ok: false });
  assert.deepEqual(g.scores(), [1, 0, 1, 1]);
});

test('みんなの言葉を当てたら逆転。かなの違いは許す', () => {
  const g = setup();
  Object.assign(g.room, { topic: TOPICS.find((t) => t.words[0] === 'メガネ'), major: 0 });
  g.vote({ 1: 2, 2: 1, 3: 2, 4: 2 });
  g.say('P-2', 'GUESS', { text: 'めがね ' });
  assert.equal(g.room.result.outcome, 'reversed');
  assert.deepEqual(g.scores(), [0, 2, 0, 0]);
});

test('票が割れても、別の人が選ばれても、だれも入れなくても逃げ切り', () => {
  for (const votes of [{ 1: 2, 2: 1, 3: 2, 4: 1 }, { 1: 3, 2: 3, 3: 1, 4: 3 }]) {
    const g = setup();
    g.vote(votes);
    assert.equal(g.room.result.outcome, 'escaped');
    assert.deepEqual(g.scores(), [0, 3, 0, 0]);
    assert.equal(g.lead('JUDGE', { ok: true }), false);
  }
  const g = setup();
  g.vote({});
  g.room.startedAt -= 61;
  assert.ok(g.say('P-1', 'TIMEOUT'));
  assert.deepEqual([g.room.phase, g.view('P-1').accused], ['RESULT', []]);
});

test('自分と、いない人には入れられない。早すぎる時間切れは無視する', () => {
  const g = setup();
  g.vote({});
  assert.equal(g.say('P-1', 'VOTE', { no: 1 }), false);
  assert.equal(g.say('P-1', 'VOTE', { no: 99 }), false);
  assert.equal(g.say('P-1', 'TIMEOUT'), false);
  assert.equal(g.lead('CLOSE'), false);
});

test('途中で来た人は次の回から。最後の回のあとに優勝者が出る', () => {
  const g = setup();
  g.say('P-5', 'JOIN', { name: 'P5' });
  assert.equal(g.view('P-5').me.word, null);
  assert.equal(g.say('P-5', 'READY'), false);
  g.vote({ 1: 3, 2: 3, 3: 1, 4: 3 });
  g.lead('NEXT');
  assert.ok(g.view('P-5').me.word);
  for (let round = 2; round <= 3; round++) {
    g.odd('P-2');
    g.vote({ 1: 3, 2: 3, 3: 1, 4: 3, 5: 3 });
    g.lead('NEXT');
  }
  assert.equal(g.room.phase, 'GAME_OVER');
  assert.deepEqual(g.view('P-1').winners, [2]);
});

test('CPUだけでも、発言と投票をして最後まで進む', () => {
  const tally = {};
  for (let i = 0; i < 300; i++) {
    const g = setup(1, 4);
    g.odd('CPU-1');
    g.lead('TALK');
    for (let n = 0; n < 12; n++) assert.ok(g.lead('CPU_TALK'));
    assert.equal(g.lead('CPU_TALK'), false);
    g.lead('VOTE');
    g.say('P-1', 'VOTE', { no: 2 });
    if (g.room.phase === 'GUESS') g.lead('CPU_GUESS');
    assert.equal(g.room.phase, 'RESULT');
    tally[g.room.result.outcome] = (tally[g.room.result.outcome] ?? 0) + 1;
  }
  assert.ok(tally.caught && tally.reversed, JSON.stringify(tally));
});
