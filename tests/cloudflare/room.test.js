import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { devServer } from 'party-box/dev-server';

const server = devServer(8799, 'denki-isu');
const { open } = server;
before(() => server.boot());
after(async () => { await server.shutdown(); await server.clean(); });

const join2 = async (room) => {
  const phones = [await open(room, 'P-1'), await open(room, 'P-2')];
  for (const p of phones) {
    p.send('JOIN', { name: p.id });
    await p.until((s) => s.players[p.id]);
  }
  return phones;
};
const phase = (name) => (s) => s.phase === name;

test('スマホ2台：部屋の作成から決着、再戦まで進む', async () => {
  const phones = await join2('DUO');
  phones[0].send('READY');
  await phones[1].until((s) => s.config.ready.length === 1);
  phones[1].send('READY');
  await phones[0].until(phase('TURN_DECIDE'));
  phones[0].send('START_ROUND');

  const by = (role) => phones.find((p) => p.state.game_state.viewer_role === role);
  for (let n = 1; n <= 16; n++) {
    for (const p of phones) await p.until((s) => s.phase === 'DEFENSE_SELECT' && s.game_state.round_number === n);
    const [trapper, sitter] = [by('defender'), by('attacker')];
    const open = trapper.state.game_state.chairs.filter((c) => !c.is_removed).map((c) => c.number);
    trapper.send('SELECT_CHAIR', { chair_number: open[0] });
    trapper.send('CONFIRM_SELECTION');
    assert.equal((await sitter.until(phase('ATTACK_SELECT'))).game_state.trapped_chair, null);
    sitter.send('SELECT_CHAIR', { chair_number: open.at(-1) });
    sitter.send('CONFIRM_SELECTION');
    await trapper.until(phase('EXECUTE'));
    trapper.send('EXECUTE_SHOCK');
    const { game_state } = await sitter.until(phase('RESULT'));
    assert.equal(game_state.trapped_chair, open[0]);
    sitter.send('NEXT_ROUND');
    if (game_state.winner_id) break;
  }
  await phones[0].until(phase('GAME_OVER'));
  phones[0].send('READY');
  phones[1].send('READY');
  await phones[1].until(phase('TURN_DECIDE'));
  phones.forEach((p) => p.close());
});

test('親機あり：親機だけが設定と開始をでき、3人目は観戦になる', async () => {
  const host = await open('BIG', 'HOST-1');
  const [a] = await join2('BIG');
  const third = await open('BIG', 'P-3');
  third.send('JOIN', { name: '3人目' });
  a.send('READY');
  a.send('START_GAME');
  a.send('UPDATE_CONFIG', { key: 'defense_time', value: 5 });
  host.send('UPDATE_CONFIG', { key: 'ready', value: ['P-1', 'P-2'] });
  host.send('UPDATE_CONFIG', { key: 'defense_time', value: 30 });
  const lobby = await host.until((s) => s.config.defense_time === 30);
  assert.equal(lobby.phase, 'LOBBY');
  assert.deepEqual(lobby.config.ready, []);
  assert.deepEqual(Object.keys(lobby.players), ['P-1', 'P-2']);
  host.send('START_GAME');
  assert.equal((await third.until(phase('TURN_DECIDE'))).game_state.viewer_role, null);
  host.close(); // 親機を閉じるとスマホだけの進め方に戻る
  await a.until((s) => s.host_client_id === null);
});

test('壊れたメッセージが届いても部屋は動き続ける', async () => {
  const p = await open('BAD', 'P-1');
  for (const text of ['{', 'null', '[]', '{"type":"JOIN","data":null}', '{"type":"JOIN","data":{"name":{}}}', 'x'.repeat(5000)]) p.raw(text);
  p.send('JOIN', { name: 'カイ' });
  assert.equal((await p.until((s) => s.players['P-1'])).players['P-1'].name, 'カイ');
});

test('サーバーが入れ替わっても、つなぎ直せば続きから遊べる', async () => {
  const phones = await join2('KEEP');
  phones.forEach((p) => p.send('READY'));
  await phones[0].until(phase('TURN_DECIDE'));
  phones[0].send('START_ROUND');
  await phones[1].until(phase('DEFENSE_SELECT'));
  await server.shutdown();
  await server.boot();
  const back = await open('KEEP', 'P-1');
  assert.equal(back.state.phase, 'DEFENSE_SELECT');
  assert.equal(back.state.players['P-1'].is_connected, true);
  assert.equal(back.state.players['P-2'].is_connected, false);
});
