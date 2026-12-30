import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8809, 'nekodamashi');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

async function pair(room) {
  const a = await open(room, 'P-1'), b = await open(room, 'P-2');
  a.send('JOIN', { name: 'A', cat: 'mike' }); await a.until((s) => s.me);
  b.send('JOIN', { name: 'B', cat: 'inu' }); await b.until((s) => s.me);
  a.send('READY'); b.send('READY');
  await a.until((s) => s.phase === 'PLAY'); await b.until((s) => s.phase === 'PLAY');
  return [a, b];
}
const snap = (c) => c.state.log.at(-1).snap;

test('画面が開く', async () => {
  for (const path of ['/', '/play/AAA', '/js/play.js', '/css/hako.css', '/static/framework/kit/room.js']) assert.equal((await fetch(`http://${server.host}${path}`)).status, 200, path);
});

test('2人で1本終わるまで遊べて、中身と裏の手は本人にしか届かない', async () => {
  const phones = await pair('FULL'), third = await open('FULL', 'P-3'), host = await open('FULL', 'HOST-1');
  third.send('JOIN', { name: 'C' });
  for (const p of phones) assert.deepEqual(p.state.players.map((x) => x.cat), ['mike', 'kuro']); // 選んだ猫は2人に届く。知らない名前はクロ
  while (phones[0].state.phase === 'PLAY') {
    const { turn } = snap(phones[0]), me = phones[turn], foe = phones[1 - turn];
    await me.until((s) => !s.looked); me.send('LOOK');
    const { me: { box } } = await me.until((s) => s.me.box);
    await foe.until((s) => s.looked);
    for (const c of [foe, third, host]) assert.ok(!c.state.me?.box);
    assert.ok(!JSON.stringify(foe.state.log.at(-1)).includes('content'));
    const { seq } = me.state;
    me.send('ACT', { act: 'pass', say: 'fish' });
    await foe.until((s) => s.seq > seq); assert.equal(foe.state.me.box, null);
    foe.send('HOLD', { on: true }); await me.until((s) => s.live.hold);
    foe.send('ACT', { act: 'open' });
    for (const p of phones) await p.until((s) => s.seq > seq + 1);
    assert.equal(me.state.log.at(-1).content, box);
  }
  for (const c of [third, host]) { assert.equal(c.state.me, null); assert.ok(!('log' in c.state)); }
  assert.ok(!JSON.stringify(phones[1].state).includes('P-1')); // なりすましに使える番号は送らない

  for (const p of phones) p.send('READY');
  const { pool } = await phones[0].until((s) => s.phase === 'PICK');
  phones[0].send('PICK', { trick: pool[1] });
  await phones[1].until((s) => s.picked[0]);
  assert.equal(phones[1].state.me.trick, null);
  phones[1].send('PICK', { trick: pool[2] });
  await phones[1].until((s) => s.phase === 'PLAY');
  assert.deepEqual(snap(phones[1]).tricks, [null, null]);
});

test('つなぎ直すと続きから。相手がいる間はやめられず、いなくなったら最初に戻せる', async () => {
  let [a, b] = await pair('BACK');
  const { seq } = a.state;
  a.send('QUIT'); a.send('ACT', { act: 'open' }); a.close();
  await b.until((s) => !s.players[0].online);
  a = await open('BACK', 'P-1');
  assert.equal(a.state.phase, 'PLAY'); assert.equal(a.state.seq, seq);
  b.close(); await a.until((s) => !s.players[1].online);
  a.send('QUIT'); await a.until((s) => s.phase === 'LOBBY' && s.players.length === 1);
});
