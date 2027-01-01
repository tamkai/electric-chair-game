/** ひとり用の試遊版だけで使う、仲間の声。人が話すときのように、1言目はあいまいで、聞き返すと少しくわしくなる。 */
import { LETTER } from './art.js';
import { CAST, ROOMS, flipped, mirrored } from './world.js';

const LOOK = {
  tall: ['高い帽子の人', '帽子は、まっすぐ上に長い形。えんとつみたい'], wide: ['帽子の人', '帽子のつばが、肩より横に広い'], none: ['頭だけ見えた人', '頭はまんまる。帽子はかぶってない'],
  legs: ['足もとだけ見えた人', '足が2本、くつも見える'], long: ['下のほうだけ見えた人', '足は見えない。すそが床まで広がってる'],
  stick: ['手に何か細いものを持った人', '長くて、床まで届いてる。つえかな'], bag: ['手に何か持った人', '四角くて、取っ手がある。かばんかな'], lamp: ['手に丸いものを持った人', '丸くて、中が明るい。ランプかな'],
};
const PLACE = {
  arch: ['窓がちょっと変わった形', '窓は、上だけ丸くて下は四角い'], round: ['丸っこい窓', '窓は、下までまんまる'], square: ['ふつうの窓', '窓は、四角'],
  clock: ['横に何かかかってた', '時計だ。下に振り子がある'], shelf: ['何かならんでた', '棚に、つぼが3つ'], plant: ['そばに葉っぱ', '植木ばち。大きい葉っぱの'],
};
const SPOT = ['左上', '上のまん中', '右上', '左下', '下のまん中', '右下'];
const MARK = { stick: ['点々が、ななめにならんでる', '小さい丸い点が5つ。何かをついて歩いたみたい'], bag: ['四角い跡', '大きめの四角。重いものを置いた感じ'], lamp: ['丸い輪っか', '輪の中はきれい。丸いものを置いたのかな'] };
const of = (o) => Object.values(o)[0];

/** [1言目, 聞き返したとき] */
export function voice(c) {
  if (c.type === 'glimpse') { const a = LOOK[of(c.look)], b = PLACE[of(c.where)]; return [`${a[0]}がいたよ。${b[0]}。`, `${a[1]}。${b[1]}。`]; }
  if (c.type === 'pond') return [`館ぜんたいが見えた。${SPOT[flipped(c.pos)]}の窓に、${LOOK[of(c.look)][0]}。`, `${LOOK[of(c.look)][1]}。…あれ、ぜんぶゆらゆらしてるし、ドアが上にある。`];
  if (c.type === 'back') return [`館ぜんたいが見えた。${SPOT[mirrored(c.pos)]}の窓に、${LOOK[of(c.look)][0]}。`, `${LOOK[of(c.look)][1]}。…そういえば玄関がないな。とんがり屋根は右にある。`];
  if (c.type === 'pair') return [`窓が2つならんでた。左は${LOOK[of(c.look)][0]}、右は${LOOK[of(c.right)][0]}。`, `左：${LOOK[of(c.look)][1]}。右：${LOOK[of(c.right)][1]}。よろい戸で、窓の形はわからない。`];
  if (c.type === 'mark') return [`${ROOMS[c.pos].name}の床、${MARK[c.item][0]}。`, `${MARK[c.item][1]}。`];
  return [`${CAST[c.who].name}の手紙が届いた。${CAST[c.other].name}のことが書いてある。`, `「${LETTER[c.kind](CAST[c.other].name).replace('<br>', '')}」だって。`];
}
