/** 入口。CPU対戦はこの画面のまま始め、2人対戦は新しい部屋へ移る。 */
import { content, scene } from './art.js';
import { LocalRoom } from './local.js';
import { how, startPlay, wait } from './play.js';
import { CPU_NAME, TITLE } from './theme.js';
import { newRoomId } from '../static/framework/kit/room.js';

const soloOnly = 'solo' in document.body.dataset; // サーバーのない試遊版では <body data-solo>
const app = document.getElementById('app');
app.className = 'sheet';
app.innerHTML = `<h1>${TITLE}</h1>${scene()}${how()}
  <div class="modes">${soloOnly ? '' : '<button type="button" class="btn main" id="duel">2人で対戦<small>スマホ2台で、すぐ勝負</small></button>'}
  <button type="button" class="btn ${soloOnly ? 'main' : ''}" id="solo">${CPU_NAME}と対戦<small>ひとりで遊ぶ</small></button></div>`;
document.getElementById('box').style.transform = 'translate(195px, 338px)';
document.getElementById('box').setAttribute('class', 'peek');
document.getElementById('content').innerHTML = content('bomb');
document.getElementById('duel')?.addEventListener('click', () => { location.href = `play/${newRoomId()}`; });
document.getElementById('solo').addEventListener('click', () => startPlay({ solo: true, connect: (on) => new LocalRoom(on, wait) }));
