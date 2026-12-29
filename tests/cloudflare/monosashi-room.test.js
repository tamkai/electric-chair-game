import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8799, 'monosashi');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('画面が開き、3Dの部品は配らない', async () => {
  const get = async (path) => (await fetch(`http://${server.host}${path}`)).status;
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/monosashi.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ3台で1回勝負を終える。数字は本人にだけ届き、つなぎ直しても同じ', async () => {
  const host = await open('FULL', 'HOST-1');
  const phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) {
    const p = await open('FULL', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  phones[0].send('START'); // 始められるのは親機だけ
  host.send('OPTIONS', { rounds: 1 });
  host.send('START');
  for (const p of phones) { await p.until((s) => s.phase === 'WORD'); p.number = p.state.me.number; }
  phones[0].close();
  phones[0] = Object.assign(await open('FULL', 'P-1'), { number: phones[0].number });
  assert.equal(phones[0].state.me.number, phones[0].number);
  for (const p of phones) p.send('WORD', { text: 'ことば' });
  const { players } = await host.until((s) => s.phase === 'PLAY');
  assert.ok(players.every((p) => p.card.number === null && p.card.word === 'ことば'));
  const [low, middle] = [...phones].sort((a, b) => a.number - b.number);
  low.send('PLAY');
  await host.until((s) => s.last);
  await wait(3000);
  middle.send('PLAY');
  const end = await host.until((s) => s.phase === 'RESULT');
  assert.deepEqual(end.history.map((h) => h.missed), [0]);
  host.send('NEXT');
  await phones[2].until((s) => s.phase === 'GAME_OVER');
});
