/** Cloudflare と同じ実行環境（wrangler dev）を手元で動かし、ブラウザと同じ形でつなぐ。 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8799;
const HOST = `localhost:${PORT}/denki-isu`;
let server, saved;

async function boot() {
  server = spawn('npx', ['wrangler', 'dev', '--port', String(PORT), '--persist-to', saved], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 120; i++) {
    if (await fetch(`http://${HOST}/`).then((r) => r.ok, () => false)) return;
    await sleep(500);
  }
  throw new Error('wrangler dev が起動しませんでした');
}

async function shutdown() {
  const gone = new Promise((done) => server.once('exit', done));
  process.kill(-server.pid, 'SIGTERM');
  await gone;
}

before(async () => { saved = await mkdtemp(join(tmpdir(), 'denki-')); await boot(); });
after(async () => { await shutdown(); await rm(saved, { recursive: true, force: true }); });

/** 画面1つ分の接続。 */
async function open(room, id) {
  const ws = new WebSocket(`ws://${HOST}/ws/${room}/${id}`);
  const client = {
    id,
    state: null,
    send: (type, data = {}) => ws.send(JSON.stringify({ type, data })),
    raw: (text) => ws.send(text),
    close: () => ws.close(),
    async until(condition) {
      for (let i = 0; i < 200; i++) {
        if (client.state && condition(client.state)) return client.state;
        await sleep(25);
      }
      assert.fail(`期待した状態が届きませんでした。最後の状態: ${JSON.stringify(client.state)}`);
    },
  };
  ws.onmessage = (event) => { client.state = JSON.parse(event.data).data; };
  await client.until(() => true);
  return client;
}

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
  await shutdown();
  await boot();
  const back = await open('KEEP', 'P-1');
  assert.equal(back.state.phase, 'DEFENSE_SELECT');
  assert.equal(back.state.players['P-1'].is_connected, true);
  assert.equal(back.state.players['P-2'].is_connected, false);
});
