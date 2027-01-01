import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { devServer } from 'party-box/dev-server';
import { TIME } from '../../nimotsu/js/game.js';

const server = devServer(8804, 'nimotsu');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

test('画面が開き、3Dの部品は配らない', async () => {
  const get = async (path) => (await fetch(`http://${server.host}${path}`)).status;
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/nimotsu.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ3台で始め、相手の棚から届く。抜けた人あての伝票は出し直され、つなぎ直すと同じ棚に戻る', async () => {
  const host = await open('BOX', 'HOST-1'), phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) {
    const p = await open('BOX', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('COURSE', { course: 'blind' });
  await host.until((s) => s.course === 'blind');
  host.send('START');
  await host.until((s) => s.phase === 'LOOK' && s.board.length === 15);
  host.send('NEXT');
  await host.until((s) => s.phase === 'READY');
  await sleep(TIME.dark * 1000 + 100);
  phones[0].send('TICK');
  for (const p of phones) await p.until((s) => s.phase === 'PLAY' && s.me.slips.length);
  const slip = phones[0].state.me.slips[0];
  phones.find((p) => p.state.me.shelf.includes(slip)).send('TAP', { shape: slip, to: 1 });
  await host.until((s) => s.sent === 1 && s.last.shape === slip);
  assert.equal(host.state.me, null);

  const { shelf } = phones[2].state.me;
  phones[2].close();
  await host.until((s) => !s.players.find((p) => p.no === 3).online);
  await phones[0].until((s) => !shelf.includes(s.me.slips[0]));
  phones[2] = await open('BOX', 'P-3');
  await phones[2].until((s) => s.me.slips.length);
  assert.deepEqual(phones[2].state.me.shelf, shelf);
});
