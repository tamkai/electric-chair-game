/** スマホの操作画面。通信相手はサーバーでもひとり用CPUでもよい。 */
import { createStage } from './stage.js';
import { Director } from './director.js';
import { Sounds } from './sound.js';
import { Countdown, esc, plate, render, scoresOf } from './ui.js';

const recall = () => { try { return localStorage.getItem('party_box_player_name'); } catch { return ''; } };
const remember = (name) => { try { localStorage.setItem('party_box_player_name', name); } catch { /* 保存できなくても遊べる */ } };

const GUEST = 'ゲスト'; // まだ名前を入れていない人

/**
 * @param {{ connect: (handlers) => {send: Function}, me: string, solo?: boolean, invite?: {url: string, qr: string} }} options
 *   invite: 親機なしのとき、相手を呼ぶために見せるアドレスとQRコード（SVG）
 */
export function startPlayer({ connect, me, solo = false, invite = null }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('panel'), hud = $('hud'), stageEl = $('stage');
  let state = null;
  let choice = null;       // まだ決定していない椅子
  let shown = null;        // 画面に出している得点（結果が見えるまで更新しない）
  let reveal = 'done';     // 'wait' → 'outcome' → 'done'
  let decided = false;     // 先攻の発表が終わったか
  let joining = false;
  let copied = false;
  let entered = false;     // 自動の参加をもう済ませたか
  let lastPhase = null;

  const sounds = new Sounds();
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  const stage = createStage(stageEl, { lite: true, tilt: 44, onPick: choose });
  if (!stage) document.body.classList.add('no-3d');

  const director = new Director(stage, (step) => {
    reveal = step;
    if (step === 'outcome') {
      shown = scoresOf(state.game_state);
      const shocked = state.game_state.last_result === 'shock';
      const mine = role() === 'attacker';
      sounds.stop('tick');
      if (solo || mine || duo()) sounds.play(shocked ? 'shock' : 'safe');
      vibrate(shocked && mine ? [200, 60, 200, 60, 400] : 80);
    }
    draw();
  });
  const countdown = new Countdown($('timer'), () => net.send('TIMEOUT'));

  const net = connect({
    onStatus: (ok) => { $('offline').hidden = ok; if (!ok) joining = false; },
    onState: (next) => {
      state = next;
      const changed = state.phase !== lastPhase;
      lastPhase = state.phase;
      if (changed) onEnter();
      enterDuel();
      director.update(state, { showTrap: role() === 'defender' });
      countdown.set(state.game_state);
      draw();
    },
  });

  const duo = () => !solo && !state.host_client_id; // 親機なし。スマホだけで進める
  const online = () => Object.values(state.players).filter((p) => p.is_connected);
  const role = () => state?.game_state?.viewer_role ?? null;

  /** 対戦モードは、名前を聞く前に部屋へ入れてQRコードを出す。名前は相手が来てから入れる。 */
  function enterDuel() {
    if (entered || !duo() || state.phase !== 'LOBBY') return;
    entered = true;
    if (!state.players[me] && online().length < 2) net.send('JOIN', { name: recall() || GUEST });
  }

  function onEnter() {
    const gs = state.game_state;
    choice = null;
    sounds.stopAll();
    reveal = state.phase === 'RESULT' ? 'wait' : 'done';
    if (!gs) shown = null;
    else if (state.phase !== 'RESULT' || !shown) shown = scoresOf(gs);
    if (state.phase === 'TURN_DECIDE') {
      decided = false;
      if (solo || duo()) sounds.play('slot');
      if (duo()) setTimeout(() => { if (state.phase === 'TURN_DECIDE') net.send('START_ROUND'); }, 5000);
      setTimeout(() => { decided = true; sounds.stop('slot'); draw(); }, 2000);
    }
    if (state.phase === 'EXECUTE' && (solo || (duo() && role() === 'attacker'))) sounds.play('tick', { loop: true });
    if (myTurn()) vibrate(120);
  }

  const myTurn = () => ({ DEFENSE_SELECT: 'defender', ATTACK_SELECT: 'attacker', EXECUTE: 'defender' })[state?.phase] === role() && role() !== null;
  const picking = () => myTurn() && state.phase !== 'EXECUTE';

  function choose(n) {
    if (!picking()) return;
    choice = n;
    vibrate(20);
    net.send('SELECT_CHAIR', { chair_number: n });
    draw();
  }

  /* --- 画面 --- */

  function draw() {
    if (!state) return;
    const gs = state.game_state;
    const inGame = !!gs && state.phase !== 'LOBBY';
    render(hud, inGame && shown ? shown.map((p) => plate({
      ...p, role: state.phase === 'GAME_OVER' ? '' : p.id === gs.attacker_id ? 'sitting' : 'trapping',
    })).join('') : '');
    stage?.setPickable(picking(), state.phase === 'DEFENSE_SELECT' ? '仕掛ける' : '座る');
    draft(() => render(panel, view() + absent()));
    document.body.dataset.tone = tone();
  }

  /** 描き直しても、入力中の名前とカーソルを残す。 */
  function draft(redraw) {
    const before = $('name');
    const value = before?.value, focused = before && before === document.activeElement;
    redraw();
    const after = $('name');
    if (!before || !after || after === before) return;
    after.value = value;
    if (focused) after.focus();
  }

  function tone() {
    if (state.phase === 'RESULT' && reveal !== 'wait') return state.game_state.last_result === 'shock' ? 'shock' : 'safe';
    return myTurn() ? 'turn' : 'wait';
  }

  const say = (title, sub = '', extra = '') => `<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}${extra}`;
  const button = (action, label, kind = 'main', disabled = false) =>
    `<button type="button" class="btn btn-${kind}" data-action="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;

  /** 3Dが使えない端末のための番号ボタン。 */
  const numberPad = () => (stage || !picking() ? '' : `<div class="pad">${state.game_state.chairs.map((c) =>
    `<button type="button" data-action="chair" data-n="${c.number}" ${c.is_removed ? 'disabled' : ''} aria-pressed="${c.number === choice}">${c.number}</button>`).join('')}</div>`);

  function view() {
    const gs = state.game_state;
    if (solo && state.phase === 'LOBBY') {
      return say('電気椅子ゲーム', '12脚のうち1脚に電流が流れています。避けて座れば、番号がそのまま得点。先に40点で勝ち、3回感電したら負けです。', button('start', 'CPUと対戦する'));
    }
    if (!state.players[me]) {
      if (gs || online().length >= 2) return say('観戦中', gs ? 'このまま2人の対戦を見られます。' : 'この部屋は2人そろっています。始まるとここで見られます。');
      return duo() ? say('部屋を用意しています…') : partyForm();
    }
    // 親機がつながる前に入った人には、つながってから名前を聞く
    if (state.phase === 'LOBBY' && !duo() && state.players[me].name === GUEST) return partyForm();
    if (state.phase === 'LOBBY') return duo() ? duoLobby() : say('参加できました', '大きい画面で「ゲームを始める」を押すと始まります。');
    if (!gs || role() === null) return say('いま対戦中です', '次のゲームが始まるまでお待ちください。');

    const foe = esc(gs.viewer_role === 'attacker' ? nameOf(gs.defender_id) : nameOf(gs.attacker_id));
    const mine = myTurn();
    switch (state.phase) {
      case 'TURN_DECIDE':
        if (!decided) return say('先に座るのは…');
        return gs.first_attacker_id === me
          ? say('あなたが先に座ります', '相手がどのイスに仕掛けるか、よく見ていてください。')
          : say('あなたが先に仕掛けます', '相手が座りそうなイスを考えておきましょう。');
      case 'DEFENSE_SELECT':
        return mine
          ? say('電流を仕掛けるイスは？', solo ? '相手が座りそうなイスを読んで。' : '画面を相手に見せないように。', numberPad() + button('confirm', choice ? `${choice}番に仕掛ける` : 'イスをタップ', 'trap', !choice))
          : say(`${foe}が仕掛けています`, 'このあと、あなたが座るイスを選びます。');
      case 'ATTACK_SELECT':
        return mine
          ? say('どのイスに座る？', '電流がなければ、番号がそのまま得点。', numberPad() + button('confirm', choice ? `${choice}番に座る（+${choice}点）` : 'イスをタップ', 'main', !choice))
          : say(`${foe}が迷っています`, `あなたが仕掛けたのは<strong>${gs.trapped_chair}番</strong>。顔に出さないように。`);
      case 'EXECUTE':
        return mine
          ? say(`${foe}は${gs.selected_chair}番に座った`, '準備ができたら、スイッチを入れてください。', button('execute', '電流を流す', 'shock'))
          : say(`${gs.selected_chair}番に座りました`, `${foe}がスイッチに手をかけています。`, button('change', 'やっぱり座り直す', 'sub'));
      case 'RESULT': {
        if (reveal === 'wait') return say('…', '');
        const shocked = gs.last_result === 'shock';
        const sat = role() === 'attacker';
        const title = shocked ? (sat ? '感電！' : `${foe}が感電！`) : 'セーフ！';
        const sub = shocked
          ? `${sat ? 'あなた' : foe}の得点は0点になりました。`
          : `${sat ? 'あなた' : foe}に${gs.selected_chair}点。電流は<strong>${gs.trapped_chair}番</strong>でした。`;
        return say(title, sub, button('next', gs.winner_id ? '結果を見る' : '次へ', 'main', reveal !== 'done'));
      }
      case 'GAME_OVER': {
        const won = gs.winner_id === me;
        return say(won ? 'あなたの勝ち！' : `${foeName()}の勝ち`, esc(reason(gs)), solo ? button('start', 'もう一度') : duo() ? readyButton('もう一度') : '<p>大きい画面からもう一度遊べます。</p>');
      }
    }
    return '';
  }

  const nameField = (required) => `<label for="name">あなたの名前${required ? '' : '<small>（なくてもOK）</small>'}</label>
    <input id="name" name="name" maxlength="10" autocomplete="nickname" value="${esc(recall() || '')}" placeholder="例：カイ" ${required ? 'required' : ''}>`;

  const partyForm = () => `<form>${nameField(true)}
    <button class="btn btn-main" ${joining ? 'disabled' : ''}>${joining ? '参加しています…' : '参加する'}</button></form>`;

  function duoLobby() {
    const foe = online().find((p) => p.player_id !== me);
    const ready = state.config.ready ?? [];
    if (foe) {
      const title = foe.name === GUEST ? '相手が来ました！' : `${esc(foe.name)}と対戦`;
      if (ready.includes(me)) return say(title, 'スマホの画面は、おたがいに見せないように。', readyButton());
      return `<h1>${title}</h1>${ready.length ? '<p><strong>相手は準備できています</strong></p>' : ''}
        <form>${nameField(false)}<button class="btn btn-main">準備OK</button></form>`;
    }
    const canSend = navigator.share || navigator.clipboard;
    return say('相手に読んでもらう', '相手のスマホのカメラでこのQRコードを読むと、対戦相手としてつながります。',
      `<div class="qr" role="img" aria-label="参加用のQRコード">${invite.qr}</div>${canSend ? button('invite', copied ? 'リンクをコピーしました' : 'リンクを送る', 'sub') : ''}`);
  }

  function readyButton(label) {
    const ready = state.config.ready ?? [];
    if (ready.includes(me)) return button('ready', '相手を待っています…', 'main', true);
    return (ready.length ? '<p><strong>相手は準備できています</strong></p>' : '') + button('ready', label);
  }

  /** 対戦中に相手の接続が切れたときの案内。 */
  function absent() {
    const gs = state.game_state;
    if (solo || !gs || role() === null) return '';
    const foe = state.players[me === gs.player1_id ? gs.player2_id : gs.player1_id];
    if (!foe || foe.is_connected) return '';
    return `<p><strong>${esc(foe.name)}の接続が切れています。</strong>戻ると続きから遊べます。</p>${duo() ? button('quit', 'やめて最初に戻る', 'sub') : ''}`;
  }

  async function sendInvite() {
    try {
      if (navigator.share) return await navigator.share({ title: '電気椅子ゲーム', text: '電気椅子ゲームで対戦しよう', url: invite.url });
      await navigator.clipboard.writeText(invite.url);
      copied = true;
      draw();
    } catch { /* 共有をやめただけなら何もしない */ }
  }

  const nameOf = (id) => (id === state.game_state.player1_id ? state.game_state.player1_name : state.game_state.player2_name);
  const foeName = () => esc(nameOf(state.game_state.player1_id === me ? state.game_state.player2_id : state.game_state.player1_id));

  panel.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = new FormData(event.target).get('name').trim();
    if (name) remember(name);
    if (duo()) {
      net.send('JOIN', { name: name || `${Object.keys(state.players).indexOf(me) + 1}P` });
      net.send('READY');
      return;
    }
    if (!name) return;
    joining = net.send('JOIN', { name });
    draw();
  });

  panel.addEventListener('click', (event) => {
    const b = event.target.closest('[data-action]');
    if (!b || b.disabled) return;
    const act = b.dataset.action;
    if (act === 'chair') return choose(Number(b.dataset.n));
    if (act === 'invite') return sendInvite();
    const message = { start: 'START_GAME', confirm: 'CONFIRM_SELECTION', execute: 'EXECUTE_SHOCK', change: 'CHANGE_SEAT', next: 'NEXT_ROUND', ready: 'READY', quit: 'RESET_GAME' }[act];
    if (net.send(message)) vibrate(act === 'execute' ? 150 : 40);
  });
}

/** サーバーの短い勝因を、読んでわかる文にする。 */
export function reason(gs) {
  const text = {
    '40点到達': '先に40点を取りました。',
    '電流3回': '3回目の感電で決着です。',
    '逆転不可能': '残りのイスを全部取っても追いつけない差がつきました。',
  }[gs.win_reason];
  return text ?? `${gs.win_reason}。${gs.win_reason?.includes('同点') ? '先に座った側の勝ちです。' : '得点の多いほうの勝ちです。'}`;
}
