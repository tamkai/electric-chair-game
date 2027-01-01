import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8805, 'mado');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

test('画面が開く', async () => {
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/mado.css', '/static/framework/kit/room.js']) assert.equal((await fetch(`http://${server.host}${path}`)).status, 200, path);
});

test('親機とスマホ2台で始め、調べた跡が1人に届く。つなぎ直しても手がかりは同じ', async () => {
  const host = await open('BOX', 'HOST-1'), phones = [];
  for (const id of ['P-1', 'P-2']) { const p = await open('BOX', id); p.send('JOIN', { name: id }); await p.until((s) => s.me); phones.push(p); }
  await host.until((s) => s.players.length === 2);
  host.send('START');
  for (const p of phones) await p.until((s) => s.me.hand?.length === 4);
  host.send('SEARCH', { pos: 1 });
  await host.until((s) => s.searched.length === 1);
  const no = host.state.searched[0].no, lucky = phones[no - 1];
  await lucky.until((s) => s.me.hand.length === 5);
  const { hand } = lucky.state.me;
  lucky.close();
  await host.until((s) => !s.players.find((p) => p.no === no).online);
  phones[no - 1] = await open('BOX', `P-${no}`);
  await phones[no - 1].until((s) => s.me.hand?.length === 5);
  assert.deepEqual(phones[no - 1].state.me.hand, hand);
});
