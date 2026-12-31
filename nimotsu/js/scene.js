/**
 * 配送所の絵と、昼と夜の切り替え。絵は1枚で、色と灯りは CSS の data-mode（day / night）で替える。
 * 昼は仲間の伝票が見える配達、夜は停電して声だけの配達。
 */
const range = (n) => Array.from({ length: n }, (_, i) => i);
const STARS = [[128, 214], [196, 262], [268, 206], [306, 300], [908, 232], [964, 310], [1068, 214], [1010, 262], [150, 330]];
const BOXES = [[40, 92, 74], [150, 120, 96], [286, 78, 62], [380, 104, 84], [500, 86, 70], [604, 126, 92], [748, 90, 78], [856, 112, 66], [984, 84, 90], [1084, 98, 72]];

const pane = (x) => `<rect class="frame" x="${x - 12}" y="168" width="264" height="264" rx="8"/><rect class="sky" x="${x}" y="180" width="240" height="240"/>`;
const bars = (x) => `<path class="cross" d="M${x + 120} 180V420M${x} 300H${x + 240}"/>`;
const lamp = (x) => `<path class="cord" d="M${x} 0V74"/><path class="glow" d="M${x - 46} 116L${x - 220} 740H${x + 220}L${x + 46} 116Z"/><path class="shade" d="M${x - 20} 74H${x + 20}L${x + 56} 116H${x - 56}Z"/><ellipse class="bulb" cx="${x}" cy="118" rx="26" ry="9"/>`;
const box = ([x, w, h], base) => `<rect class="box" x="${x}" y="${base - h}" width="${w}" height="${h}"/><rect class="tape" x="${x + w / 2 - 8}" y="${base - h}" width="16" height="${h}"/>`;
const shelf = (y, k) => `${BOXES.filter((_, i) => i % 5 !== k).map((b) => box(b, y)).join('')}<rect class="plank" x="0" y="${y}" width="1200" height="18"/>`;

/** view は、絵のどこを見せるか。 */
export const scene = (view = '0 0 1200 900') => `<svg class="scene" viewBox="${view}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect class="wall" x="-1200" width="3600" height="900"/>${pane(90)}${pane(870)}
  <g class="sunny"><circle class="sun" cx="262" cy="236" r="34"/><path class="cloud" d="M112 372a26 26 0 0 1 34-24a36 36 0 0 1 66 6a22 22 0 0 1 8 42H124a20 20 0 0 1-12-24ZM930 290a22 22 0 0 1 28-20a30 30 0 0 1 56 6a18 18 0 0 1 6 34H942a16 16 0 0 1-12-20Z"/></g>
  <g class="starry"><circle class="moon" cx="1040" cy="246" r="32"/><circle class="sky" cx="1054" cy="236" r="28"/>${STARS.map(([x, y], i) => `<circle class="star" cx="${x}" cy="${y}" r="${3 + (i % 3)}"/>`).join('')}</g>
  ${bars(90)}${bars(870)}${lamp(420)}${lamp(780)}
  <circle class="torch" cx="600" cy="370" r="390"/><circle class="torch" cx="600" cy="370" r="290"/>
  ${shelf(730, 2)}${shelf(872, 4)}${range(7).map((i) => `<rect class="post" x="${i * 200 - 8}" y="640" width="16" height="260"/>`).join('')}</svg>`;

/** 見出しに付ける、昼と夜の印。 */
export const mark = (night) => `<svg class="mark" viewBox="0 0 40 40" aria-hidden="true">${night ? '<path d="M27 4a16 16 0 1 0 9 22A14 14 0 0 1 27 4Z"/>'
  : `<circle cx="20" cy="20" r="8.5"/>${range(8).map((i) => `<rect x="18" y="1" width="4" height="7" rx="2" transform="rotate(${i * 45} 20 20)"/>`).join('')}`}</svg>`;

const isNight = ({ phase, course, open }) => (phase === 'LOBBY' ? course === 'blind' : !['REPORT', 'LOOK'].includes(phase) && !open); // 一覧を見ている間はまだ明るい。終わると明かりが戻る

/** 明かりが落ちるまで。[ミリ秒, 夜か]。まぶしくならないよう、点滅は2回だけ。 */
const FALL = [[1100, true], [1350, false], [1750, true], [2000, false], [2500, true]];

/** 画面の昼と夜。夜の配達に入るときは、明かりがまたたいて消える。 */
export class Mood {
  constructor(root, onChange, onDark = () => {}) { Object.assign(this, { root, onChange, onDark, night: null, falling: false, timers: [] }); }

  set(state) {
    const night = isNight(state);
    if (this.falling && night && state.phase === 'READY') return;
    this.timers.forEach(clearTimeout);
    this.falling = this.night === false && night && state.phase === 'READY';
    if (!this.falling) return this.light(night);
    const steps = matchMedia('(prefers-reduced-motion: reduce)').matches ? [[1100, true]] : FALL;
    this.timers = steps.map(([ms, off], i) => setTimeout(() => {
      this.light(off);
      if (i < steps.length - 1) return;
      this.falling = false;
      this.onDark();
      this.onChange();
    }, ms));
  }

  light(night) { this.night = night; this.root.dataset.mode = night ? 'night' : 'day'; }
}
