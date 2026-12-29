import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8798, 'yokubari');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

const phase = (name) => (s) => s.phase === name;
const enter = async (room, id, char) => {
  const p = await open(room, id);
  p.send('JOIN', { name: id, char });
  await p.until((s) => s.players[id]);
  return p;
};

test('画面が開く', async () => {
  for (const path of ['/', '/host/AAA', '/play/AAA', '/elevator/solo.html', '/elevator/js/show.js', '/static/framework/kit/3d/three.js']) {
    assert.equal((await fetch(`http://${server.host}${path}`)).status, 200, path);
  }
});

test('親機とスマホ3台で、最初から優勝決定、再戦まで進む', async () => {
  const host = await open('FULL', 'HOST-1');
  const phones = [await enter('FULL', 'P-1', 'cat'), await enter('FULL', 'P-2', 'pig'), await enter('FULL', 'P-3', 'king')];
  phones[0].send('START_GAME'); // 始められるのは親機だけ
  host.send('START_GAME');
  for (let floor = 1; floor <= 5; floor++) {
    for (const p of [host, ...phones]) await p.until((s) => s.phase === 'CHOOSE' && s.game_state.floor === floor);
    phones.forEach((p, i) => p.send('PICK', { count: [2, 3, 10][i] }));
    for (const p of phones) await p.until(phase('FINAL'));
    phones.forEach((p, i) => p.send('PICK', { count: [2, 3, 10][i] }));
    await host.until(phase('REVEAL'));
    assert.deepEqual(host.state.game_state.picks, { 'P-1': 2, 'P-2': 3, 'P-3': 10 });
    assert.equal((await phones[0].until(phase('REVEAL'))).game_state.result, null);
    phones[1].send('SHOWN'); // スマホからは進められない
    host.send('SHOWN');
    await phones[0].until(phase('RESULT'));
    host.send('NEXT');
  }
  await phones[0].until(phase('GAME_OVER'));
  host.send('START_GAME');
  const again = await phones[2].until(phase('CHOOSE'));
  assert.deepEqual(again.game_state.players.map((p) => p.score), [0, 0, 0]);
});

test('キャラクターは早い者勝ちで、CPUは人にゆずる', async () => {
  const host = await open('CAST', 'HOST-1');
  host.send('ADD_CPU');
  await host.until((s) => s.players['CPU-1']?.char === 'cat');
  const a = await enter('CAST', 'P-1', 'cat');
  assert.notEqual(a.state.players['CPU-1'].char, 'cat');
  const b = await open('CAST', 'P-2');
  b.send('JOIN', { name: 'B', char: 'cat' });
  b.send('JOIN', { name: 'B', char: 'frog' });
  assert.equal((await b.until((s) => s.players['P-2'])).players['P-2'].char, 'frog');
  for (let i = 0; i < 9; i++) host.send('ADD_CPU');
  await host.until((s) => Object.keys(s.players).length === 8);
  assert.equal(new Set(Object.values(host.state.players).map((p) => p.char)).size, 8);
  await enter('CAST', 'P-3', 'king'); // 満員でもCPUが席をゆずる
  assert.equal(Object.keys(host.state.players).length, 8);
});

test('つながっていない人を待たずに出発する', async () => {
  const host = await open('GONE', 'HOST-1');
  const [a, b, c] = [await enter('GONE', 'P-1', 'cat'), await enter('GONE', 'P-2', 'pig'), await enter('GONE', 'P-3', 'king')];
  host.send('START_GAME');
  await a.until(phase('CHOOSE'));
  c.close();
  await host.until((s) => !s.players['P-3'].is_connected);
  a.send('PICK', { count: 4 });
  b.send('PICK', { count: 4 });
  await a.until(phase('FINAL'));
  a.send('PICK', { count: 4 });
  b.send('PICK', { count: 5 });
  assert.equal((await host.until(phase('REVEAL'))).game_state.picks['P-3'], 1);
});
