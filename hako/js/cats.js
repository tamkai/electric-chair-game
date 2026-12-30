/**
 * ネコの絵。輪郭は全種類で共通にし、模様・影・まぶたは必ず輪郭で切り抜く。
 * だから、顔や耳がどう動いても、毛の色がはみ出したりズレたりしない。
 */
const HEAD = 'M195 65C252 65 290 99 290 145C290 189 249 210 195 210C141 210 100 189 100 145C100 99 138 65 195 65Z';
const BODY = 'M98 348C90 250 120 196 160 180H230C270 196 300 250 292 348Z';
const EAR = 'M108 134C99 100 101 62 109 42C112 35 118 34 124 38C148 53 168 70 184 92Z';
const EAR_IN = 'M121 108C115 88 116 70 120 57C136 67 148 78 158 92Z';
const TAIL = 'M250 326C318 330 350 290 333 240C328 224 314 214 302 219';
const EYE = { L: [156, 138], R: [234, 138] };
const flip = 'translate(390 0) scale(-1 1)';
const both = (d, rest) => `<path d="${d}" ${rest}/><path d="${d}" transform="${flip}" ${rest}/>`;

/* 毛並みの色。lid は目の上の毛の色、ink は口と線、sock は前足の先 */
// 猫以外を足すときは、cat() と arm() と myPaw() が同じ id（head, earL, catArm など）の絵を返せば、しぐさはそのまま動く
export const CATS = {
  kuro: { name: 'クロ', breed: '黒猫', fur: '#241a30', shade: '#0b0612', dim: .55, glow: .13, edge: '#3f3352', ink: '#e9ddf4', iris: ['#fff07a', '#ffc21f'], ear: '#b9566f' },
  chatora: { name: 'トラ', breed: '茶トラ', fur: '#ffa445', shade: '#a33e00', dim: .3, glow: .3, ink: '#7a3205', iris: ['#e6f58a', '#8fc43c'], ear: '#ffb7a0', sock: '#fff1dc',
    tail: '<path d="@" class="t" stroke="#dd6d12" stroke-dasharray="11 15"/>',
    head: `<g fill="none" stroke="#dd6d12" stroke-width="9" stroke-linecap="round"><path d="M195 60V96"/>${both('M171 62Q172 80 179 92', '')}${both('M98 140Q114 140 126 147', '')}${both('M102 164Q116 160 127 164', '')}</g><path d="M195 146C184 158 146 160 146 184C146 204 172 214 195 214C218 214 244 204 244 184C244 160 206 158 195 146Z" fill="#fff1dc"/>`,
    body: `<ellipse cx="195" cy="262" rx="40" ry="62" fill="#fff1dc"/><g fill="none" stroke="#dd6d12" stroke-width="11" stroke-linecap="round">${both('M96 262Q122 258 134 270', '')}${both('M94 294Q120 288 136 300', '')}${both('M112 232Q130 232 140 242', '')}</g>` },
  mike: { name: 'ミケ', breed: '三毛', fur: '#fffaf1', shade: '#7d5a63', dim: .24, glow: 0, ink: '#6a4338', iris: ['#ffe98a', '#e9a52a'], ear: '#ffb3b3', lid: ['#f29a3d', '#3b2c33'], earFur: ['#f29a3d', '#3b2c33'],
    tail: '<path d="@" class="t" stroke="#3b2c33" stroke-dasharray="46 300" stroke-dashoffset="-34"/><path d="@" class="t" stroke="#f29a3d" stroke-dasharray="60 300" stroke-dashoffset="-104"/>',
    head: '<path d="M90 60H186C190 92 186 112 176 132C168 156 146 168 124 164C108 162 98 152 92 142Z" fill="#f29a3d"/><path d="M302 60H214C210 88 210 108 216 126C224 152 246 164 270 158C286 154 296 142 302 130Z" fill="#3b2c33"/>',
    body: '<path d="M84 230C122 220 146 250 134 286C126 312 98 312 80 304Z" fill="#3b2c33"/><path d="M308 214C262 214 248 246 262 276C274 300 300 300 312 290Z" fill="#f29a3d"/>' },
  siamese: { name: 'シャム', breed: 'シャム', fur: '#f7e8d2', shade: '#74503f', dim: .25, glow: 0, ink: '#f2ddc8', iris: ['#b9ecff', '#3f9fe8'], ear: '#8d5f56', earFur: ['#4b332f', '#4b332f'], lid: ['#553d37', '#553d37'], sock: '#4b332f', tailFur: '#4b332f',
    defs: (u) => `<radialGradient id="${u}m" cx="195" cy="160" r="84" gradientUnits="userSpaceOnUse"><stop offset=".3" stop-color="#4b332f"/><stop offset=".62" stop-color="#5d413a" stop-opacity=".9"/><stop offset="1" stop-color="#8a6455" stop-opacity="0"/></radialGradient>`,
    head: (u) => `<path d="${HEAD}" fill="url(#${u}m)"/>`, body: '<ellipse cx="195" cy="214" rx="74" ry="34" fill="#c49c7c" opacity=".5"/>' },
  hachi: { name: 'ハチ', breed: 'ハチワレ', fur: '#2b2a3a', shade: '#0b0915', dim: .5, glow: .14, edge: '#46445c', ink: '#54404a', iris: ['#d8ffb0', '#5fc46a'], ear: '#c8707f', sock: '#fffaf1',
    head: '<path d="M195 84C189 118 176 146 146 162C128 174 130 214 195 216C260 214 262 174 244 162C214 146 201 118 195 84Z" fill="#fffaf1"/>',
    body: '<path d="M158 176H232C250 230 236 300 195 312C154 300 140 230 158 176Z" fill="#fffaf1"/>' },
  fold: { name: 'グレ', breed: 'スコティッシュ', fur: '#93a1b8', shade: '#2d3a5e', dim: .34, glow: .24, ink: '#33405e', iris: ['#ffd28a', '#f08a24'], ear: '#73809a', folded: true,
    tail: '<path d="@" class="t" stroke="#74829c" stroke-dasharray="11 15"/>',
    head: `<g fill="none" stroke="#74829c" stroke-width="8" stroke-linecap="round"><path d="M195 62V88"/>${both('M175 64Q176 78 181 88', '')}</g>`, body: '' },
};

let n = 0;
const use = (v, u) => (typeof v === 'function' ? v(u) : v ?? '');

/** 向かいに座るネコ。前足は arm() で別に描く（テーブルの手前に来るため） */
export function cat(kind) {
  const c = CATS[kind], u = `c${n++}`, lid = c.lid ?? [c.fur, c.fur], ears = c.earFur ?? [c.fur, c.fur];
  const shadeOf = (clip, d) => `<g clip-path="url(#${u}${clip})">${d}</g>`;
  const ear = (side) => { // 左向きに描いて、右は裏返す
    const i = +(side === 'R');
    const art = c.folded
      ? `<path d="M112 128C102 100 112 74 138 72C158 72 172 82 182 96Z" fill="${ears[i]}"/>`
      : `<path d="${EAR}" fill="${ears[i]}"/><path d="${EAR_IN}" fill="${c.ear}"/>`;
    return `<g id="ear${side}"><g ${i ? `transform="${flip}"` : ''}>${art}${i ? `<g clip-path="url(#${u}e)"><path d="M90 20H200V140H90Z" fill="${c.shade}" opacity="${c.dim * .6}"/></g>` : ''}</g></g>`;
  };
  // 折れ耳は、顔の手前にかぶさる
  const flap = c.folded ? ['L', 'R'].map((s, i) => `<g id="flap${s}"><g ${i ? `transform="${flip}"` : ''}><path d="M113 100C108 84 122 70 142 71C162 72 176 82 184 94C166 92 152 98 143 112C138 120 128 120 122 114Z" fill="${c.ear}"/><path d="M113 100C108 84 122 70 142 71C162 72 176 82 184 94C166 84 134 78 113 100Z" fill="${c.fur}"/></g></g>`).join('') : '';
  const eye = (side) => {
    const [x, y] = EYE[side], i = +(side === 'R');
    return `<ellipse cx="${x}" cy="${y}" rx="26" ry="23.500" fill="${c.shade}" opacity=".9"/><g clip-path="url(#${u}y${side})">
      <ellipse cx="${x}" cy="${y}" rx="24" ry="21.500" fill="url(#${u}i)"/><path d="M${x - 26} ${y - 24}h52v15q-26-10-52 0z" fill="#3a2400" opacity=".22"/>
      <g class="gaze"><g class="pupil" style="transform-origin:${x}px ${y}px"><ellipse cx="${x}" cy="${y}" rx="11.500" ry="12.500" fill="#140c1b"/><circle cx="${x - 4.5}" cy="${y - 5.5}" r="4" fill="#fff"/><circle cx="${x + 4.5}" cy="${y + 5}" r="1.800" fill="#fff" opacity=".8"/></g></g>
      <g class="lid" style="transform-origin:${x}px ${y - 24}px"><path d="M${x - 28} ${y - 24}h56v47q-28 7-56 0z" fill="${lid[i]}"/><path d="M${x - 28} ${y - 24}h56v47q-28 7-56 0z" fill="${c.shade}" opacity="${c.dim * (i ? .6 : .08)}"/><path d="M${x - 28} ${y + 22}q28 7 56 0" fill="none" stroke="${c.shade}" stroke-width="4"/></g></g>`;
  };
  return `<defs><clipPath id="${u}h"><path d="${HEAD}"/></clipPath><clipPath id="${u}b"><path d="${BODY}"/></clipPath><clipPath id="${u}e"><path d="${c.folded ? 'M112 128C102 100 112 74 138 72C158 72 172 82 182 96Z' : EAR}"/></clipPath>
      ${['L', 'R'].map((s) => `<clipPath id="${u}y${s}"><ellipse cx="${EYE[s][0]}" cy="${EYE[s][1]}" rx="24" ry="21.500"/></clipPath>`).join('')}
      <radialGradient id="${u}i" cx=".5" cy=".65" r=".6"><stop stop-color="${c.iris[0]}"/><stop offset="1" stop-color="${c.iris[1]}"/></radialGradient>${use(c.defs, u)}</defs>
    <g id="tail" fill="none" stroke-width="29"><path d="${TAIL}" stroke="${c.tailFur ?? c.fur}" stroke-linecap="round"/>${use(c.tail, u).replaceAll('@', TAIL)}<path d="${TAIL}" stroke="${c.shade}" stroke-linecap="round" opacity="${c.dim * .5}"/></g>
    <path d="${BODY}" fill="${c.fur}"/>${shadeOf('b', `${use(c.body, u)}<path d="M244 170C292 210 296 290 268 350H320V170Z" fill="${c.shade}" opacity="${c.dim}"/><ellipse cx="200" cy="196" rx="84" ry="36" fill="${c.shade}" opacity="${c.dim * .8}"/>`)}
    <g id="head">${ear('L')}${ear('R')}
      <path d="${HEAD}" fill="${c.fur}"/>${shadeOf('h', `${use(c.head, u)}<path d="M262 60C292 120 268 192 150 204V216H300V60Z" fill="${c.shade}" opacity="${c.dim * .75}"/><path d="M104 132C108 98 142 74 190 72C150 82 122 100 112 136Z" fill="#fff" opacity="${c.glow}"/>`)}${flap}
      ${eye('L')}${eye('R')}
      <path d="M185 164Q195 159 205 164Q203 172 195 175Q187 172 185 164Z" fill="#ee8fa2"/>
      <g fill="none" stroke="${c.ink}" stroke-width="3.200" stroke-linecap="round" stroke-linejoin="round">
        <path class="face calm" d="M195 176Q187 189 175 183M195 176Q203 189 215 183"/>
        <path class="face happy" d="M170 179Q195 206 220 179Q207 183 195 177Q183 183 170 179Z" fill="#c9455f"/>
        <g class="face shock"><ellipse cx="195" cy="189" rx="9.500" ry="11.500" fill="#7a2236"/></g></g>
      <g fill="none" stroke="${c.whisker ?? (['mike', 'chatora', 'siamese'].includes(kind) ? '#8a6a5c' : '#e9ddf4')}" stroke-width="2" stroke-linecap="round" opacity=".85">${both('M124 170Q100 162 80 163M124 178Q100 177 80 184', '')}</g>
      <g id="soot"><path d="M144 84Q138 60 150 44Q156 58 164 66Q166 44 182 30Q184 50 194 60Q202 40 218 34Q214 54 222 66Q234 52 248 50Q238 66 246 86Q195 58 144 84Z" fill="#3a3142"/><g clip-path="url(#${u}h)" fill="#6f6678" opacity=".7"><circle cx="122" cy="178" r="13"/><circle cx="268" cy="104" r="14"/><circle cx="226" cy="200" r="9"/><circle cx="163" cy="98" r="8"/></g></g>
    </g>`;
}

/* --- 前足。肩から足先まで1本の線なので、どこへ伸ばしても体から離れない --- */

export const LID = 238; // ふたに手を置く高さ
const REST = [262, 286];
const reach = (x, y) => `M254 226C${254 + (x > 240 ? 12 : 0)} ${226 + Math.max(16, (y - 226) * .5)} ${x + (x > 240 ? 4 : 26)} ${y - 6} ${x} ${y}`;
export const arm = (kind) => {
  const c = CATS[kind], [x, y] = REST;
  return `<g id="catArm" data-x="${x}" data-y="${y}" fill="none"><clipPath id="armOn"><path d="M40 180H340V262H40Z"/></clipPath><g clip-path="url(#armOn)"><path class="reach" d="${reach(x, y)}" stroke="${c.edge ?? c.shade}" stroke-width="48" opacity="${c.edge ? 1 : c.dim}" pathLength="100" stroke-dasharray="0 8 92"/></g><path class="reach" d="${reach(x, y)}" stroke="${c.fur}" stroke-width="44" stroke-linecap="round"/><path class="reach" d="${reach(x, y)}" stroke="${c.shade}" stroke-width="44" stroke-linecap="round" opacity="${c.dim * .35}"/>
    <g id="catFoot" transform="translate(${x} ${y})"><path d="M-26 2C-26-16-14-22 0-22S26-16 26 2C26 16 14 22 0 22S-26 16-26 2Z" fill="${c.sock ?? c.fur}"/><path d="M8-22C20-20 26-12 26 2C26 16 14 22 2 22C16 14 18-6 8-22Z" fill="${c.shade}" opacity="${c.dim * .6}"/><path d="M-9 8V19M9 8V19" stroke="${c.sock === '#4b332f' || !c.sock && c.dim > .4 ? '#8d7f9c' : c.shade}" stroke-width="3" stroke-linecap="round" opacity=".7"/></g></g>`;
};
let run = 0;
/** 前足を動かす。x, y を省くと、もとの場所へ戻す */
export function moveArm(x = REST[0], y = REST[1], ms = 300) {
  const el = document.getElementById('catArm'), foot = document.getElementById('catFoot');
  if (!el) return;
  // ふたに手を置くときだけ箱の手前、ほかは箱の奥
  document.getElementById('box')[y === LID ? 'after' : 'before'](el);
  const id = ++run, x0 = +el.dataset.x, y0 = +el.dataset.y, t0 = performance.now();
  const put = (a, b) => { el.dataset.x = a; el.dataset.y = b; for (const p of el.querySelectorAll('.reach')) p.setAttribute('d', reach(a, b)); foot.setAttribute('transform', `translate(${a} ${b})`); };
  const tick = (now) => {
    if (id !== run || !el.isConnected) return;
    const k = ms ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1, e = 1 - (1 - k) ** 3;
    put(x0 + (x - x0) * e, y0 + (y - y0) * e);
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** 手前から伸びる、自分の前足 */
export const myPaw = (kind) => {
  const c = CATS[kind];
  return `<path d="M-32 700V0Q-32-30 0-30T32 0V700Z" fill="${c.fur}"/>${c.sock ? `<path d="M-32 36V0Q-32-30 0-30T32 0V36Q0 48-32 36Z" fill="${c.sock}"/>` : ''}<path d="M12 700V-28Q32-22 32 0V700Z" fill="${c.shade}" opacity="${c.dim * .7}"/><path d="M-10-26V-12M10-26V-12" stroke="${c.ink}" stroke-width="3.500" stroke-linecap="round" opacity=".7"/>`;
};
