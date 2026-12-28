/** スマホの操作画面。通信相手はサーバーでもひとり用CPUでもよい。 */
import { createStage } from './stage.js';
import { Director } from './director.js';
import { Sounds } from './sound.js';
import { Countdown, esc, plate, render, scoresOf } from './ui.js';

const recall = () => { try { return localStorage.getItem('party_box_player_name'); } catch { return ''; } };
const remember = (name) => { try { localStorage.setItem('party_box_player_name', name); } catch { /* 保存できなくても遊べる */ } };

/**
 * @param {{ connect: (handlers) => {send: Function}, me: string, solo?: boolean }} options
 */
export function startPlayer({ connect, me, solo = false }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('panel'), hud = $('hud'), stageEl = $('stage');
  let state = null;
  let choice = null;       // まだ決定していない椅子
  let shown = null;        // 画面に出している得点（結果が見えるまで更新しない）
  let reveal = 'done';     // 'wait' → 'outcome' → 'done'
  let decided = false;     // 先攻の発表が終わったか
  let joining = false;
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
      if (solo || mine) sounds.play(shocked ? 'shock' : 'safe');
      vibrate(shocked && mine ? [200, 60, 200, 60, 400] : 80);
    }
    draw();
  });
  const countdown = new Countdown($('timer'), () => net.send('TIMEOUT'));

  const net = connect({
    onStatus: (ok) => { $('offline').hidden = ok; if (!ok) joining = false; },
    onState: (next) => {
      state = next;
      const entered = state.phase !== lastPhase;
      lastPhase = state.phase;
      if (entered) onEnter();
      director.update(state, { showTrap: role() === 'defender' });
      countdown.set(state.game_state);
      draw();
    },
  });

  const role = () => state?.game_state?.viewer_role ?? null;

  function onEnter() {
    const gs = state.game_state;
    choice = null;
    sounds.stopAll();
    reveal = state.phase === 'RESULT' ? 'wait' : 'done';
    if (!gs) shown = null;
    else if (state.phase !== 'RESULT' || !shown) shown = scoresOf(gs);
    if (state.phase === 'TURN_DECIDE') {
      decided = false;
      if (solo) sounds.play('slot');
      setTimeout(() => { decided = true; sounds.stop('slot'); draw(); }, 2000);
    }
    if (state.phase === 'EXECUTE' && solo) sounds.play('tick', { loop: true });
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
    const inGame = !!gs && state.phase !== 'LOBBY' && role() !== null;
    render(hud, inGame && shown ? shown.map((p) => plate({
      ...p, role: state.phase === 'GAME_OVER' ? '' : p.id === gs.attacker_id ? 'sitting' : 'trapping',
    })).join('') : '');
    stage?.setPickable(picking(), state.phase === 'DEFENSE_SELECT' ? '仕掛ける' : '座る');
    render(panel, view());
    document.body.dataset.tone = tone();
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
      const saved = esc(recall() || '');
      return `<form id="join"><label for="name">あなたの名前</label>
        <input id="name" name="name" maxlength="10" autocomplete="nickname" value="${saved}" placeholder="例：カイ" required>
        <button class="btn btn-main" ${joining ? 'disabled' : ''}>${joining ? '参加しています…' : '参加する'}</button></form>`;
    }
    if (state.phase === 'LOBBY') return say('参加できました', '大きい画面で「ゲームを始める」を押すと始まります。');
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
        return say(won ? 'あなたの勝ち！' : `${foeName()}の勝ち`, esc(reason(gs)), solo ? button('start', 'もう一度') : '<p>大きい画面からもう一度遊べます。</p>');
      }
    }
    return '';
  }

  const nameOf = (id) => (id === state.game_state.player1_id ? state.game_state.player1_name : state.game_state.player2_name);
  const foeName = () => esc(nameOf(state.game_state.player1_id === me ? state.game_state.player2_id : state.game_state.player1_id));

  panel.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = new FormData(event.target).get('name').trim();
    if (!name) return;
    remember(name);
    joining = net.send('JOIN', { name });
    draw();
  });

  panel.addEventListener('click', (event) => {
    const b = event.target.closest('[data-action]');
    if (!b || b.disabled) return;
    const act = b.dataset.action;
    if (act === 'chair') return choose(Number(b.dataset.n));
    const message = { start: 'START_GAME', confirm: 'CONFIRM_SELECTION', execute: 'EXECUTE_SHOCK', change: 'CHANGE_SEAT', next: 'NEXT_ROUND' }[act];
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
