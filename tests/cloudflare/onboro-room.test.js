import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8803, 'onboro');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

test('画面が開き、3Dの部品は配らない', async () => {
  const get = async (path) => (await fetch(`http://${server.host}${path}`)).status;
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/onboro.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ2台で出航し、サーバーの時計で指示が届く。伝えて操作すると成功し、つなぎ直しても持ち場は同じ', async () => {
  const host = await open('SHIP', 'HOST-1'), phones = [];
  for (const id of ['P-1', 'P-2']) {
    const p = await open('SHIP', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('START');
  await host.until((s) => s.phase === 'BREAK');
  for (const p of phones) for (const c of p.state.game.mine.controls) p.send('SET', { id: c.id, value: 1 }); // 点検。全員が済むと早めに出航する
  await host.until((s) => s.players.every((p) => p.ready));
  for (const p of phones) await p.until((s) => s.phase === 'PLAY' && s.game.mine.order);
  const { order } = phones[0].state.game.mine;
  const owner = phones.find((p) => p.state.game.mine.controls.some((c) => c.name === order.name));
  const c = owner.state.game.mine.controls.find((x) => x.name === order.name);
  // 目標の値は言葉でしか届かないので、取りうる値を順に試す
  for (let i = 0; i < 8; i++) for (const value of [0, 1, 2, 3]) owner.send('SET', { id: c.id, value });
  await host.until((s) => s.game.events.some((e) => e.type === 'done' && e.name === order.name));
  const controls = phones[1].state.game.mine.controls.map((x) => x.name);
  phones[1].close();
  phones[1] = await open('SHIP', 'P-2');
  assert.deepEqual(phones[1].state.game.mine.controls.map((x) => x.name), controls);
  assert.equal(host.state.game.mine, null);
});
