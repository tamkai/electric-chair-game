import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8801, 'hitsuji');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

test('画面が開き、3Dの部品は配らない', async () => {
  const get = async (path) => (await fetch(`http://${server.host}${path}`)).status;
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/hitsuji.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ4台で、夜から発表まで進む。つなぎ直しても役職は同じで、にせの親機にも役職は届かない', async () => {
  const host = await open('FULL', 'HOST-1');
  const phones = [];
  for (const id of ['P-1', 'P-2', 'P-3', 'P-4']) {
    const p = await open('FULL', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('START');
  for (const p of phones) await p.until((s) => s.phase === 'NIGHT');
  const { role } = phones[0].state.me;
  phones[0].close();
  phones[0] = await open('FULL', 'P-1');
  assert.equal(phones[0].state.me.role, role);
  const fake = await open('FULL', 'HOST-fake');
  assert.equal(fake.state.me, null);
  assert.ok(fake.state.players.every((p) => !('role' in p) && !('dealt' in p) && !('night' in p)));

  for (const [i, p] of phones.entries()) p.send('NIGHT', { target: i === 0 ? 2 : 1 });
  for (const p of phones) await p.until((s) => s.phase === 'TALK' && s.me.seen);
  phones[1].send('CLAIM', { role: 'seer', target: 1, roles: ['wolf'] });
  await host.until((s) => s.players[1].claim?.role === 'seer');
  host.send('SKIP');
  await phones[0].until((s) => s.phase === 'VOTE');
  for (const [i, p] of phones.entries()) p.send('VOTE', { target: i === 0 ? 2 : 1 });
  const { result, players } = await host.until((s) => s.phase === 'RESULT');
  assert.deepEqual(result.expelled, [1]);
  assert.ok(players.every((p) => p.role && p.dealt));
  host.send('START');
  await phones[3].until((s) => s.phase === 'NIGHT' && s.round === 2);
});
