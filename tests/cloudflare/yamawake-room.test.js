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

test('親機とスマホ3台で、分けて、採決して、本当の値打ちを見る。つなぎ直しても同じ値打ちに戻る', async () => {
  const host = await open('BOX', 'HOST-1'), phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) {
    const p = await open('BOX', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('START');
  await phones[2].until((s) => s.phase === 'TALK');
  const { worth } = phones[2].state.me;
  phones[2].close();
  await host.until((s) => !s.players[2].online);
  phones[2] = await open('BOX', 'P-3');
  await phones[2].until((s) => s.phase === 'TALK');
  assert.deepEqual(phones[2].state.me.worth, worth);

  for (let item = 0; item < 5; item++) phones[0].send('PLACE', { item, to: 2 });
  phones[2].send('OFFER', { item: 5 });
  await phones[0].until((s) => s.items.every((i) => i.to));
  phones[0].send('CALL');
  await host.until((s) => s.phase === 'VOTE');
  for (const p of phones) p.send('VOTE', { yes: true });
  await host.until((s) => s.phase === 'REVEAL' && s.passed);
  host.send('NEXT');
  await host.until((s) => s.phase === 'RESULT' && s.players[2].gain === 0);
  assert.deepEqual(host.state.players[2].worth, worth);
});
