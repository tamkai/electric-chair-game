/** スマホの操作画面。 */
import { RoomConnection } from '../../static/js/connection.js';
import { Countdown, esc, render } from '../../static/js/shared.js';
import { CAST } from './cast.js';
import { button, castGrid, chooseView, finalView, gainNote, say } from './controls.js';
import { createFigure } from './figure.js';
import { MAX_PICK } from './rules.js';
import { signed } from './show.js';
import { portraits } from './view.js';

const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* 保存できなくても遊べる */ } },
};

export function startPlayer({ roomId, me }) {
  const $ = (id) => document.getElementById(id);
  const panel = $('panel');
  const vibrate = (pattern) => navigator.vibrate?.(pattern);
  const photos = portraits();
  const figure = createFigure($('stage'));
  let state = null, draft = { count: 3, say: null }, lastKey = null, editing = false;
  let char = store.get('yokubari_char') ?? CAST[Math.floor(Math.random() * CAST.length)].id;

  const countdown = new Countdown($('timer'), () => net.send('TIMEOUT'));
  const net = new RoomConnection(roomId, me, {
    onStatus: (ok) => { $('offline').hidden = ok; },
    onState: (next) => {
      state = next;
      const gs = state.game_state;
      const key = `${state.phase}:${gs?.floor}`;
      if (key !== lastKey) onEnter();
      lastKey = key;
      countdown.set(['CHOOSE', 'FINAL'].includes(state.phase) ? gs : null);
      if (state.phase === 'REVEAL') watchStuck(gs);
      draw();
    },
  });

  let stuck = null;
  /** 親機が閉じてしまっても先へ進めるよう、上限の時間が来たら知らせる。 */
  function watchStuck(gs) {
    clearTimeout(stuck);
    const left = gs.current_timer_duration - (gs.server_now - gs.timer_started_at);
    stuck = setTimeout(() => { if (state.phase === 'REVEAL') net.send('TIMEOUT'); }, Math.max(0, left) * 1000 + 1500);
  }

  function onEnter() {
    const gs = state.game_state;
    if (state.phase === 'CHOOSE' && mine()) { draft = { count: Math.max(1, Math.min(MAX_PICK, Math.floor(gs.limit / gs.players.length))), say: null }; vibrate(100); }
    if (state.phase === 'FINAL' && mine()) { draft.count = gs.my_pick; vibrate(100); }
    if (state.phase === 'RESULT' && mine()) vibrate(gs.result.gains[me] < 0 ? [200, 60, 200, 60, 500] : 90);
  }

  const mine = () => state.game_state?.players.find((p) => p.id === me);
  const joined = () => !!state.players[me];
  const taken = () => Object.values(state.players).filter((p) => p.player_id !== me && p.is_connected && !p.player_id.startsWith('CPU-')).map((p) => p.char);

  function draw() {
    if (!state) return;
    const gs = state.game_state, player = mine();
    const used = taken();
    if (!gs && !joined() && used.includes(char)) char = CAST.find((c) => !used.includes(c.id))?.id ?? char;
    figure?.show(player?.char ?? char, { spin: !gs });
    $('stage').classList.toggle('is-watching', !!gs && !player);
    if (!gs) figure?.set('idle');
    else if (player) pose(gs);
    document.body.dataset.tone = state.phase === 'RESULT' && player ? (gs.result.gains[me] < 0 ? 'fell' : 'safe') : '';
    render($('hud'), player ? `<span>${gs.floor}階</span><b>${String(player.score).replace('-', '−')}<small>点</small></b>` : '');

    const before = $('name'), value = before?.value, focused = before && before === document.activeElement;
    render(panel, view(gs, player) + alone());
    const after = $('name');
    if (after && before && after !== before) { after.value = value; if (focused) after.focus(); } // 入力中の名前を残す
  }

  function pose(gs) {
    if (state.phase === 'CHOOSE') return gs.my_pick === null ? figure?.set('carry', draft.count) : figure?.set('covered', gs.my_pick);
    if (state.phase === 'FINAL') return gs.chosen.includes(me) ? figure?.set('covered', gs.my_pick) : figure?.set('carry', draft.count);
    if (state.phase === 'REVEAL') return figure?.set('covered', gs.my_pick);
    if (state.phase === 'RESULT') return gs.result.gains[me] < 0 ? figure?.set('fall') : figure?.set('cheer', gs.my_pick);
    return figure?.set(gs.winners.includes(me) ? 'cheer' : 'sad');
  }

  function view(gs, player) {
    if (!gs) {
      if (!joined() || editing) return joinForm();
      return say(`${esc(state.players[me].name)}、参加完了！`, '全員そろったら、大きい画面で始めます。', button('edit', 'キャラや名前を変える', 'sub'));
    }
    if (!player) return say('いまゲーム中です', '大きい画面でいっしょに見てください。次のゲームから参加できます。');
    switch (state.phase) {
      case 'CHOOSE': return chooseView({ gs, draft, me });
      case 'FINAL': return finalView({ gs, draft, me, photos });
      case 'REVEAL': return say('大きい画面を見て！', `あなたは${gs.my_pick}本持っています`);
      case 'RESULT': {
        const gain = gs.result.gains[me];
        return say(gain < 0 ? `落下！ ${signed(gain)}点` : `${signed(gain)}点！`, gainNote(gs, me));
      }
      case 'GAME_OVER': {
        const place = gs.players.filter((p) => p.score > player.score).length + 1;
        return say(gs.winners.includes(me) ? 'あなたの優勝！' : `${place}位`, `${gs.players.length}人中・${String(player.score).replace('-', '−')}点`);
      }
    }
    return '';
  }

  const joinForm = () => `<form>${castGrid(char, taken(), photos)}
    <label for="name">名前</label>
    <div class="row"><input id="name" name="name" maxlength="10" autocomplete="nickname" required placeholder="例：カイ" value="${esc(store.get('party_box_player_name') ?? '')}">
    <button class="btn btn-main">${joined() ? '決定' : '参加する'}</button></div></form>`;

  const alone = () => (state.host_client_id ? '' : '<p class="notice">大きい画面（親機）が開いていません。親機を開き直すと続けられます。</p>');

  panel.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = new FormData(event.target).get('name').trim();
    if (!name) return;
    store.set('party_box_player_name', name);
    store.set('yokubari_char', char);
    editing = false;
    net.send('JOIN', { name, char });
    vibrate(40);
  });

  panel.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b || b.disabled) return;
    const { action } = b.dataset;
    if (b.dataset.char) char = b.dataset.char;
    if (b.dataset.count) draft.count = Number(b.dataset.count);
    if (b.dataset.say) draft.say = Number(b.dataset.say) === draft.say ? null : Number(b.dataset.say);
    if (action === 'less') draft.count--;
    if (action === 'more') draft.count++;
    if (action === 'pick') net.send('PICK', draft);
    if (action === 'unpick') net.send('UNPICK');
    if (action === 'edit') { editing = true; char = state.players[me].char; }
    if (b.type !== 'submit') { vibrate(action === 'pick' ? 60 : 15); draw(); }
  });
}
