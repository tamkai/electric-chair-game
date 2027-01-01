/** 館、客、目撃した絵。手がかりに出していない特徴は、かならず何かで隠れるように描く（見えると、答えの計算とくいちがう）。 */
import { CAST, ROOMS, mirrored } from './world.js';

const INK = '#2a1420', LIGHT = '#ffe2a0', WALL = '#7b2f3b', BRICK = '#6c2733', WOOD = '#f3ead6', CLOTH = '#b8493f';
const skins = [
  { coat: '#274b5f', skin: '#f2c9a5', hair: '#e9e3d6' }, { coat: '#5b3f86', skin: '#e9b995', hair: '#1f1a24' }, { coat: '#5d7a33', skin: '#d99f73', hair: '#5b3a1e' },
  { coat: '#c2456b', skin: '#f5d3b8', hair: '#8c4a2a' }, { coat: '#e9e4d8', skin: '#c98e63', hair: '#3b2a22' }, { coat: '#d98324', skin: '#8d5a3b', hair: '#1f1a24' },
];

/** 人の形。100×200 の枠で、足もとが y=200。who があれば色と顔つき、なければ影絵。 */
function figure({ hat, hem, item }, who = null) {
  const c = who === null ? null : skins[who], f = (color) => `fill="${c ? color : INK}"`, coat = f(c?.coat);
  const body = hem === 'long' ? `<path ${coat} d="M34 78Q50 66 66 78L70 126 84 198H16L30 126Z"/>`
    : hem ? `<path ${f('#3a3440')} d="M33 128H67L66 190H76V199H53L51 142 48 199H24V190H35Z"/><path ${coat} d="M34 78Q50 66 66 78L69 140H31Z"/>` : `<path ${coat} d="M34 78Q50 66 66 78L69 140H31Z"/>`;
  const held = { stick: `<path d="M84 104L88 198" stroke="${c ? '#5b3a1e' : INK}" stroke-width="5" stroke-linecap="round"/>`,
    bag: `<path d="M76 122V113H92V122" fill="none" stroke="${c ? '#3b2415' : INK}" stroke-width="4"/><rect x="66" y="121" width="36" height="27" rx="3" ${f('#8a5a2b')}/>`,
    lamp: `<path d="M84 110V118" stroke="${INK}" stroke-width="4"/><circle cx="84" cy="131" r="13" fill="#fff8dd" stroke="${INK}" stroke-width="4"/>` }[item] ?? '';
  const arm = item ? `<path d="M60 84Q70 104 85 110" fill="none" stroke="${c ? c.coat : INK}" stroke-width="10" stroke-linecap="round"/><circle cx="85" cy="110" r="6" ${f(c?.skin)}/>` : '';
  const face = c ? `<path d="M36 52Q36 36 50 36 64 36 64 52 58 44 50 45 42 44 36 52Z" fill="${c.hair}"/><circle cx="45" cy="54" r="1.8" fill="${INK}"/><circle cx="55" cy="54" r="1.8" fill="${INK}"/>${[
    '<path d="M43 61Q50 56 57 61" stroke="#e9e3d6" stroke-width="4" fill="none" stroke-linecap="round"/>', '<path d="M46 60Q51 64 56 59" stroke="#2a1420" stroke-width="1.6" fill="none"/>',
    '<path d="M40 58Q50 74 60 58 50 64 40 58Z" fill="#5b3a1e"/>', '<path d="M47 61H53" stroke="#b4232d" stroke-width="3" stroke-linecap="round"/>',
    '<g fill="none" stroke="#2a1420" stroke-width="1.5"><circle cx="45" cy="54" r="4.5"/><circle cx="55" cy="54" r="4.5"/></g><path d="M47 62H53" stroke="#2a1420" stroke-width="1.5"/>', '<ellipse cx="50" cy="61" rx="3" ry="3.6" fill="#7a1f22"/>'][who]}` : '';
  const top = { tall: `<path ${f('#2b2733')} d="M37 4H63L61 38H39Z"/><path d="M39 32H61" stroke="${c ? '#c2456b' : INK}" stroke-width="5"/><ellipse cx="50" cy="39" rx="21" ry="4.5" ${f('#2b2733')}/>`,
    wide: `<path ${f('#c99a4b')} d="M37 38Q38 20 50 20 62 20 63 38Z"/><ellipse cx="50" cy="39" rx="35" ry="6" ${f('#c99a4b')}/>` }[hat] ?? '';
  return `${body}<path d="M45 60H55V76H45Z" ${f(c?.skin)}/><circle cx="50" cy="53" r="15" ${f(c?.skin)}/>${face}${top}${held}${arm}`;
}
export const portrait = (who) => `<svg class="person" viewBox="8 0 98 202" aria-hidden="true">${figure(CAST[who], who)}</svg>`;

const things = {
  clock: '<circle cx="0" cy="0" r="27"/><circle cx="0" cy="0" r="21" fill="#fff8dd"/><path d="M0 0V-16M0 0H-11" stroke="#2a1420" stroke-width="4" stroke-linecap="round"/><path d="M-11 24H11V74H-11Z"/><circle cx="0" cy="60" r="6" fill="#fff8dd"/>',
  shelf: '<path d="M-34 12H34V19H-34ZM-34 66H34V73H-34Z"/><path d="M-27 12Q-36-6-21-14V-22H-11V-14Q4-6-5 12ZM12 12Q4-2 15-6V-14H24V-6Q34-2 27 12ZM-4 66Q-16 48 0 40V32H10V40Q26 48 14 66Z"/>',
  plant: '<path d="M-17 44H17L12 74H-12Z"/><path d="M0 46Q-4 10-34 4-30 34 0 46ZM0 46Q4 6 32-6 32 30 0 46ZM0 46Q-18 0 0-28 18 0 0 46Z"/>',
};
const thing = (kind, x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${INK}">${things[kind]}</g>`;

/** 窓の形。中心が原点で、幅 w、高さ h。 */
const frame = (kind, w, h) => ({
  arch: `M${-w / 2} ${h / 2}V${-h / 2 + w / 2}A${w / 2} ${w / 2} 0 0 1 ${w / 2} ${-h / 2 + w / 2}V${h / 2}Z`,
  round: `M0 ${-h / 2}A${w / 2} ${h / 2} 0 0 1 0 ${h / 2}A${w / 2} ${h / 2} 0 0 1 0 ${-h / 2}Z`,
  square: `M${-w / 2} ${-h / 2}H${w / 2}V${h / 2}H${-w / 2}Z`,
})[kind];

let serial = 0;
/** 窓の中に、look の特徴だけが見える人。枠の中心が原点、人の大きさは s。ほかの部分は布で隠す。 */
function peek(look, w, h, s) {
  const [key] = Object.keys(look), top = { hat: -h * 0.3, hem: h * 0.46 - 200 * s, item: -148 * s }[key];
  const cloth = (x, y, cw, ch, down) => `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" fill="${CLOTH}"/>${Array.from({ length: Math.ceil(cw / (w / 9)) }, (_, i) => `<path d="M${x + (i + 0.5) * w / 9} ${y}V${y + ch}" stroke="#9c392f" stroke-width="${w / 50}"/>`).join('')}${down ? `<path d="M${x} ${down === 'top' ? y : y + ch}H${x + cw}" stroke="${WOOD}" stroke-width="${w / 40}"/>` : ''}`;
  if (key === 'hat') return `<g transform="translate(${-50 * s} ${top}) scale(${s})">${figure(look)}</g>${cloth(-w / 2, top + 74 * s, w, h, 'top')}`;
  if (key === 'hem') return `<g transform="translate(${-50 * s} ${top}) scale(${s})">${figure(look)}</g>${cloth(-w / 2, -h / 2, w, top + 146 * s + h / 2, 'bottom')}`;
  return `<g transform="translate(${-84 * s} ${top}) scale(${s})">${figure(look)}</g>${cloth(-w / 2, -h / 2, w / 2 - 12 * s, h)}`;
}

/** 明かりのついた窓。 */
function lit(kind, w, h, inside, extra = '') {
  const id = `w${++serial}`, d = frame(kind, w, h);
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><path d="${d}" fill="${LIGHT}"/><g clip-path="url(#${id})">${inside}</g><path d="${d}" fill="none" stroke="${WOOD}" stroke-width="${w / 18}"/>${extra}`;
}

const bricks = (w, h) => Array.from({ length: Math.ceil(h / 46) }, (_, i) => `<path d="M${(i * 83) % w} ${i * 46 + 20}h34M${(i * 191 + 60) % w} ${i * 46 + 38}h26" stroke="${BRICK}" stroke-width="6"/>`).join('');
const snow = (w, h, n) => Array.from({ length: n }, (_, i) => `<circle cx="${(i * 137) % w}" cy="${(i * 89 + 23) % h}" r="${1.5 + (i % 3)}" fill="#fff" opacity=".8"/>`).join('');
const svg = (w, h, inside, label) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${inside}</svg>`;

/** 正面の館の窓の中心。 */
export const SPOTS = [[190, 200], [450, 200], [710, 200], [190, 420], [450, 420], [710, 420]];
/** 館の外壁と屋根。塔は正面から見て左、えんとつは右。 */
const shell = (front) => `<path d="M700 30H752V110H700Z" fill="#54202b"/><path d="M694 24H758V38H694Z" fill="#f6f4ef"/>
  <path d="M40 120L150 66H770L862 120Z" fill="#31424d"/><path d="M150 66H770L786 76H134Z" fill="#f6f4ef"/>
  <path d="M60 118H840V560H60Z" fill="${WALL}"/>${bricks(700, 420).replace(/^/, '<g transform="translate(70 124)">')}</g>
  <path d="M60 306H840V318H60Z" fill="#4f1d28"/>
  <path d="M74 128L112 2 150 128Z" fill="#31424d"/><path d="M112 2L124 44 112 38 99 46Z" fill="#f6f4ef"/>
  ${front ? `<path d="M292 560V428Q320 394 348 428V560Z" fill="#31424d" stroke="${WOOD}" stroke-width="7"/><circle cx="338" cy="496" r="5" fill="${LIGHT}"/>` : `<path d="M548 560V470H594V560Z" fill="#8a5a2b"/><path d="M546 492H596M546 536H596" stroke="#31424d" stroke-width="6"/>`}`;
const dark = (kind, w, h) => `<path d="${frame(kind, w, h)}" fill="#2b2a3a" stroke="${WOOD}" stroke-width="8"/><path d="M0 ${-h / 2 + 5}V${h / 2 - 5}M${-w / 2 + 5} 0H${w / 2 - 5}" stroke="#4a4456" stroke-width="5"/>`;

/** 親機の館。窓の中は、部屋の物だけ。人は HTML のコマを上に重ねる。 */
export const mansion = () => svg(900, 580, `<path d="M0 548Q220 530 450 548T900 544V580H0Z" fill="#dfe9e7"/>${shell(true)}${SPOTS.map(([x, y], i) => `<g transform="translate(${x} ${y})">${lit(ROOMS[i].frame, 176, 172, thing(ROOMS[i].thing, i % 3 === 2 ? 48 : -48, 8, 0.8))}</g>`).join('')}<path d="M0 560Q220 546 450 560T900 556V580H0Z" fill="#f6f4ef"/>`, '正面から見た館');

/** 館ぜんたいの目撃。見た目の位置 seen の窓だけに、明かりと人。 */
function whole(seen, kinds, look) {
  return SPOTS.map(([x, y], i) => `<g transform="translate(${x} ${y})">${i === seen ? lit(kinds[i], 176, 172, peek(look, 176, 172, key(look) === 'hat' ? 1.05 : 0.95)) : dark(kinds[i], 176, 172)}</g>`).join('');
}
const key = (look) => Object.keys(look)[0];

const draw = {
  glimpse({ look, where }) {
    const kind = where.frame, s = { hat: 1.75, hem: 1.7, item: 1.75 }[key(look)];
    if (kind) return svg(360, 400, `<rect width="360" height="400" fill="${WALL}"/>${bricks(360, 400)}<g transform="translate(180 200)">${lit(kind, 290, kind === 'round' ? 290 : 330, peek(look, 290, kind === 'round' ? 290 : 330, s))}</g>${snow(360, 400, 26)}`, '窓の中の人影');
    // 窓の形がわからないように、窓わくは画面の外
    const side = key(look) === 'item' ? 92 : key(look) === 'hem' ? -112 : 112, low = key(look) === 'hat' ? -95 : key(look) === 'hem' ? 108 : 78;
    return svg(360, 400, `<rect width="360" height="400" fill="${LIGHT}"/><g transform="translate(180 200)">${peek(look, 360, 400, s)}${thing(where.thing, side, low, 1)}</g><path d="M0 0H24Q8 200 30 400H0ZM360 0H338Q352 200 332 400H360Z" fill="#3d1820"/>${snow(360, 400, 26)}`, '部屋の中の人影');
  },
  pond({ pos, look }) {
    const ripple = Array.from({ length: 13 }, (_, i) => `<path d="M${-60 + (i * 97) % 200} ${30 + i * 48}q60 -12 120 0t120 0 120 0 120 0 120 0 120 0" fill="none" stroke="#bfe0dd" stroke-width="5" opacity=".5"/>`).join('');
    return svg(900, 640, `<rect width="900" height="640" fill="#1d4c53"/><g transform="translate(0 600) scale(1 -1)" opacity=".86">${shell(true)}${whole(pos, ROOMS.map((r) => r.frame), look)}</g>${ripple}<path d="M0 0H900V34Q700 58 450 40T0 52Z" fill="#f6f4ef"/><ellipse cx="840" cy="560" rx="38" ry="12" fill="#4d8a5b"/><ellipse cx="60" cy="590" rx="46" ry="14" fill="#4d8a5b"/>`, 'ゆらゆらした館');
  },
  back({ pos, look }) {
    const kinds = []; ROOMS.forEach((r, i) => { kinds[mirrored(i)] = r.frame; });
    const flip = shell(false);
    return svg(900, 640, `<rect width="900" height="640" fill="#12383f"/><g transform="translate(0 40)"><g transform="translate(900 0) scale(-1 1)">${flip}</g>${whole(mirrored(pos), kinds, look)}</g><path d="M0 596Q220 580 450 596T900 590V640H0Z" fill="#f6f4ef"/>${snow(900, 600, 50)}`, '夜の館');
  },
  pair({ look, right }) {
    const one = (l, x) => `<g transform="translate(${x} 200)">${lit('square', 168, 250, peek(l, 168, 250, { hat: 1.35, hem: 1.25, item: 1.3 }[key(l)]))}<path d="M-118 -136H-62V136H-118ZM62 -136H118V136H62Z" fill="#31424d"/>${[-90, 90].map((c) => Array.from({ length: 11 }, (_, i) => `<path d="M${c - 20} ${-118 + i * 23}h40" stroke="#4d6370" stroke-width="5"/>`).join('')).join('')}</g>`;
    return svg(540, 400, `<rect width="540" height="400" fill="${WALL}"/>${bricks(540, 400)}${one(look, 140)}${one(right, 400)}${snow(540, 400, 36)}`, 'となり合う2つの窓');
  },
  mark({ item }) {
    const print = { stick: [[90, 300], [140, 240], [196, 196], [250, 138], [300, 96]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="7"/>`).join(''), bag: '<path d="M100 130L250 112 264 226 112 246Z"/>', lamp: '<path fill-rule="evenodd" d="M180 110a76 62 0 1 0 1 0ZM180 124a62 49 0 1 1-1 0Z"/>' }[item];
    return svg(360, 360, `<rect width="360" height="360" fill="#b98556"/>${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M0 ${i * 60}H360M${(i * 130) % 360} ${i * 60}v60" stroke="#8f6139" stroke-width="4"/>`).join('')}<path d="M0 0H360V360H0Z" fill="#efe4cf" opacity=".55"/><g fill="#6d4526">${print}</g>`, '床に残った跡');
  },
};

export const LETTER = {
  beside: (o) => `9時、すぐとなりの部屋から、<br>${o}の声が聞こえました。`,
  above: (o) => `9時、ま上の部屋から、<br>${o}の足音が聞こえました。`,
  floor: (o) => `9時、${o}は、<br>わたしとは別の階にいました。`,
};
export const picture = (clue) => (clue.type === 'letter' ? `<div class="letter"><p>${LETTER[clue.kind](CAST[clue.other].name)}</p><b>${CAST[clue.who].name}より</b></div>` : draw[clue.type](clue));
