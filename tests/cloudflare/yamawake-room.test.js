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

test('親機とスマホ3台で、交換して、公開まで進む。つなぎ直しても同じ秘密に戻る', async () => {
  const host = await open('BOX', 'HOST-1'), phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) {
    const p = await open('BOX', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('START');
  await phones[2].until((s) => s.phase === 'LOOK');
  const { knows } = phones[2].state.me;
  phones[2].close();
  await host.until((s) => !s.players[2].online);
  phones[2] = await open('BOX', 'P-3');
  await phones[2].until((s) => s.phase === 'LOOK');
  assert.deepEqual(phones[2].state.me.knows, knows);

  for (const p of phones) p.send('READY');
  await phones[0].until((s) => s.now === 1);
  const { items } = phones[0].state, give = items.findIndex((i) => i.at === 1), take = items.findIndex((i) => i.at === 2);
  phones[0].send('OFFER', { give, take });
  await phones[1].until((s) => s.offer);
  phones[1].send('ANSWER', { yes: true });
  await host.until((s) => s.turn === 1 && s.items[give].at === 2 && s.items[take].at === 1);
  for (const [i, n] of [1, 2, 0, 1, 2].entries()) { phones[n].send('PASS'); await host.until((s) => s.turn === i + 2); }
  await host.until((s) => s.phase === 'REVEAL' && s.players.every((p) => p.truth));
});
