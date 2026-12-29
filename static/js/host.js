/** みんなで見る大きい画面。操作は「始める」「次へ」だけ。 */
import { createStage } from './stage.js';
import { Director } from './director.js';
import { RoomConnection, basePath } from './connection.js';
import { Sounds } from './sound.js';
import { Countdown, esc, plate, render, scoresOf } from './ui.js';
import { reason } from './player.js';
import qrcode from './vendor/qrcode.js';

const PACES = [
  { id: 'fast', label: 'サクサク', defense: 30, attack: 30 },
  { id: 'normal', label: 'ふつう', defense: 60, attack: 120 },
  { id: 'slow', label: 'じっくり', defense: 120, attack: 300 },
];

export function startHost({ roomId, localIp }) {
  const $ = (id) => document.getElementById(id);
  let state = null, shown = null, reveal = 'done', lastPhase = null, decided = false, auto = null;

  // 手元のPCで開いているときは、スマホから届くアドレスをQRコードにする
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  const joinUrl = `${location.protocol}//${isLocal ? `${localIp}${location.port ? ':' + location.port : ''}` : location.host}${basePath()}/play/${roomId}`;
  const qr = qrcode(0, 'M');
  qr.addData(joinUrl);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  $('join-url').textContent = joinUrl.replace(/^https?:\/\//, '');

  const sounds = new Sounds();
  const stage = createStage($('stage'), { tilt: 33, inset: { top: 0.17, bottom: 0.14 } });
  if (!stage) document.body.classList.add('no-3d');
  const director = new Director(stage, (step) => {
    reveal = step;
    const gs = state.game_state;
    if (step === 'outcome') {
      shown = scoresOf(gs);
      sounds.stop('tick');
      sounds.play(gs.last_result === 'shock' ? 'shock' : 'safe');
    }
    if (step === 'done' && gs.winner_id) after(4, 'NEXT_ROUND');
    draw();
  });
  const net = new RoomConnection(roomId, 'HOST-' + Math.random().toString(36).slice(2, 11), {
    onStatus: (ok) => { $('offline').hidden = ok; },
    onState: (next) => {
      state = next;
      if (state.phase !== lastPhase) onEnter();
      lastPhase = state.phase;
      director.update(state);
      countdown.set(state.game_state);
      draw();
    },
  });
  const countdown = new Countdown($('timer'), () => net.send('TIMEOUT'));

  function after(seconds, type) {
    clearTimeout(auto);
    auto = setTimeout(() => net.send(type), seconds * 1000);
  }

  function onEnter() {
    const gs = state.game_state;
    clearTimeout(auto);
    sounds.stopAll();
    reveal = state.phase === 'RESULT' ? 'wait' : 'done';
    if (gs && (state.phase !== 'RESULT' || !shown)) shown = scoresOf(gs);
    if (state.phase === 'TURN_DECIDE') {
      decided = false;
      sounds.play('slot');
      setTimeout(() => { decided = true; sounds.stop('slot'); draw(); }, 2000);
      after(5, 'START_ROUND');
    }
    if (state.phase === 'EXECUTE') sounds.play('tick', { loop: true });
  }

  const online = () => Object.values(state.players).filter((p) => p.is_connected);
  const nameOf = (id) => esc(id === state.game_state.player1_id ? state.game_state.player1_name : state.game_state.player2_name);

  function draw() {
    if (!state) return;
    const gs = state.game_state;
    const lobby = state.phase === 'LOBBY' || !gs;
    document.body.dataset.phase = lobby ? 'LOBBY' : state.phase;
    $('lobby').hidden = !lobby;
    $('game').hidden = lobby;
    if (lobby) return drawLobby();
    const [a, b] = shown.map((p) => plate({ ...p, role: state.phase === 'GAME_OVER' ? '' : p.id === gs.attacker_id ? 'sitting' : 'trapping' }));
    render($('plate-a'), a);
    render($('plate-b'), b);
    const inning = Math.max(1, Math.ceil(gs.round_number / 2));
    render($('inning'), state.phase === 'GAME_OVER' ? '試合終了' : `${inning}回${gs.round_number % 2 === 0 && gs.round_number ? '裏' : '表'}`);
    render($('caption'), caption(gs));
    document.body.dataset.tone = state.phase === 'RESULT' && reveal !== 'wait' ? (gs.last_result === 'shock' ? 'shock' : 'safe') : '';
  }

  function drawLobby() {
    const players = online();
    render($('players'), [0, 1].map((i) => `<li class="${players[i] ? 'on' : ''}" data-i="${i}">${players[i] ? esc(players[i].name) : 'スマホで参加'}</li>`).join(''));
    const start = $('start');
    start.disabled = players.length !== 2;
    start.textContent = players.length === 2 ? 'ゲームを始める' : players.length > 2 ? '2人用のゲームです' : `あと${2 - players.length}人`;
    const chosen = PACES.find((p) => p.defense === state.config.defense_time) ?? PACES[1];
    render($('pace'), PACES.map((p) => `<button type="button" data-pace="${p.id}" aria-pressed="${p === chosen}">${p.label}</button>`).join(''));
  }

  function caption(gs) {
    const sitter = nameOf(gs.attacker_id), trapper = nameOf(gs.defender_id);
    const say = (title, sub = '', extra = '') => `<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${extra}`;
    switch (state.phase) {
      case 'TURN_DECIDE': return decided ? say(`${nameOf(gs.first_attacker_id)}が先に座る`) : say('先に座るのは…');
      case 'DEFENSE_SELECT': return say(`${trapper}が電流を仕掛けている`, `${sitter}は、このあと座るイスを選びます`);
      case 'ATTACK_SELECT': return gs.selected_chair
        ? say(`${gs.selected_chair}番の前で迷っている`, `座って無事なら${gs.selected_chair}点`)
        : say(`${sitter}、座るイスは？`, '電流がなければ、番号がそのまま得点');
      case 'EXECUTE': return say(`${sitter}は${gs.selected_chair}番に座った`, `${trapper}、スイッチをどうぞ`);
      case 'RESULT': {
        if (reveal === 'wait') return '';
        const next = reveal === 'done' && !gs.winner_id ? '<button type="button" class="btn btn-main" data-next>次へ</button>' : '';
        return gs.last_result === 'shock'
          ? say('感電！', `${sitter}の得点は0点に`, next)
          : say(`セーフ！ +${gs.selected_chair}点`, `電流は${gs.trapped_chair}番でした`, next);
      }
      case 'GAME_OVER': return say(`${nameOf(gs.winner_id)}の勝ち！`, esc(reason(gs)), `${history(gs)}<button type="button" class="btn btn-main" data-again>もう一度</button>`);
    }
    return '';
  }

  /** 野球のスコアボード風の経過。勝負がついてから見せる。 */
  function history(gs) {
    const rounds = Math.ceil(gs.round_number / 2);
    const row = (id) => `<tr><th>${nameOf(id)}</th>${Array.from({ length: rounds }, (_, i) => {
      const r = gs.round_history.find((x) => x.attacker_id === id && Math.ceil(x.round_number / 2) === i + 1);
      return `<td class="${r?.is_shock ? 'hit' : ''}">${!r ? '' : r.is_shock ? '感電' : r.points_gained}</td>`;
    }).join('')}</tr>`;
    const second = gs.first_attacker_id === gs.player1_id ? gs.player2_id : gs.player1_id;
    return `<table class="history"><tr><th></th>${Array.from({ length: rounds }, (_, i) => `<th>${i + 1}</th>`).join('')}</tr>${row(gs.first_attacker_id)}${row(second)}</table>`;
  }

  $('start').addEventListener('click', () => net.send('START_GAME'));
  $('quit').addEventListener('click', () => net.send('RESET_GAME'));
  $('pace').addEventListener('click', (event) => {
    const pace = PACES.find((p) => p.id === event.target.dataset.pace);
    if (!pace) return;
    net.send('UPDATE_CONFIG', { key: 'defense_time', value: pace.defense });
    net.send('UPDATE_CONFIG', { key: 'attack_time', value: pace.attack });
  });
  $('caption').addEventListener('click', (event) => {
    if (event.target.closest('[data-next]')) net.send('NEXT_ROUND');
    if (event.target.closest('[data-again]')) { net.send('RESET_GAME'); net.send('START_GAME'); }
  });
}
