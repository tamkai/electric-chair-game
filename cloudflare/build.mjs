/** templates/ と static/ から、Cloudflare が配信するファイル一式を dist/ に作る。 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { copyKit } from 'party-box/build';

const BASE = 'denki-isu';
const TITLE = '電気イスゲーム';
const VALUES = {
  title: TITLE,
  // Render 版ではサーバーが埋め込む値。部屋の番号はアドレス（…/play/部屋）から読める
  'room_id | tojson': "location.pathname.split('/').pop()",
  'local_ip | tojson': 'location.hostname',
};

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);

await rm(dist, { recursive: true, force: true });
await mkdir(new URL(`_pages/${BASE}/`, dist), { recursive: true });
await cp(new URL('static/', root), new URL(`${BASE}/static/game/`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(BASE, dist)), { with3d: true });

for (const [name, to] of [['index', `${BASE}/index.html`], ['host', `_pages/${BASE}/host.html`], ['player', `_pages/${BASE}/play.html`]]) {
  const template = await readFile(new URL(`templates/${name}.html`, root), 'utf8');
  const html = template.replace(/\{\{\s*(.+?)\s*\}\}/g, (_, key) => {
    if (!(key in VALUES)) throw new Error(`templates/${name}.html の {{ ${key} }} を Cloudflare 版でどう埋めるか決まっていません`);
    return VALUES[key];
  });
  if (html.includes('{%')) throw new Error(`templates/${name}.html の {% %} には対応していません`);
  await writeFile(new URL(to, dist), html);
}

// 欲ばりエレベーター。elevator/ のまま置き、相対パスを変えずに動くようにする
const ELEVATOR = 'yokubari';
await mkdir(new URL(`_pages/${ELEVATOR}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'solo.html']) await cp(new URL(`elevator/${part}`, root), new URL(`${ELEVATOR}/elevator/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(ELEVATOR, dist)), { with3d: true });
await cp(new URL('elevator/index.html', root), new URL(`${ELEVATOR}/index.html`, dist));
for (const page of ['host', 'play']) await cp(new URL(`elevator/${page}.html`, root), new URL(`_pages/${ELEVATOR}/${page}.html`, dist));

// シンパシー。3Dは使わないので、部屋とQRの部品だけを置く
const SYMPATHY = 'sympathy';
await mkdir(new URL(`_pages/${SYMPATHY}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`sympathy/${part}`, root), new URL(`${SYMPATHY}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(SYMPATHY, dist)));
for (const page of ['host', 'play']) await cp(new URL(`sympathy/${page}.html`, root), new URL(`_pages/${SYMPATHY}/${page}.html`, dist));

// ものさし。シンパシーと同じ置き方
const MONOSASHI = 'monosashi';
await mkdir(new URL(`_pages/${MONOSASHI}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`monosashi/${part}`, root), new URL(`${MONOSASHI}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(MONOSASHI, dist)));
for (const page of ['host', 'play']) await cp(new URL(`monosashi/${page}.html`, root), new URL(`_pages/${MONOSASHI}/${page}.html`, dist));

// ハマリ文句。3Dは使わないので、部屋とQRの部品だけを置く
const HAMARI = 'hamari';
await mkdir(new URL(`_pages/${HAMARI}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`hamari/${part}`, root), new URL(`${HAMARI}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(HAMARI, dist)));
for (const page of ['host', 'play']) await cp(new URL(`hamari/${page}.html`, root), new URL(`_pages/${HAMARI}/${page}.html`, dist));

// ひとりちがい。シンパシーと同じ置き方
const HITORICHIGAI = 'hitorichigai';
await mkdir(new URL(`_pages/${HITORICHIGAI}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`hitorichigai/${part}`, root), new URL(`${HITORICHIGAI}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(HITORICHIGAI, dist)));
for (const page of ['host', 'play']) await cp(new URL(`hitorichigai/${page}.html`, root), new URL(`_pages/${HITORICHIGAI}/${page}.html`, dist));

// ひつじのふり。シンパシーと同じ置き方
const HITSUJI = 'hitsuji';
await mkdir(new URL(`_pages/${HITSUJI}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`hitsuji/${part}`, root), new URL(`${HITSUJI}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(HITSUJI, dist)));
for (const page of ['host', 'play']) await cp(new URL(`hitsuji/${page}.html`, root), new URL(`_pages/${HITSUJI}/${page}.html`, dist));

// ねこだまし。大きい画面はなく、スマホ2台だけで遊ぶ
const HAKO = 'nekodamashi';
await mkdir(new URL(`_pages/${HAKO}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html']) await cp(new URL(`hako/${part}`, root), new URL(`${HAKO}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(HAKO, dist)));
await cp(new URL('hako/play.html', root), new URL(`_pages/${HAKO}/play.html`, dist));

// おんぼろ潜水艦。シンパシーと同じ置き方
const ONBORO = 'onboro';
await mkdir(new URL(`_pages/${ONBORO}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'img', 'sounds', 'solo.html']) await cp(new URL(`onboro/${part}`, root), new URL(`${ONBORO}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(ONBORO, dist)));
for (const page of ['host', 'play']) await cp(new URL(`onboro/${page}.html`, root), new URL(`_pages/${ONBORO}/${page}.html`, dist));

// なまえのない荷物。シンパシーと同じ置き方
const NIMOTSU = 'nimotsu';
await mkdir(new URL(`_pages/${NIMOTSU}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`nimotsu/${part}`, root), new URL(`${NIMOTSU}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(NIMOTSU, dist)));
for (const page of ['host', 'play']) await cp(new URL(`nimotsu/${page}.html`, root), new URL(`_pages/${NIMOTSU}/${page}.html`, dist));

// 山分け会議。シンパシーと同じ置き方
const YAMAWAKE = 'yamawake';
await mkdir(new URL(`_pages/${YAMAWAKE}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'index.html', 'solo.html']) await cp(new URL(`yamawake/${part}`, root), new URL(`${YAMAWAKE}/${part}`, dist), { recursive: true });
await copyKit(fileURLToPath(new URL(YAMAWAKE, dist)));
for (const page of ['host', 'play']) await cp(new URL(`yamawake/${page}.html`, root), new URL(`_pages/${YAMAWAKE}/${page}.html`, dist));
