/** 羊とオオカミの絵。発表までは、全員が同じ羊に見える。違うのはマフラーの色だけ。 */
const COLORS = ['#ff5d5d', '#3f8cff', '#ffc21f', '#b06bff', '#ff8fc4', '#ff8a2b', '#19b8b0', '#8b5a3c', '#c3d62e', '#5b6cf0'];
export const colorOf = (no) => COLORS[(no - 1) % COLORS.length];

const WOOL = '<circle cx="38" cy="70" r="24"/><circle cx="60" cy="58" r="26"/><circle cx="84" cy="68" r="24"/><circle cx="98" cy="88" r="20"/><circle cx="24" cy="90" r="20"/><circle cx="44" cy="100" r="22"/><circle cx="78" cy="100" r="22"/>';
const EYES = {
  awake: '<g fill="#fff"><circle cx="52" cy="50" r="5"/><circle cx="70" cy="50" r="5"/></g><g fill="#1d1826"><circle cx="53" cy="51" r="2.600"/><circle cx="69" cy="51" r="2.600"/></g><path d="M56 64q5 4 10 0" class="mouth"/>',
  asleep: '<path d="M47 51q5 4 10 0M65 51q5 4 10 0M58 64q3 2 6 0" class="mouth"/>',
  happy: '<path d="M47 52q5-7 10 0M65 52q5-7 10 0" class="mouth"/><path d="M55 60q6 9 12 0z" fill="#ff8f9c"/>',
  sad: '<g fill="#fff"><circle cx="52" cy="52" r="4.500"/><circle cx="70" cy="52" r="4.500"/></g><g fill="#1d1826"><circle cx="52" cy="54" r="2.400"/><circle cx="70" cy="54" r="2.400"/></g><path d="M46 45l9-4M76 45l-9-4M56 67q5-5 10 0" class="mouth"/>',
};
const PROPS = {
  sheep: '', wolf: '',
  seer: '<path d="M86 122h24l-4-9H90z" fill="#7a4a2a"/><circle cx="98" cy="101" r="14" fill="#a9ecff"/><path d="M90 96a10 10 0 0 1 8-5" stroke="#fff" stroke-width="3.500" stroke-linecap="round" fill="none"/>',
  thief: '<path d="M40 45q21-9 42 0l-3 12q-9 4-18-2-9 6-18 2z" fill="#d92f45"/><g fill="#fff"><ellipse cx="52" cy="50" rx="5" ry="3.500"/><ellipse cx="70" cy="50" rx="5" ry="3.500"/></g><g fill="#1d1826"><circle cx="53" cy="50" r="2.300"/><circle cx="69" cy="50" r="2.300"/></g>',
  traitor: '<path d="M38 26q23-14 46 0" stroke="#4d5568" stroke-width="5" fill="none"/><path d="M36 28L36 4l16 14zM86 28L86 4 70 18z" fill="#67718a"/><path d="M40 22V12l7 7zM82 22V12l-7 7z" fill="#ffb3c0"/>',
};

export function animal(no, mood = 'awake', role = 'sheep') {
  const scarf = `<path d="M38 76q23 14 46 0l2 11q-25 15-50 0z" fill="${colorOf(no)}"/><path d="M74 86l12-4 5 24-13 3z" fill="${colorOf(no)}"/><path d="M74 86l12-4 1.500 7-12 4z" fill="#1d1826" opacity=".22"/>`;
  if (role === 'wolf') {
    return `<svg class="animal wolf" viewBox="0 0 122 136" aria-hidden="true"><path d="M96 100q24-4 22-34 10 44-20 50z" fill="#4d5568"/><g fill="#3a4053"><path d="M36 110h13v24H36zM74 110h13v24H74z"/></g><path d="M22 122q-4-54 39-58 43 4 39 58z" fill="#67718a"/><path d="M61 64q43 4 39 58H76q8-34-15-58z" fill="#4d5568"/>
      <path d="M32 44L28 6l22 18h22L94 6l-4 38q0 14-14 22L61 82 46 66Q32 58 32 44z" fill="#67718a"/><path d="M61 24h11L94 6l-4 38q0 14-14 22L61 82z" fill="#5a637a"/><path d="M34 30V16l10 9zM88 30V16l-10 9z" fill="#ffb3c0"/><path d="M46 58q15-10 30 0l-8 16-7 8-7-8z" fill="#e8ebf2"/><path d="M55 60h12l-6 7z" fill="#1d1826"/><path d="M50 69q11 8 22 0l-3 6-3-3-2.500 5-2.500-4-2.500 4-2.500-5-3 3z" fill="#1d1826"/>
      <path d="M40 40l15 6q-3 7-9 5-5-2-6-11zM82 40l-15 6q3 7 9 5 5-2 6-11z" fill="#ffe14d"/><g fill="#1d1826"><circle cx="49" cy="47" r="2.300"/><circle cx="73" cy="47" r="2.300"/></g>${scarf.replace('M38 76q23 14 46 0', 'M34 82q27 12 54 0')}<g fill="#fff"><circle cx="30" cy="108" r="9"/><circle cx="22" cy="101" r="7"/><circle cx="92" cy="114" r="8"/></g></svg>`;
  }
  const hat = role === 'thief' ? '' : '<g fill="#fff"><circle cx="50" cy="29" r="10"/><circle cx="62" cy="24" r="12"/><circle cx="74" cy="29" r="10"/></g>';
  return `<svg class="animal" viewBox="0 0 122 136" aria-hidden="true"><g fill="#2f2838"><rect x="37" y="108" width="12" height="26" rx="4"/><rect x="74" y="108" width="12" height="26" rx="4"/></g><g fill="#cfd9e8">${WOOL}</g><g fill="#fff" transform="translate(-4 -5)">${WOOL}</g>
    <g fill="#4a4056"><ellipse cx="33" cy="44" rx="12" ry="6.500" transform="rotate(18 33 44)"/><ellipse cx="89" cy="44" rx="12" ry="6.500" transform="rotate(-18 89 44)"/></g><path d="M40 42q0-18 21-18t21 18q0 36-21 38-21-2-21-38z" fill="#4a4056"/><path d="M61 24q21 0 21 18 0 36-21 38 14-14 11-34-2-15-11-22z" fill="#383042"/>${hat}${role === 'thief' ? EYES[mood].replace(/<g.*<\/g>/, '') : EYES[mood]}${scarf}${PROPS[role]}</svg>`;
}
