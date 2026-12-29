/**
 * ゲームの状態を、舞台の演出・文字・音に変える。親機とひとり用の画面が共用する。
 */
import { Countdown, esc, render } from '../../static/framework/kit/ui.js';
import { SAYS, SILENT, castOf } from './cast.js';
import { FLOORS, KING_BONUS, UNDERDOG_BONUS } from './rules.js';
import { Sounds } from './sound.js';
import { createElevator } from './stage.js';
import { portraits } from './portraits.js';

export const signed = (n) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Show {
  /** send: 進行の合図を送る関数。me: この画面で遊んでいる人（ひとり用だけ）。 */
  constructor({ send, stageOptions, me = null, lobbySide = 0, lobbyTop = 0 }) {
    Object.assign(this, { lobbySide, lobbyTop }); // 参加受付の板でふさがる、画面右側の割合
    const $ = (id) => document.getElementById(id);
    this.el = { floor: $('floor'), meter: $('meter'), caption: $('caption'), board: $('board') };
    this.send = send;
    this.me = me;
    this.sounds = new Sounds();
    this.stage = createElevator($('stage'), stageOptions);
    this.photos = portraits();
    this.countdown = new Countdown($('timer'), () => send('TIMEOUT'));
    this.key = null;
    this.total = null;    // 発表中に積み上がった本数
    this.line = null;     // 発表中の見出し [大, 小]
    this.busy = false;    // 上の階へ移動中。乗ってくる人を待たせる
    this.riding = null;
  }

  nameOf(id) { return esc(this.gs.players.find((p) => p.id === id)?.name); }

  update(state) {
    this.state = state;
    const gs = this.gs = state.game_state;
    const key = gs ? `${state.phase}:${gs.floor}` : 'LOBBY';
    const entered = key !== this.key, first = this.key === null;
    this.key = key;
    if (this.stage) this.stage.lobbyTop = gs ? 0 : this.lobbyTop;
    if (this.stage) this.stage.side = gs || innerWidth < innerHeight ? 0 : this.lobbySide;
    const deciding = ['CHOOSE', 'FINAL'].includes(state.phase);
    this.countdown.set(deciding ? gs : null); // 発表中の上限は見せない
    if (state.phase === 'REVEAL' && !this.guard) this.guard = setTimeout(() => { this.guard = null; this.send('SHOWN'); }, 60000);
    if (state.phase !== 'REVEAL') { clearTimeout(this.guard); this.guard = null; }
    if (entered) this.enter(first);
    if (deciding) this.seat();
    if (!gs) {
      this.stage?.lineUp(Object.values(state.players).filter((p) => p.is_connected).map((p) => ({ id: p.player_id, name: p.name, char: p.char })), { focus: state.focus });
    }
    this.draw();
  }

  async enter(first) {
    const { stage, gs, state, key } = this;
    this.total = null; this.line = null;
    if (!gs) return;
    stage?.setCast(gs.players);
    const here = () => this.key === key;

    if (state.phase === 'CHOOSE') {
      if (!first && gs.floor > 1 && stage) {
        this.busy = true;
        this.sounds.motor(2.2);
        await stage.ride();
        this.busy = false;
        this.sounds.chime();
      }
      this.busy = false;
      if (this.gs?.floor !== gs.floor) return;
      stage?.clear(); // 上がっている間に全員が決めていても、ここで前の階の様子を片づける
      this.seat();
    }
    if (state.phase === 'FINAL') this.sounds.chime();
    if (state.phase === 'REVEAL') {
      while (this.busy || this.boarding) { await sleep(60); if (!here()) return; }
      await sleep(500);
      if (!here()) return;
      const done = stage ? await stage.reveal({ picks: gs.picks, underdogs: gs.underdogs.filter((id) => gs.result.riding.includes(id)), limit: gs.limit, result: gs.result, riders: gs.result.riding }, (step, data) => this.cue(step, data)) : await this.tell();
      if (done && here()) this.send('SHOWN');
    }
    if (state.phase === 'RESULT') {
      this.total = gs.result.riding.reduce((sum, id) => sum + gs.picks[id], 0);
      if (first) stage?.showResult({ picks: gs.picks, result: gs.result });
    }
    if (state.phase === 'GAME_OVER') {
      if (!first && stage) { this.sounds.motor(2.2); this.busy = true; await stage.ride(); this.busy = false; if (!here()) return; }
      stage?.clear();
      const ranking = [...gs.players].sort((a, b) => b.score - a.score);
      this.sounds.fanfare();
      stage?.celebrate(ranking, gs.winners);
      this.draw();
    }
  }

  /** 決めた人から順に乗せる。いちどに来ても1人ずつ歩かせる。 */
  async seat() {
    if (this.boarding || this.busy || !['CHOOSE', 'FINAL'].includes(this.state.phase) || !this.stage) return;
    const { stage } = this, floor = `:${this.gs.floor}`;
    this.boarding = true;
    const boarders = () => (this.state.phase === 'CHOOSE' ? this.gs.chosen : this.gs.players.map((p) => p.id));
    for (const r of stage.riders.values()) if (r.aboard && !boarders().includes(r.id)) stage.leave(r.id);
    for (;;) {
      const next = this.gs && boarders().find((id) => stage.riders.get(id) && !stage.riders.get(id).aboard);
      if (!next || !this.key.endsWith(floor) || this.state.phase === 'REVEAL') break;
      stage.board(next);
      this.gossip();
      this.sounds.step();
      await sleep(380);
    }
    this.boarding = false;
    if (this.gs) this.gossip();
  }

  /** 乗っている人の「言いふらし」を吹き出しにする。 */
  gossip() {
    const open = this.state.phase !== 'CHOOSE';
    for (const { id } of this.gs.players) this.stage?.say(id, open && this.stage.riders.get(id)?.aboard ? SAYS[this.gs.says[id]] ?? SILENT : null);
  }

  /** 発表の進み具合に合わせて、見出しと音を変える。 */
  cue(step, data = {}) {
    const { sounds, gs } = this;
    const names = (ids) => (ids.length > 2 ? `${ids.length}人` : ids.map((id) => this.nameOf(id)).join('と'));
    switch (step) {
      case 'start': this.gossip(); this.total = 0; this.line = ['出発します！', this.changed().length ? `最後に${this.changed().length}人が本数を変えました` : 'だれも本数を変えませんでした']; sounds.chime(); break;
      case 'open': {
        this.total = data.total;
        const before = gs.firsts[data.id];
        this.line = [`${before === data.count ? '' : `${before}本から… `}${this.nameOf(data.id)}は${data.count}本`, data.total > gs.limit ? '重量オーバー！' : `あと${gs.limit - data.total}本まで大丈夫`];
        sounds.coins(data.count, data.total / gs.limit);
        if (data.total > gs.limit) sounds.buzzer();
        break;
      }
      case 'safe': this.line = ['セーフ！', data.total === gs.limit ? '制限ぴったり！' : `${gs.limit - data.total}本の余裕でした`]; sounds.fanfare(); break;
      case 'over': this.line = ['重すぎる！', `${data.total - gs.limit}本オーバー`]; sounds.buzzer(); break;
      case 'snap': this.line = ['ブチッ', '']; sounds.snap(); break;
      case 'drop': sounds.thud(); break;
      case 'worst': this.line = [data.first ? 'いちばん欲ばったのは…' : 'まだ重い！ 次は…', '']; sounds.drumroll(data.first ? 1.3 : 0.85); break;
      case 'fall': this.line = [`${names(data.ids)}が落ちた！`, `${gs.picks[data.ids[0]]}本も持っていました`]; sounds.whistle(); break;
      case 'crash': sounds.thud(); break;
      case 'lighter': this.total = data.total; break;
      case 'king': this.line = [`欲ばり王は${this.nameOf(data.id)}！`, `いちばん多く持って乗りきったので得点${KING_BONUS}倍`]; sounds.fanfare(); break;
      case 'underdog': this.line = [`${names(data.ids)}、逆転チャンス成功！`, `最下位から乗りきったので得点${UNDERDOG_BONUS}倍`]; sounds.fanfare(); break;
      case 'settled': this.line = data.riders.length ? ['軽くなった！', `${names(data.riders)}は助かりました`] : ['全員落ちた！', 'エレベーターは空っぽです']; sounds.chime(); break;
    }
    this.draw();
  }

  changed() { return this.gs.players.filter(({ id }) => this.gs.picks[id] !== this.gs.firsts[id]); }

  /** 3Dが使えない端末では、文字だけで発表する。 */
  async tell() {
    const { gs, key } = this;
    let total = 0;
    for (const [index, id] of gs.result.order.entries()) {
      this.cue('open', { id, count: gs.picks[id], total: total += gs.picks[id], index });
      await sleep(900);
    }
    for (const ids of gs.result.falls) { this.cue('fall', { ids }); await sleep(1600); }
    this.cue(gs.result.falls.length ? 'settled' : 'safe', { total, riders: gs.result.riding });
    await sleep(1200);
    return this.key === key;
  }

  /* --- 文字 --- */

  draw() {
    const { gs, state, el } = this;
    document.body.dataset.phase = gs ? state.phase : 'LOBBY';
    if (!gs) return;
    const over = state.phase === 'GAME_OVER';
    render(el.floor, over ? '<b>最上階</b>' : `<b>${gs.floor}</b>階<small>／${FLOORS}階</small>${gs.bonus > 1 ? `<em>すべて${gs.bonus}倍</em>` : ''}`);
    const shown = this.total ?? 0;
    el.meter.hidden = over || this.total === null;
    el.meter.classList.toggle('is-over', shown > gs.limit);
    if (!el.meter._html) render(el.meter, '<div class="gauge"><i></i></div><p><b></b><span></span></p>');
    el.meter.querySelector('i').style.width = `${Math.min(100, shown / gs.limit * 100)}%`;
    el.meter.querySelector('b').textContent = shown;
    el.meter.querySelector('span').textContent = `／${gs.limit}本`;
    const [title, sub] = this.headline();
    render(el.caption, `<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}`);
    this.drawBoard(over);
  }

  headline() {
    const { gs, state } = this;
    switch (state.phase) {
      case 'CHOOSE': return [`全員で<strong>${gs.limit}本</strong>まで`, this.me ? '' : gs.floor === FLOORS ? '最上階は得点も減点も3倍！ 金塊を何本持ち込む？' : 'スマホで、金塊の数とセリフを決めよう'];
      case 'FINAL': return ['信じる？ 疑う？', this.me ? '' : `全員で${gs.limit}本まで。セリフを見て、本数を最終決定！`];
      case 'REVEAL': return this.line ?? ['ドアが閉まります', ''];
      case 'RESULT': {
        const { falls, riding } = gs.result;
        if (!falls.length) return ['全員セーフ！', '持ち込んだ分が得点'];
        return riding.length ? [`${falls.flat().length}人が落下`, '落ちた人は、持っていた分だけマイナス'] : ['全員落下！', 'みんな欲ばりすぎました'];
      }
      case 'GAME_OVER': return [`${gs.winners.map((id) => this.nameOf(id)).join('と')}の${gs.winners.length > 1 ? '同時優勝' : '優勝'}！`, ''];
    }
    return ['', ''];
  }

  drawBoard(over) {
    const { gs, state } = this;
    const list = over ? [...gs.players].sort((a, b) => b.score - a.score) : gs.players;
    const best = Math.max(...gs.players.map((p) => p.score));
    this.el.board.classList.toggle('many', list.length > 6);
    render(this.el.board, list.map((p) => {
      const online = state.players[p.id]?.is_connected ?? true;
      const gain = state.phase === 'RESULT' ? gs.result.gains[p.id] : null;
      const status = !online ? '切断中' : ['CHOOSE', 'FINAL'].includes(state.phase) ? (gs.chosen.includes(p.id) ? 'OK' : '考え中') : '';
      const photo = this.photos[p.char];
      return `<li class="${gain < 0 ? 'fell' : ''} ${p.score === best && best > 0 ? 'lead' : ''} ${p.id === this.me ? 'me' : ''}" style="--c:${castOf(p.char).color}">
        ${photo ? `<img src="${photo}" alt="${castOf(p.char).name}">` : ''}
        <span class="name">${esc(p.name)}</span><b class="score">${String(p.score).replace('-', '−')}${!over && state.phase !== 'RESULT' && gs.underdogs.includes(p.id) ? `<i title="逆転チャンス">${UNDERDOG_BONUS}倍</i>` : ''}</b>
        ${gain ? `<em class="gain">${signed(gain)}</em>` : status ? `<em class="status ${status === 'OK' ? 'ok' : ''}">${status}</em>` : ''}</li>`;
    }).join(''));
  }
}
