/** 絵。すべて手描きのSVG。 */
const wrap = (name, body) => `<svg class="ico ${name}" viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
const FISH = '<path d="M27 20 38 10q-2 10 0 20z" fill="#2f8fe0"/><path d="M2 20Q14 6 29 20 14 34 2 20z" fill="#5cc0ff"/><path d="M2 20q12 8 27 0-13 14-27 0z" fill="#c9efff"/><path d="M15 11q6-4 9 1l-2 3z" fill="#2f8fe0"/><circle cx="9.500" cy="18.500" r="2.200" fill="#1c1420"/><path d="M15 15q3 5 0 10" fill="none" stroke="#2f8fe0" stroke-width="1.800"/>';
const BOMB = '<path d="M26 11q3-8 9-5" fill="none" stroke="#f3dcae" stroke-width="2.600" stroke-linecap="round"/><path d="m35 1 1.500 3.500L40 5l-3 2.500 1 4-3.500-2-3 2.500.5-4-3-2 4-.5z" fill="#ffd84a"/><path d="m21 9 7 4-3 5-7-4z" fill="#6b5a7a"/><circle cx="17" cy="24" r="14" fill="#2a1f33"/><path d="M17 38a14 14 0 0 0 13-18A16 16 0 0 1 7 34a14 14 0 0 0 10 4z" fill="#150d1b"/><ellipse cx="11.500" cy="18" rx="4" ry="2.600" transform="rotate(-38 11.500 18)" fill="#a797b8"/>';
export const icon = {
  fish: wrap('fishy', FISH),
  bomb: wrap('bomby', `<circle cx="17" cy="24" r="15.500" fill="#ff6a55"/>${BOMB}`),
  heart: wrap('heart', '<path d="M20 36 5 20A9.500 9.500 0 0 1 20 9a9.500 9.500 0 0 1 15 11z" fill="#ff5a5f"/><path d="M9 17a5 5 0 0 1 5-5" fill="none" stroke="#ffc2c0" stroke-width="3" stroke-linecap="round"/>'),
  box: wrap('boxy', '<path d="M6 16h28v20H6z" fill="#dc9a52"/><path d="M20 16h14v20H20z" fill="#bd7a38"/><path d="M3 9h34v8H3z" fill="#f2bc7c"/>'),
  paw: wrap('pawy', '<g fill="#ff9d3c"><ellipse cx="20" cy="27" rx="10" ry="8.500"/><circle cx="7.500" cy="19" r="4.500"/><circle cx="15" cy="11" r="4.800"/><circle cx="25" cy="11" r="4.800"/><circle cx="32.500" cy="19" r="4.500"/></g>'),
};
export const speaker = (off) => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="#fff"/>${off ? '<path d="m17 9 5 6m0-6-5 6"/>' : '<path d="M17 9q2 3 0 6m3-9q4 6 0 12"/>'}</svg>`;

const CAT = `
  <g id="tail"><path d="M262 300q92-14 78-92-7-34-32-22 14 6 10 28-8 40-66 44z" fill="#100b16"/></g>
  <path d="M96 340q-6-120 52-150h94q58 30 52 150z" fill="#17101f"/>
  <path d="M242 190q58 30 52 150h-44q14-90-8-150z" fill="#0e0914"/>
  <g id="head">
    <g id="earL"><path d="M118 118 112 34q32 10 60 44z" fill="#17101f"/><path d="m127 92-4-38q17 8 30 26z" fill="#c9617c"/></g>
    <g id="earR"><path d="M272 118 278 34q-32 10-60 44z" fill="#0e0914"/><path d="m263 92 4-38q-17 8-30 26z" fill="#a94a66"/></g>
    <path d="M195 66c58 0 92 34 92 76s-38 66-92 66-92-24-92-66 34-76 92-76z" fill="#1d1527"/>
    <path d="M287 142c0 42-38 66-92 66-30 0-55-7-71-20 70 14 128-14 138-92 16 12 25 28 25 46z" fill="#120c19"/>
    <path d="M122 104q24-28 62-30" fill="none" stroke="#4a3b5e" stroke-width="5" stroke-linecap="round"/>
    <g id="eyes"><ellipse cx="156" cy="136" rx="24" ry="21" fill="#ffe14d"/><ellipse cx="234" cy="136" rx="24" ry="21" fill="#ffe14d"/>
      <path d="M133 131q23-22 46 0" fill="none" stroke="#e0a800" stroke-width="4"/><path d="M211 131q23-22 46 0" fill="none" stroke="#e0a800" stroke-width="4"/>
      <g id="pupils"><circle cx="156" cy="136" r="11" fill="#120c19"/><circle cx="234" cy="136" r="11" fill="#120c19"/><circle cx="152" cy="131" r="3.500" fill="#fff"/><circle cx="230" cy="131" r="3.500" fill="#fff"/></g>
      <g class="lids" style="transform-origin:195px 113px"><path d="M129 112h54v48h-54zM207 112h54v48h-54z" fill="#1d1527"/></g></g>
    <path d="M187 160h16l-8 8z" fill="#e88298"/>
    <g fill="none" stroke="#e8dcf3" stroke-width="3" stroke-linecap="round">
      <path class="face calm" d="M195 168q-8 12-19 7m19-7q8 12 19 7"/>
      <path class="face happy" d="M172 170q23 24 46 0" fill="#c9455f"/>
      <ellipse class="face shock" cx="195" cy="181" rx="10" ry="12" fill="#7a2236"/>
      <path d="m130 164-44-8m44 18-46 4m176-14 44-8m-44 18 46 4" stroke-width="2" opacity=".8"/></g>
    <g id="soot" fill="#8d8494"><path d="m140 60 12-28 9 20 14-32 9 27 17-30 6 29 18-22-1 26 22-12-10 26z" fill="#17101f"/><circle cx="126" cy="164" r="9"/><circle cx="262" cy="108" r="10"/><circle cx="222" cy="186" r="7"/><circle cx="166" cy="94" r="8"/></g>
  </g>`;

export const scene = () => `<svg viewBox="0 0 390 400" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <path d="M195-160 -60 330h510z" fill="#fff" opacity=".07"/>
  <ellipse cx="195" cy="170" rx="185" ry="165" fill="#fff" opacity=".09"/>
  <g id="cat" class="m-calm">${CAT}</g>
  <path d="M-900 262h2190v3000H-900z" fill="#7b3b2a"/><path d="M-900 262h2190v11H-900z" fill="#b5613f"/>
  <path d="M-900 318h2190M-900 372h2190" stroke="#64301f" stroke-width="3"/>
  <ellipse cx="195" cy="330" rx="180" ry="52" fill="#ffd9a0" opacity=".13"/>
  <g id="catPaw" class="paw" style="transform:translate(262px,272px)"><path d="M-25-52q2-14 25-14t25 14V0q0 27-25 27T-25 0z" fill="#17101f"/><path d="M11-64q14 4 14 14V0q0 18-13 25Q14 0 11-64z" fill="#0c0811"/><path d="M-24-20V0q0 26 24 26" fill="none" stroke="#4a3b5e" stroke-width="3" stroke-linecap="round"/><path d="M-9 12v12M9 12v12" stroke="#4a3b5e" stroke-width="3" stroke-linecap="round"/></g>
  <g id="box" style="transform:translate(-160px,330px)"><g id="jolt">
    <ellipse cx="4" cy="3" rx="76" ry="13" fill="#2d120b" opacity=".5"/>
    <path d="M-62-84H62v24H-62z" fill="#5a3214"/><path id="glow" d="M-62-88H62l40-120h-204z" fill="#fff3b8" opacity="0"/>
    <g id="content"></g>
    <path d="M-62-74H62V0H-62z" fill="#e2a45c"/><path d="M26-74h36V0H26z" fill="#c2803e"/><path d="M-62-74H62v9H-62z" fill="#a4662c" opacity=".6"/>
    <path d="M-14-48a14 13 0 1 1 19 12q-5 3-5 9" fill="none" stroke="#7a4216" stroke-width="7" stroke-linecap="round"/><circle cx="0" cy="-13" r="4.500" fill="#7a4216"/>
    <g id="lid"><path d="M-69-94H69v23H-69z" fill="#f5c384"/><path d="M30-94h39v23H30z" fill="#d79853"/><path d="M-12-94h24v23h-24z" fill="#fff0cf"/></g>
  </g></g>
  <g id="myPaw" class="paw" style="transform:translate(195px,900px)"><path d="M-32 700V0q0-30 32-30T32 0v700z" fill="#ff9d3c"/><path d="M14 700V-26Q32-20 32 0v700z" fill="#e07c1c"/><path d="M-32 46q22 8 40 0M-32 78q22 8 40 0" stroke="#c9640c" stroke-width="7" fill="none"/><path d="M-10-26v13M10-26v13" stroke="#a94f05" stroke-width="3.500" stroke-linecap="round"/></g>
  <g id="fx"></g></svg>`;

export const content = (c) => (c === 'fish' ? `<g transform="translate(-44 -62) scale(2.200)">${FISH}</g>` : `<g transform="translate(-38 -62) scale(2)"><circle cx="17" cy="24" r="15.200" fill="#ff6a55"/>${BOMB}</g>`);
