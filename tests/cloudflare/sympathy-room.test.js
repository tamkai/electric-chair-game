import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8799, 'sympathy');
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
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/sympathy.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ3台で優勝まで進み、つなぎ直しても続きに戻る', async () => {
  const host = await open('FULL', 'HOST-1');
  const phones = [await enter('FULL', 'P-1'), await enter('FULL', 'P-2'), await enter('FULL', 'P-3')];
  phones[0].send('START'); // 始められるのは親機だけ
  host.send('OPTIONS', { goal: 5, speed: false });
  host.send('START');
  for (let round = 1; round <= 5; round++) {
    for (const p of phones) await p.until((s) => s.phase === 'ANSWER' && s.round === round);
    phones[0].send('ANSWER', { text: 'りんご' });
    phones[1].send('ANSWER', { text: 'リンゴ' });
    if (round === 2) {
      phones[0].close();
      phones[0] = await open('FULL', 'P-1');
      assert.equal(phones[0].state.me.answer, 'りんご');
    }
    phones[2].send('ANSWER', { text: '梨' });
    await host.until(phase('GROUP'));
    host.send('DECIDE');
    const { players } = await phones[0].until(phase('RESULT'));
    assert.deepEqual(players.map((p) => p.score), [round, round, 0]);
    host.send('NEXT');
  }
  assert.deepEqual((await phones[2].until(phase('GAME_OVER'))).result.winners, [1, 2]);
});

test('30人が同時に答えても、1回で集計まで進む。31人目は入れない', async () => {
  const host = await open('BIG', 'HOST-1');
  const phones = await Promise.all(Array.from({ length: 30 }, (_, i) => enter('BIG', `P-${i + 1}`)));
  const extra = await open('BIG', 'P-31');
  extra.send('JOIN', { name: '31' });
  host.send('START');
  for (const p of phones) await p.until(phase('ANSWER'));
  const from = performance.now();
  phones.forEach((p, i) => p.send('ANSWER', { text: `答え${i % 7}` }));
  assert.equal((await host.until(phase('GROUP'))).cards.length, 30);
  console.log(`30人の答えがそろうまで ${Math.round(performance.now() - from)}ms`);
  assert.equal(extra.state.me, null);
});
