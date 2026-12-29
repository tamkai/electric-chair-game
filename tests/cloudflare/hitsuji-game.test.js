import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_PLAYERS, deckFor, expelledBy, handle, judge, newRoom, viewFor } from '../../hitsuji/js/game.js';

/** P-1 から順に roles を配られ、場に center が伏せてある、夜の部屋。 */
function setup(roles, center = ['sheep', 'sheep'], cpus = 0) {
  const room = newRoom(), ids = roles.map((_, i) => `P-${i + 1}`);
  const at = (host) => ({ host, here: Object.keys(room.players) });
  const g = {
    room, ids,
    lead: (type, data = {}) => handle(room, 'HOST-1', type, data, at(true)),
    say: (n, type, data = {}) => handle(room, `P-${n}`, type, data, at(false)),
    view: (id) => viewFor(room, id, at(id.startsWith('HOST-'))),
    me: (n) => g.view(`P-${n}`).me,
    night(...targets) { targets.forEach((target, i) => assert.ok(g.say(i + 1, 'NIGHT', { target }))); assert.equal(room.phase, 'TALK'); },
    vote(...targets) { g.lead('SKIP'); targets.forEach((target, i) => assert.ok(g.say(i + 1, 'VOTE', { target }))); assert.equal(room.phase, 'RESULT'); return g.view('HOST-1').result; },
  };
  for (const id of ids) handle(room, id, 'JOIN', { name: id }, at(false));
  for (let i = 0; i < cpus; i++) g.lead('ADD_CPU');
  g.lead('START');
  const dealt = Object.fromEntries(ids.map((id, i) => [id, roles[i]]));
  if (!cpus) Object.assign(room.game, { dealt, cards: { ...dealt }, center });
  return g;
}

test('カードは人数より2枚多く、裏切り者は4人から入る', () => {
  for (let n = 3; n <= MAX_PLAYERS; n++) {
    assert.equal(deckFor(n, true).length, n + 2);
    assert.equal(deckFor(n, true).includes('traitor'), n >= 4);
    assert.ok(!deckFor(n, false).includes('traitor'));
  }
});

test('オオカミは仲間が分かる。1匹なら、いないと分かる', () => {
  const g = setup(['wolf', 'sheep', 'wolf']);
  assert.deepEqual(g.me(1).mates, [3]);
  assert.deepEqual(g.me(2).mates, []);
  assert.deepEqual(setup(['wolf', 'sheep', 'sheep']).me(1).mates, []);
});

test('占い師は1人か場の2枚を見る。裏切り者はヒツジに見える', () => {
  const g = setup(['seer', 'wolf', 'traitor', 'sheep'], ['wolf', 'traitor']);
  assert.ok(g.say(1, 'NIGHT', { target: 2 }));
  assert.deepEqual(g.me(1).seen, { target: 2, roles: ['wolf'] });
  assert.ok(!g.say(1, 'NIGHT', { target: 3 }), '1回だけ');
  const h = setup(['seer', 'wolf', 'traitor', 'sheep'], ['wolf', 'traitor']);
  h.say(1, 'NIGHT', { target: 3 });
  assert.deepEqual(h.me(1).seen.roles, ['sheep']);
  const c = setup(['seer', 'wolf', 'traitor', 'sheep'], ['wolf', 'traitor']);
  c.say(1, 'NIGHT', { target: null });
  assert.deepEqual(c.me(1).seen, { target: null, roles: ['wolf', 'sheep'] });
});

test('怪盗は入れかえて新しい役職を知る。取られた人には知らされない', () => {
  const g = setup(['thief', 'wolf', 'sheep']);
  g.night(2, 1, 1);
  assert.deepEqual(g.me(1).seen, { target: 2, roles: ['wolf'] });
  assert.equal(g.me(2).role, 'wolf');
  assert.deepEqual(g.me(2).seen, { target: 1, roles: null });
  const r = g.vote(3, 1, 1); // いまのオオカミは P-1
  assert.deepEqual([r.outcome, r.winners], ['caught', [2, 3]]);
});

test('占いと怪盗は、どちらが先に押しても結果が同じ', () => {
  for (const order of [[1, 2], [2, 1]]) {
    const g = setup(['seer', 'thief', 'wolf']);
    for (const n of order) g.say(n, 'NIGHT', { target: 3 });
    assert.deepEqual(g.me(1).seen.roles, ['wolf']);
    assert.deepEqual(g.me(2).seen.roles, ['wolf']);
    assert.deepEqual(g.room.game.cards, { 'P-1': 'seer', 'P-2': 'wolf', 'P-3': 'thief' });
  }
});

test('自分や、いない人は選べない。入れかえないこともできる', () => {
  const g = setup(['thief', 'wolf', 'sheep']);
  for (const target of [1, 9, undefined, 'P-2']) assert.ok(!g.say(1, 'NIGHT', { target }));
  g.say(1, 'NIGHT', { target: null });
  assert.deepEqual(g.room.game.cards, g.room.game.dealt);
});

test('発表まで、ほかの人の役職・夜の結果・投票先は、だれにも届かない', () => {
  const g = setup(['wolf', 'seer', 'thief', 'traitor', 'sheep'], ['wolf', 'sheep']);
  const check = () => {
    for (const who of [...g.ids, 'HOST-1', 'HOST-にせもの', 'P-観客']) {
      const { me, deck, ...rest } = g.view(who);
      assert.doesNotMatch(JSON.stringify(rest), /wolf|seer|thief|traitor"|"sheep|roles|"vote"|P-\d+","wins":0,"dealt/, who);
      assert.equal(rest.result, null);
      assert.equal(deck.reduce((sum, [, n]) => sum + n, 0), 7);
      assert.equal(me?.role ?? null, g.room.game.dealt[who] ?? null);
    }
  };
  // options.traitor は設定の名前なので、値だけを調べる
  const view = g.view;
  g.view = (who) => { const { options, ...v } = view(who); return v; };
  check();
  for (let n = 1; n <= 5; n++) { g.say(n, 'NIGHT', { target: n === 5 ? 1 : n + 1 }); check(); }
  assert.equal(g.room.phase, 'TALK');
  g.lead('SKIP');
  for (let n = 1; n <= 4; n++) { g.say(n, 'VOTE', { target: 5 }); check(); }
  g.say(5, 'VOTE', { target: 1 });
  assert.equal(g.room.phase, 'RESULT');
  assert.equal(g.view('HOST-1').players[0].dealt, 'wolf');
});

test('接続用の id は、だれにも届かない', () => {
  const g = setup(['wolf', 'seer', 'thief']);
  for (const id of g.ids) g.room.players[id].name = 'x';
  g.night(2, 1, 1);
  g.say(1, 'CLAIM', { role: 'seer', target: 2, roles: ['wolf'] });
  assert.doesNotMatch(JSON.stringify(g.view('HOST-1')), /P-\d/);
  g.vote(2, 1, 1);
  assert.doesNotMatch(JSON.stringify(g.view('P-2')), /P-\d/);
});

test('票の数え方。1票ずつに割れたら、だれも追い出さない。同数なら全員', () => {
  assert.deepEqual(expelledBy({ a: 'b', b: 'c', c: 'a' }), []);
  assert.deepEqual(expelledBy({ a: 'b', b: 'a', c: 'b' }), ['b']);
  assert.deepEqual(expelledBy({ a: 'b', b: 'a', c: 'b', d: 'a' }).sort(), ['a', 'b']);
  assert.deepEqual(expelledBy({ a: null, b: null, c: 'a', d: 'a' }), []);
  assert.deepEqual(expelledBy({}), []);
});

test('勝ち負けの4通り', () => {
  const cards = { a: 'wolf', b: 'sheep', c: 'traitor', d: 'thief' };
  assert.deepEqual(judge(cards, ['a', 'b']), { outcome: 'caught', winners: ['b', 'd'] });
  assert.deepEqual(judge(cards, ['c']), { outcome: 'escaped', winners: ['a', 'c'] });
  assert.deepEqual(judge(cards, []), { outcome: 'escaped', winners: ['a', 'c'] });
  const calm = { a: 'sheep', b: 'sheep', c: 'traitor' };
  assert.deepEqual(judge(calm, []), { outcome: 'peace', winners: ['a', 'b', 'c'] });
  assert.deepEqual(judge(calm, ['a']), { outcome: 'wrong', winners: ['c'] });
});

test('ふきだしはうそでも出せて、形のおかしいものは断る', () => {
  const g = setup(['wolf', 'sheep', 'sheep']);
  assert.ok(!g.say(1, 'CLAIM', { role: 'sheep' }), '夜は出せない');
  g.night(2, 1, 1);
  assert.ok(g.say(1, 'CLAIM', { role: 'seer', target: 2, roles: ['wolf'] }));
  assert.deepEqual(g.view('P-3').players[0].claim, { role: 'seer', target: 2, roles: ['wolf'] });
  for (const bad of [{ role: '<b>' }, { role: 'seer', target: 2, roles: [] }, { role: 'seer', target: null, roles: ['wolf'] }, { role: 'seer', target: 1, roles: ['wolf'] }, { role: 'thief', target: 2, roles: ['<b>'] }, { role: 'seer', target: 2, roles: 'wolf' }]) assert.ok(!g.say(1, 'CLAIM', bad));
  assert.ok(g.say(1, 'CLAIM', { role: null }));
  assert.equal(g.view('P-3').players[0].claim, null);
});

test('スマホからは進められず、時間が来たときだけ進む。夜に動けなかった人は何もしない', () => {
  const g = setup(['seer', 'thief', 'wolf']);
  for (const type of ['START', 'SKIP', 'RESET']) assert.ok(!g.say(1, type));
  assert.ok(!g.say(1, 'TICK'));
  g.room.startedAt -= 100;
  assert.ok(g.say(1, 'TICK'));
  assert.equal(g.room.phase, 'TALK');
  assert.equal(g.me(1).seen, null);
  g.lead('EXTEND');
  g.room.startedAt -= 200;
  assert.ok(!g.say(1, 'TICK'), '1分のびている');
  g.room.startedAt -= 100;
  g.lead('TICK');
  g.room.startedAt -= 100;
  g.lead('TICK');
  assert.deepEqual([g.room.phase, g.view('HOST-1').result.outcome], ['RESULT', 'escaped']);
});

test('CPUだけで何度でも終わり、オオカミがいる夜は、どちらの側もそれなりに勝つ', () => {
  const tally = {};
  for (let i = 0; i < 3000; i++) {
    const g = setup([], [], 3 + i % 4);
    g.lead('SKIP');
    assert.equal(g.room.phase, 'TALK');
    g.room.game.sayAt = Object.fromEntries(Object.keys(g.room.game.sayAt).map((id) => [id, 0]));
    g.lead('TICK');
    assert.equal(Object.keys(g.room.game.claims).length, 3 + i % 4);
    g.lead('SKIP');
    assert.equal(g.room.phase, 'RESULT');
    const { outcome } = g.room.game.result;
    tally[outcome] = (tally[outcome] ?? 0) + 1;
  }
  const share = tally.caught / (tally.caught + tally.escaped);
  assert.ok(share > 0.3 && share < 0.75, JSON.stringify(tally));
});
