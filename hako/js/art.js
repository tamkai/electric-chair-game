/** 絵。すべて手描きのSVG。 */
import { arm, cat, myPaw } from './cats.js';

const wrap = (name, body) => `<svg class="ico ${name}" viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
const FISH = '<path d="M27 20 38 10q-2 10 0 20z" fill="#2f8fe0"/><path d="M2 20Q14 6 29 20 14 34 2 20z" fill="#5cc0ff"/><path d="M2 20q12 8 27 0-13 14-27 0z" fill="#c9efff"/><path d="M15 11q6-4 9 1l-2 3z" fill="#2f8fe0"/><circle cx="9.500" cy="18.500" r="2.200" fill="#1c1420"/><path d="M15 15q3 5 0 10" fill="none" stroke="#2f8fe0" stroke-width="1.800"/>';
const BOMB = '<path d="M26 11q3-8 9-5" fill="none" stroke="#f3dcae" stroke-width="2.600" stroke-linecap="round"/><path d="m35 1 1.500 3.500L40 5l-3 2.500 1 4-3.500-2-3 2.500.5-4-3-2 4-.5z" fill="#ffd84a"/><path d="m21 9 7 4-3 5-7-4z" fill="#6b5a7a"/><circle cx="17" cy="24" r="14" fill="#2a1f33"/><path d="M17 38a14 14 0 0 0 13-18A16 16 0 0 1 7 34a14 14 0 0 0 10 4z" fill="#150d1b"/><ellipse cx="11.500" cy="18" rx="4" ry="2.600" transform="rotate(-38 11.500 18)" fill="#a797b8"/>';
export const icon = {
  fish: wrap('fishy', FISH),
  bomb: wrap('bomby', `<circle cx="17" cy="24" r="15.500" fill="#ff6a55"/>${BOMB}`),
  heart: wrap('heart', '<path d="M20 36 5 20A9.500 9.500 0 0 1 20 9a9.500 9.500 0 0 1 15 11z" fill="#ff5a5f"/><path d="M9 17a5 5 0 0 1 5-5" fill="none" stroke="#ffc2c0" stroke-width="3" stroke-linecap="round"/>'),
  box: wrap('boxy', '<path d="M6 16h28v20H6z" fill="#dc9a52"/><path d="M20 16h14v20H20z" fill="#bd7a38"/><path d="M3 9h34v8H3z" fill="#f7e6c4"/><path d="m3 9 5.700 3L14.300 9v8l-5.600-0zM25.700 9l5.600 3L37 9v8H25.700zM14.300 13l5.700 3 5.700-3v4H14.300z" fill="#a5343a"/>'),
  paw: wrap('pawy', '<g fill="#ff9d3c"><ellipse cx="20" cy="27" rx="10" ry="8.500"/><circle cx="7.500" cy="19" r="4.500"/><circle cx="15" cy="11" r="4.800"/><circle cx="25" cy="11" r="4.800"/><circle cx="32.500" cy="19" r="4.500"/></g>'),
};
export const speaker = (off) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="#fff"/>${off ? '<path d="m17 9 5 6m0-6-5 6"/>' : '<path d="M17 9q2 3 0 6m3-9q4 6 0 12"/>'}</svg>`;

/* 大正の喫茶店ふうの色ガラスの窓。地の色（箱の危なさ）が透けるように、色は薄く重ねる */
const at = (r, a) => `${(195 + r * Math.cos(a)).toFixed(1)} ${(152 - r * Math.sin(a)).toFixed(1)}`;
const GLASS = ['#ffb84d', '#fff0c4', '#f0705c', '#fff0c4', '#ffb84d', '#fff0c4', '#f0705c', '#fff0c4', '#ffb84d'];
const pane = (color, i) => { const a = (i * Math.PI) / 9, b = a + Math.PI / 9; return `<path d="M${at(118, a)}L${at(158, a)}A158 158 0 0 0 ${at(158, b)}L${at(118, b)}A118 118 0 0 1 ${at(118, a)}z" fill="${color}"/>`; };
const side = (x) => `<path d="M${x} 152h40v36h-40z" fill="#fff0c4"/><path d="M${x} 188h40v38h-40z" fill="#f0705c"/><path d="M${x} 226h40v40h-40z" fill="#ffb84d"/>`;
const WINDOW = `<path d="M37 270V152a158 158 0 0 1 316 0v118z" fill="#fff" opacity=".1"/>
  <g opacity=".68">${GLASS.map(pane).join('')}${side(37)}${side(313)}</g>
  <g fill="none" stroke="#4a2420" stroke-width="2.500"><path d="M77 270V152a118 118 0 0 1 236 0v118M37 152h40m-40 36h40m-40 38h40m236-74h40m-40 36h40m-40 38h40"/>${GLASS.slice(1).map((_, i) => `<path d="M${at(118, ((i + 1) * Math.PI) / 9)}L${at(158, ((i + 1) * Math.PI) / 9)}"/>`).join('')}</g>
  <path d="M37 270V152a158 158 0 0 1 316 0v118" fill="none" stroke="#d9a441" stroke-width="6"/><path d="M77 270V152a118 118 0 0 1 236 0v118" fill="none" stroke="#d9a441" stroke-width="3.500"/>`;
/* 矢絣 */
const YAGASURI = [-69, -46, -23, 0, 23, 46].map((x, i) => { const y = i % 2 ? -94 : -82.5; return `<path d="M${x} ${y}l11.500 6 11.500-6v11.500l-11.500 6-11.500-6z" fill="#a5343a"/>`; }).join('');

/** foe=向かいのネコ、me=自分の前足の色 */
export const scene = (foe = 'kuro', me = 'chatora') => `<svg viewBox="0 0 390 400" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  ${WINDOW}
  <g id="cat" class="m-calm">${cat(foe)}</g>
  <path d="M-900 262h2190v3000H-900z" fill="#7b3b2a"/><path d="M-900 262h2190v11H-900z" fill="#a8583a"/><path d="M-900 273h2190v3H-900z" fill="#d9a441"/>
  <path d="M-900 318h2190M-900 372h2190" stroke="#64301f" stroke-width="3"/>
  <ellipse cx="195" cy="330" rx="180" ry="52" fill="#ffd9a0" opacity=".13"/>
  ${arm(foe)}
  <g id="box" style="transform:translate(-160px,330px)"><g id="jolt">
    <ellipse cx="4" cy="3" rx="76" ry="13" fill="#2d120b" opacity=".5"/>
    <path d="M-62-84H62v24H-62z" fill="#5a3214"/><path id="glow" d="M-62-88H62l40-120h-204z" fill="#fff3b8" opacity="0"/>
    <g id="content"></g>
    <path d="M-62-74H62V0H-62z" fill="#e2a45c"/><path d="M26-74h36V0H26z" fill="#c2803e"/><path d="M-62-74H62v9H-62z" fill="#a4662c" opacity=".6"/>
    <path d="M-14-48a14 13 0 1 1 19 12q-5 3-5 9" fill="none" stroke="#7a4216" stroke-width="7" stroke-linecap="round"/><circle cx="0" cy="-13" r="4.500" fill="#7a4216"/>
    <g id="lid"><clipPath id="lidEdge"><path d="M-69-94H69v23H-69z"/></clipPath><path d="M-69-94H69v23H-69z" fill="#f7e6c4"/><g clip-path="url(#lidEdge)">${YAGASURI}</g><path d="M30-94h39v23H30z" fill="#3a1414" opacity=".22"/></g>
  </g></g>
  <g id="myPaw" class="paw" style="transform:translate(195px,900px)">${myPaw(me)}</g>
  <g id="fx"></g></svg>`;

export const content = (c) => (c === 'fish' ? `<g transform="translate(-44 -62) scale(2.200)">${FISH}</g>` : `<g transform="translate(-38 -62) scale(2)"><circle cx="17" cy="24" r="15.200" fill="#ff6a55"/>${BOMB}</g>`);

/** 表情ボタンの小さな顔 */
export const face = (name) => {
  const eye = { shock: 3, smile: 0 }[name] ?? 4, dx = name === 'away' ? 3 : 0, dy = name === 'away' ? -2 : name === 'ears' ? 2 : 0;
  const ears = name === 'ears' ? '<path d="M9 17 1 14l5 12zM31 17l8-3-5 12z" fill="#1c1420"/>' : '<path d="M7 18V4l11 7zM33 18V4l-11 7z" fill="#1c1420"/>';
  const eyes = name === 'smile' ? '<path d="M9 21h9M22 21h9" stroke="#ffe14d" stroke-width="4"/>' : `<circle cx="13.500" cy="21" r="5.500" fill="#ffe14d"/><circle cx="26.500" cy="21" r="5.500" fill="#ffe14d"/><circle cx="${13.5 + dx}" cy="${21 + dy}" r="${eye - 1.4}" fill="#1c1420"/><circle cx="${26.5 + dx}" cy="${21 + dy}" r="${eye - 1.4}" fill="#1c1420"/>`;
  const mouth = { smile: '<path d="M14 28q6 7 12 0z" fill="#ff6a7f"/>', shock: '<circle cx="20" cy="31" r="3" fill="#ff6a7f"/>', ears: '<path d="M15 32q5-5 10 0" fill="none" stroke="#fff" stroke-width="2"/>' }[name] ?? '<path d="M15 29q2.500 3 5 0 2.500 3 5 0" fill="none" stroke="#fff" stroke-width="2"/>';
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${ears}<circle cx="20" cy="23" r="15" fill="#1c1420"/>${eyes}${mouth}</svg>`;
};
