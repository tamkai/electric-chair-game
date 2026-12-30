/** ひとりで試す画面。大きい画面とスマホを1つに並べ、CPUの乗組員の声を文字と読み上げで出す。 */
import { addCrew } from './cpu.js';
import { startHost } from './host.js';
import { LocalRoom } from './local-room.js';
import { startPlayer } from './player.js';
import { mute } from './sound.js';
import { colorOf } from './sub.js';

const local = new LocalRoom(), stage = document.getElementById('play');
startHost({ root: document.getElementById('host'), connect: local.connect('HOST-1') });
startPlayer({ root: stage, connect: local.connect('P-1') });
local.act('P-1', 'JOIN', { name: 'あなた' });

const voices = document.createElement('div');
voices.className = 'voices';
voices.setAttribute('aria-label', '聞こえてくる声');
stage.querySelector('.order').before(voices);

let on = true;
mute(false);
const speech = window.speechSynthesis;
/** 読み上げは追いつかないので、指示と大波の向きだけ。3つたまったら古いものから捨てる。 */
function speak(text, no) {
  const voice = speech?.getVoices().find((v) => v.lang.startsWith('ja'));
  if (!on || !voice) return;
  if (speech.pending) speech.cancel();
  speech.speak(Object.assign(new SpeechSynthesisUtterance(text), { lang: 'ja-JP', voice, rate: 1.35, pitch: [1, 0.6, 1.6, 0.9][no % 4] }));
}

addCrew(local, (no, text, kind) => {
  const p = document.createElement('p');
  p.style.setProperty('--c', colorOf(no));
  p.className = `say-${kind}`;
  p.textContent = kind === 'order' ? `だれか、${text}` : text;
  voices.append(p);
  if (voices.children.length > 6) voices.firstChild.remove();
  setTimeout(() => p.remove(), kind === 'reply' ? 2500 : 9000);
  if (kind !== 'reply') speak(text, no);
});

const button = document.getElementById('sound');
button.addEventListener('click', () => {
  on = !on;
  button.textContent = on ? '音 入' : '音 切';
  button.setAttribute('aria-pressed', on);
  mute(!on);
  if (!on) speech?.cancel();
});
