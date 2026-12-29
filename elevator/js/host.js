/** 親機。みんなで見る大きい画面。 */
import { RoomConnection, basePath } from '../../static/js/connection.js';
import { esc, render } from '../../static/js/shared.js';
import qrcode from '../../static/js/vendor/qrcode.js';
import { castOf } from './cast.js';
import { MAX_PLAYERS, MIN_PLAYERS, isCpu } from './rules.js';
import { Show } from './show.js';

export function startHost({ roomId }) {
  const $ = (id) => document.getElementById(id);
  const joinUrl = `${location.origin}${basePath()}/play/${roomId}`;
  const qr = qrcode(0, 'M');
  qr.addData(joinUrl);
  qr.make();
  $('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  $('join-url').textContent = joinUrl.replace(/^https?:\/\//, '');

  let state = null, lastPhase = null, auto = null;
  const show = new Show({ send: (type) => net.send(type), lobbySide: 0.36, lobbyTop: 0.32, stageOptions: { inset: { top: 0.2, bottom: 0.2 } } });
  const net = new RoomConnection(roomId, 'HOST-' + Math.random().toString(36).slice(2, 11), {
    onStatus: (ok) => { $('offline').hidden = ok; },
    onState: (next) => {
      state = next;
      show.update(state);
      if (state.phase !== lastPhase) {
        clearTimeout(auto);
        if (state.phase === 'RESULT') auto = setTimeout(() => net.send('NEXT'), 9000);
      }
      lastPhase = state.phase;
      draw();
    },
  });

  function draw() {
    const lobby = !state.game_state;
    $('lobby').hidden = !lobby;
    $('game').hidden = lobby;
    if (!lobby) {
      const label = { RESULT: state.game_state.floor < state.game_state.floors ? '次の階へ' : '結果発表', GAME_OVER: 'もう一度' }[state.phase];
      $('next').hidden = !label;
      $('next').textContent = label ?? '';
      return;
    }
    const players = Object.values(state.players).filter((p) => p.is_connected);
    render($('players'), Array.from({ length: MAX_PLAYERS }, (_, i) => {
      const p = players[i];
      if (!p) return `<li>${i < MIN_PLAYERS ? 'スマホで参加' : ''}</li>`;
      const photo = show.photos[p.char];
      return `<li class="on" style="--c:${castOf(p.char).color}">${photo ? `<img src="${photo}" alt="">` : ''}<span>${esc(p.name)}</span></li>`;
    }).join(''));
    const missing = MIN_PLAYERS - players.length;
    $('start').disabled = missing > 0;
    $('start').textContent = missing > 0 ? `あと${missing}人` : `${players.length}人で始める`;
    $('cpu-more').disabled = players.length >= MAX_PLAYERS;
    $('cpu-less').disabled = !players.some((p) => isCpu(p.player_id));
  }

  $('start').addEventListener('click', () => net.send('START_GAME'));
  $('cpu-more').addEventListener('click', () => net.send('ADD_CPU'));
  $('cpu-less').addEventListener('click', () => net.send('REMOVE_CPU'));
  $('next').addEventListener('click', () => net.send(state.phase === 'GAME_OVER' ? 'START_GAME' : 'NEXT'));
  $('quit').addEventListener('click', () => net.send('RESET_GAME'));
}
