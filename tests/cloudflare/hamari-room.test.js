import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8801, 'hamari');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

const phase = (name) => (s) => s.phase === name;
const enter = async (room, id) => {
  const p = await open(room, id);
  p.send('JOIN', { name: id });
  await p.until((s) => s.me);
  return p;
};

test('画面が開き、3Dの部品は配らない', async () => {
  const get = async (path) => (await fetch(`http://${server.host}${path}`)).status;
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/hamari.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ3台で優勝まで進み、つなぎ直しても手札と回答が残る', async () => {
  const host = await open('FULL', 'HOST-1');
  const phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) phones.push(await enter('FULL', id));
  phones[0].send('START'); // 始められるのは親機だけ
  host.send('START');
  for (let round = 1; ; round++) {
    assert.ok(round < 9, '優勝者が出るはず');
    for (const p of phones) await p.until((s) => s.phase === 'ANSWER' && s.round === round);
    const { reader } = host.state;
    const writers = [1, 2, 3].filter((no) => no !== reader);
    const favorite = writers.includes(1) ? 1 : 2; // P-1 が書くときは、いつも P-1 を選ぶ
    phones[writers[0] - 1].send('ANSWER', { text: `答え${writers[0]}` });
    if (round === 1) {
      await host.until((s) => s.players[writers[0] - 1].answered);
      const i = writers[0] - 1, { hand } = phones[i].state.me;
      phones[i].close();
      phones[i] = await open('FULL', `P-${writers[0]}`);
      assert.equal(phones[i].state.me.answer, `答え${writers[0]}`);
      assert.deepEqual(phones[i].state.me.hand, hand);
    }
    phones[writers[1] - 1].send('ANSWER', { text: `答え${writers[1]}` });
    const lead = phones[reader - 1];
    await lead.until(phase('OPEN'));
    for (let id = 1; id <= 4; id++) {
      lead.send('OPEN', { id });
      await lead.until((s) => s.cards[id - 1].open);
    }
    lead.send('PICK', { id: lead.state.cards.find((c) => c.text === `答え${favorite}`).id });
    const { result } = await host.until(phase('RESULT'));
    assert.deepEqual(result.gains, { [favorite]: 1 });
    host.send('NEXT');
    if (result.winners.length) break;
  }
  assert.equal((await phones[2].until(phase('GAME_OVER'))).result.winners.length, 1);
});
