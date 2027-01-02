/** ひとり用のCPU乗組員。人と同じ操作（handle）だけで動く。聞こえた指示（shouted）にしか反応しない。 */
import { DIR_NAME, verb } from './words.js';

const CREW = ['タツ', 'ミオ', 'ゲン'];
const REPLY = ['それ俺だ！', 'はいはーい！', '私のやつ！', 'まかせろ！'], BUSY = ['穴おさえてる！ちょっと待って！', '手が足りない！'];
const between = (a, b) => a + Math.random() * (b - a), pick = (list) => list[Math.floor(Math.random() * list.length)];

/** say(no, 文, 種類) で声を出す。種類は order（指示）、reply（返事）、wave（大波）。 */
export function addCrew(local, say) {
  const ids = CREW.map((_, i) => `CPU-${i + 1}`), plans = new Map();
  local.cpus = ids;
  ids.forEach((id, i) => local.act(id, 'JOIN', { name: CREW[i] }));
  const no = (id) => local.room.players[id].no;

  /** 同じことを1回だけ、少し迷ってからやる。 */
  const soon = (key, wait, run) => { if (!plans.has(key)) plans.set(key, { left: wait, run }); };

  local.onTick = (dt) => {
    const { game, phase } = local.room;
    if (phase !== 'PLAY' && phase !== 'BREAK') { plans.clear(); return; }
    for (const plan of plans.values()) if (plan.left > 0 && (plan.left -= dt) <= 0) plan.run();
    if (phase === 'BREAK') {
      for (const id of ids) for (const c of game.crew[id]?.controls ?? []) soon(`check${game.zone}:${c.id}`, between(1, 5), () => local.act(id, 'SET', { id: c.id, value: c.kind === 'lever' ? c.value % 3 + 1 : 1 - c.value }));
      return;
    }
    for (const id of ids) {
      const c = game.crew[id];
      if (!c) continue;
      if (c.leak) { const { id: leak, holes } = c.leak; soon(`leak${leak}`, holes.length === 4 ? 4 : between(1, 2.5), () => local.act(id, 'HOLD', { count: holes.length })); }
      if (game.wave && !game.wave.after) {
        const w = game.wave, key = `wave${game.next.wave}:${id}`;
        if (w.lookout === id) soon(key, 1, () => { say(no(id), `${DIR_NAME[w.dir]}に傾けろ！`, 'wave'); local.act(id, 'SHOUT'); });
        if (w.shouted) soon(`${key}t`, between(0.4, 1.5), () => local.act(id, 'TILT', { dir: Math.random() < 0.9 ? w.dir : 0 }));
        continue;
      }
      if (c.tilt) local.act(id, 'TILT', { dir: 0 });
      if (c.order && !c.order.shouted) {
        const o = c.order;
        soon(`shout${o.id}`, between(0.6, 1.6), () => { if (c.order !== o) return; say(no(id), `${o.name}を${verb(o.kind, o.to)}`, 'order'); local.act(id, 'SHOUT'); });
      }
    }
    for (const [reader, { order: o }] of Object.entries(game.crew)) {
      if (!o?.shouted || !ids.includes(o.owner)) continue;
      const busy = !!game.crew[o.owner]?.leak, human = !ids.includes(reader);
      if (human) soon(`reply${o.id}`, 0.4, () => say(no(o.owner), pick(busy ? BUSY : REPLY), 'reply'));
      soon(`do${o.id}`, between(1.2, 3) + (busy ? 3 : 0), () => { for (let i = 0; i < (o.kind === 'pump' ? 12 : 1); i++) local.act(o.owner, 'SET', { id: o.control, value: o.to }); });
    }
  };
}
