/** 4人の店主。絵は仮（本番の絵ができたら face() だけ差しかえる）。 */
export const CAST = [
  { id: 'you', name: 'あなた', color: '#e5202e', soft: '#ffd9d6', skin: '#ffd9b8' },
  { id: 'gen', name: 'ゲン', color: '#1565d8', soft: '#d5e6ff', skin: '#e9b48a' },
  { id: 'hana', name: 'ハナ', color: '#8b35c9', soft: '#ecdcfa', skin: '#ffdcc2' },
  { id: 'momo', name: 'モモ', color: '#00915f', soft: '#cdf1e0', skin: '#ffd3ad' },
];
const eyes = {
  normal: '<circle cx="37" cy="54" r="4.2"/><circle cx="63" cy="54" r="4.2"/>',
  happy: '<path d="M31 56q6-9 12 0M57 56q6-9 12 0" fill="none" stroke-width="4"/>',
  sad: '<circle cx="37" cy="56" r="4"/><circle cx="63" cy="56" r="4"/><path d="M30 47l12-5M70 47l-12-5" fill="none" stroke-width="3.5"/>',
  angry: '<circle cx="37" cy="56" r="4"/><circle cx="63" cy="56" r="4"/><path d="M29 44l14 6M71 44l-14 6" fill="none" stroke-width="4"/>',
  think: '<circle cx="40" cy="51" r="4"/><circle cx="66" cy="51" r="4"/><path d="M57 42q7-5 13 0" fill="none" stroke-width="3.5"/>',
};
const mouths = {
  normal: '<path d="M43 69q7 5 14 0" fill="none" stroke-width="3.5"/>',
  happy: '<path d="M39 66q11 17 22 0z" fill="#b3202a" stroke-width="3"/>',
  sad: '<path d="M42 73q8-8 16 0" fill="none" stroke-width="3.5"/>',
  angry: '<path d="M41 72h18" fill="none" stroke-width="4"/>',
  think: '<path d="M46 71q6-4 11 1" fill="none" stroke-width="3.5"/>',
};
const wear = {
  you: ['<path d="M18 50C16 20 34 12 50 12s34 8 32 38c-8-10-12-16-32-16S26 40 18 50z" fill="#2b2220"/>', '<path d="M17 38q33-13 66 0v9q-33-12-66 0z" fill="#fff"/><path d="M42 31q8-2 16 0v9q-8-2-16 0z" fill="#e5202e"/>'],
  gen: ['<path d="M22 46v-8h56v8z" fill="#3a332f"/>', '<path d="M20 40C20 16 36 12 50 12s30 4 30 28z" fill="#1565d8"/><path d="M14 40h72q0 7-8 7H22q-8 0-8-7z" fill="#0d3f91"/><path d="M36 63q7-4 14 0 7-4 14 0-7 6-14 2-7 4-14-2z" fill="#3a332f"/>'],
  hana: ['<circle cx="50" cy="13" r="12" fill="#cfc6d6"/><path d="M17 54C13 24 32 17 50 17s37 7 33 37c-6-14-16-21-33-21S23 40 17 54z" fill="#dcd4e2"/>', '<g fill="none" stroke-width="2.5"><circle cx="37" cy="55" r="9.5"/><circle cx="63" cy="55" r="9.5"/><path d="M46 54h8"/></g><circle cx="76" cy="29" r="7" fill="#8b35c9"/><circle cx="76" cy="29" r="2.6" fill="#ffd400"/>'],
  momo: ['<path d="M15 72C8 30 28 18 50 18s42 12 35 54c-8 4-10-2-10-18-6-14-14-18-25-18s-19 4-25 18c0 16-2 22-10 18z" fill="#e2703a"/>', '<path d="M20 32C24 12 44 8 60 11s24 14 20 22c-18-8-42-8-60-1z" fill="#00915f"/><circle cx="54" cy="8" r="4" fill="#00915f"/><circle cx="29" cy="65" r="5" fill="#ff9a8a" stroke="none"/><circle cx="71" cy="65" r="5" fill="#ff9a8a" stroke="none"/>'],
};
export function face(p, mood = 'normal') {
  const c = CAST[p], [back, front] = wear[c.id];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><circle cx="50" cy="50" r="50" fill="${c.soft}"/><g stroke="#2b1d18" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="#2b1d18"><path d="M20 101q3-20 30-20t30 20z" fill="${c.color}"/><path d="M22 50c0-22 12-30 28-30s28 8 28 30-12 36-28 36-28-14-28-36z" fill="${c.skin}"/>${back}${eyes[mood]}${mouths[mood]}${front}</g></svg>`;
}
