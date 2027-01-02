/** 難しさの試算。担当に伝わって操作が済むまでの秒数がばらつく、と仮定した乗組員で何度も航海する。
 *  停電と名札の入れ替わりのあとは、伝わるのが少し遅れるとみなす。
 *  node onboro/tools/simulate.mjs */
import { LEVELS, handle, newRoom, step } from '../js/game.js';

const SLIP = 0.15;
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

function voyage(n, level, skill) {
  const room = newRoom(), ids = Array.from({ length: n }, (_, i) => `P-${i}`), at = new Map(), mixed = new Map(), seen = new Set(); // mixed: 名札が入れ替わった時刻
  const send = (id, type, data = {}) => handle(room, id, type, data, { host: false, here: ids });
  ids.forEach((id) => send(id, 'JOIN', { name: id }));
  room.level = level;
  send(ids[0], 'START');
  // 聞きまちがえて、たのまれていない装置を1つ動かす
  const slip = (id) => { const k = room.game.crew[id].controls.find((x) => !Object.values(room.game.crew).some((y) => y.order?.control === x.id)); if (k) send(id, 'SET', { id: k.id, value: k.kind === 'lever' ? k.value % 3 + 1 : 1 - k.value }); };
  const due = (key, wait) => { if (!at.has(key)) at.set(key, room.game.seconds + wait()); return room.game.seconds >= at.get(key); };
  while (room.phase !== 'RESULT') {
    step(room, 0.1, ids);
    if (room.phase !== 'PLAY') continue;
    const { game } = room;
    const swapped = game.events.findLast((e) => e.type === 'swap');
    if (swapped && !seen.has(swapped.seq)) { seen.add(swapped.seq); mixed.set(ids[swapped.no - 1], game.seconds); }
    for (const id of ids) {
      const c = game.crew[id], o = c.order;
      if (c.leak && due(`l${c.leak.id}`, () => skill.leak * (c.leak.big ? 2.5 : 1))) send(id, 'HOLD', { count: c.leak.holes.length });
      if (o && !game.wave && due(`o${o.id}`, () => Math.exp(Math.log(skill.order) + 0.45 * gauss()) + (game.crew[o.owner].leak ? 2 : 0) + (game.blackout > 0 ? 2 : 0) + (game.seconds - (mixed.get(o.owner) ?? -99) < 8 ? 1.5 : 0))) for (let i = 0; i < 12 && c.order === o; i++) { if (!i && Math.random() < SLIP) slip(o.owner); send(o.owner, 'SET', { id: o.control, value: o.to }); }
      if (game.wave && !game.wave.after && due(`w${game.next.wave}${game.zone}${id}`, () => 2)) send(id, 'TILT', { dir: at.get(`t${game.seq}${id}`) ?? (at.set(`t${game.seq}${id}`, Math.random() < skill.wave ? game.wave.dir : 0), at.get(`t${game.seq}${id}`)) });
    }
  }
  return room.game.result;
}

const CREWS = { 初めて: { order: 9, leak: 3.5, wave: 0.6 }, 慣れた: { order: 6.5, leak: 2, wave: 0.85 }, 達人: { order: 4.5, leak: 1.3, wave: 0.95 } };
for (const [name, skill] of Object.entries(CREWS)) for (const level of [0, 1, 2]) {
  const cells = [2, 4, 6, 8].map((n) => {
    const runs = Array.from({ length: 80 }, () => voyage(n, level, skill));
    return `${n}人 ${Math.round(runs.filter((r) => r.won).length / 0.8)}% ${Math.round(runs.reduce((s, r) => s + r.seconds, 0) / 80)}秒`;
  });
  console.log(`${name} / ${LEVELS[level]}: ${cells.join(' | ')}`);
}
