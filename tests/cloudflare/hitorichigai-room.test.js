import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8802, 'hitorichigai');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

const phase = (name) => (s) => s.phase === name;

test('画面が開き、3Dの部品は配らない', async () => {
  const get = async (path) => (await fetch(`http://${server.host}${path}`)).status;
  for (const path of ['/', '/host/AAA', '/play/AAA', '/solo.html', '/js/host.js', '/css/hitorichigai.css', '/static/framework/kit/room.js']) assert.equal(await get(path), 200, path);
  assert.equal(await get('/static/framework/kit/3d/three.js'), 404);
});

test('親機とスマホ3台で1回戦が終わり、つなぎ直しても自分の言葉が残る', async () => {
  const host = await open('FULL', 'HOST-1');
  const phones = [];
  for (const id of ['P-1', 'P-2', 'P-3']) {
    const p = await open('FULL', id);
    p.send('JOIN', { name: id });
    await p.until((s) => s.me);
    phones.push(p);
  }
  host.send('OPTIONS', { rounds: 1 });
  phones[0].send('START'); // 始められるのは親機だけ
  host.send('START');
  for (const p of phones) await p.until(phase('DEAL'));
  const words = phones.map((p) => p.state.me.word);
  const odd = words.findIndex((w) => words.filter((x) => x === w).length === 1);
  assert.equal(new Set(words).size, 2);
  phones[0].close();
  phones[0] = await open('FULL', 'P-1');
  assert.equal(phones[0].state.me.word, words[0]);
  for (const p of phones) p.send('READY');
  await host.until(phase('TALK'));
  phones[1].send('SAY', { text: 'ひとこと' });
  await host.until((s) => s.players[1].lines[0] === 'ひとこと');
  host.send('VOTE');
  await phones[2].until(phase('VOTE'));
  phones.forEach((p, i) => p.send('VOTE', { no: (i === odd ? (odd + 1) % 3 : odd) + 1 }));
  await phones[odd].until(phase('GUESS'));
  phones[odd].send('GUESS', { text: words[(odd + 1) % 3] });
  const { result, words: shown } = await host.until(phase('RESULT'));
  assert.deepEqual([result.outcome, result.gains], ['reversed', { [odd + 1]: 2 }]);
  assert.equal(shown.odd, words[odd]);
  host.send('NEXT');
  assert.deepEqual((await phones[0].until(phase('GAME_OVER'))).winners, [odd + 1]);
});
