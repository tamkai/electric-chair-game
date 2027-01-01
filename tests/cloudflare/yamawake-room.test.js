import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8806, 'yamawake');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

test('画面が開く', async () => {
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/yamawake.css', '/static/framework/kit/room.js']) assert.equal((await fetch(`http://${server.host}${path}`)).status, 200, path);
});

test('親機とスマホ3台で、入札して、交換して、公開まで進む。つなぎ直しても同じ秘密に戻る', async () => {
  const host = await open('BOX', 'HOST-1'), phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) {
    const p = await open('BOX', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('START');
  await phones[2].until((s) => s.phase === 'BID');
  const { knows } = phones[2].state.me;
  phones[2].close();
  await host.until((s) => !s.players[2].online);
  phones[2] = await open('BOX', 'P-3');
  await phones[2].until((s) => s.phase === 'BID');
  assert.deepEqual(phones[2].state.me.knows, knows);

  for (const [n, p] of phones.entries()) p.send('BID', { coins: Array.from({ length: 6 }, (_, i) => (i >> 1 === n ? 5 : 0)) });
  await host.until((s) => s.phase === 'AUCTION' && s.items.every((i, n) => i.at === (n >> 1) + 1));
  host.send('BEGIN');
  await phones[0].until((s) => s.now === 1);
  phones[0].send('OFFER', { give: 0, take: 2 });
  await phones[1].until((s) => s.offer);
  phones[1].send('ANSWER', { yes: true });
  await host.until((s) => s.turn === 1 && s.items[0].at === 2 && s.items[2].at === 1 && !s.items[0].tagged);
  for (const [i, n] of [1, 2, 0, 1, 2].entries()) { phones[n].send('PASS'); await host.until((s) => s.turn === i + 2); }
  await host.until((s) => s.phase === 'DAWN');
  for (const p of phones) p.send('DROP', { item: null });
  await host.until((s) => s.phase === 'REVEAL' && s.players.every((p) => p.truth));
});
