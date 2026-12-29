/** ひとり用の画面。大きい画面の演出と、手元の操作を1つにまとめたもの。 */
import { render } from '../../static/framework/kit/ui.js';
import { CAST } from './cast.js';
import { button, castGrid, chooseView, finalView, gainNote, say } from './controls.js';
import { LocalGame } from './local-game.js';
import { MAX_PICK } from './rules.js';
import { Show, signed } from './show.js';

const panel = document.getElementById('panel');
const me = 'P-you';
let state = null, char = 'cat', draft = { count: 5, say: null }, lastKey = null;

const game = new LocalGame({
  me,
  onState: (next) => {
    state = next;
    const gs = state.game_state;
    const key = `${state.phase}:${gs.floor}`;
    if (key !== lastKey && state.phase === 'CHOOSE') draft = { count: Math.max(1, Math.min(MAX_PICK, Math.floor(gs.limit / gs.players.length))), say: null };
    if (key !== lastKey && state.phase === 'FINAL') draft.count = gs.my_pick;
    lastKey = key;
    show.update(state);
    draw();
  },
});
const show = new Show({ me, send: (type) => game.send(type), stageOptions: { inset: { top: 0.2, bottom: 0.1 } } });

/** 始まる前は全キャラクターを並べ、選んだ1人に寄る。 */
const parade = () => show.update({
  phase: 'LOBBY', game_state: null, focus: char,
  players: Object.fromEntries(CAST.map((c) => [c.id, { player_id: c.id, name: c.name, char: c.id, is_connected: true }])),
});

function draw() {
  const gs = state?.game_state;
  document.body.dataset.phase = gs ? state.phase : 'LOBBY';
  document.body.dataset.tone = state?.phase === 'RESULT' ? (gs.result.gains[me] < 0 ? 'fell' : 'safe') : '';
  render(panel, view(gs));
}

function view(gs) {
  if (!gs) {
    return `<p class="rule">金塊をこっそり持ち込もう。合計が重すぎると、<strong>多い人から落ちる</strong>！</p>
      ${castGrid(char, [], show.photos)}${button('start', 'このキャラで乗る')}`;
  }
  switch (state.phase) {
    case 'CHOOSE': return chooseView({ gs, draft, me });
    case 'FINAL': return finalView({ gs, draft, me, photos: show.photos });
    case 'REVEAL': return say(`あなたは${gs.my_pick}本`, '落ちませんように…');
    case 'RESULT': {
      const gain = gs.result.gains[me];
      return say(gain < 0 ? `落下！ ${signed(gain)}点` : `${signed(gain)}点！`, gainNote(gs, me), button('next', gs.floor < gs.floors ? '次の階へ' : '結果発表'));
    }
    case 'GAME_OVER': {
      const score = gs.players.find((p) => p.id === me).score;
      const place = gs.players.filter((p) => p.score > score).length + 1;
      return say(place === 1 ? 'あなたの優勝！' : `あなたは${place}位`, '', button('start', 'もう一度') + button('cast', 'キャラを変える', 'sub'));
    }
  }
  return '';
}

panel.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b || b.disabled) return;
  const { action } = b.dataset;
  if (b.dataset.char) { char = b.dataset.char; parade(); }
  if (b.dataset.count) draft.count = Number(b.dataset.count);
  if (action === 'less') draft.count--;
  if (action === 'more') draft.count++;
  if (action === 'cast') { state = null; parade(); }
  if (b.dataset.say) draft.say = Number(b.dataset.say) === draft.say ? null : Number(b.dataset.say);
  if (action === 'start') return game.start(char);
  if (action === 'pick') return game.send('PICK', draft);
  if (action === 'unpick') return game.send('UNPICK');
  if (action === 'next') return game.send('NEXT');
  draw();
});

parade();
draw();
