/** templates/ と static/ から、Cloudflare が配信するファイル一式を dist/ に作る。 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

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

for (const [name, to] of [['index', `${BASE}/index.html`], ['host', `_pages/${BASE}/host.html`], ['player', `_pages/${BASE}/play.html`]]) {
  const template = await readFile(new URL(`templates/${name}.html`, root), 'utf8');
  const html = template.replace(/\{\{\s*(.+?)\s*\}\}/g, (_, key) => {
    if (!(key in VALUES)) throw new Error(`templates/${name}.html の {{ ${key} }} を Cloudflare 版でどう埋めるか決まっていません`);
    return VALUES[key];
  });
  if (html.includes('{%')) throw new Error(`templates/${name}.html の {% %} には対応していません`);
  await writeFile(new URL(to, dist), html);
}

// 欲ばりエレベーター。フォルダの並びを elevator/ と static/js/ のまま保ち、同じ相対パスで動くようにする
const ELEVATOR = 'yokubari';
await mkdir(new URL(`_pages/${ELEVATOR}/`, dist), { recursive: true });
for (const part of ['js', 'css', 'solo.html']) await cp(new URL(`elevator/${part}`, root), new URL(`${ELEVATOR}/elevator/${part}`, dist), { recursive: true });
for (const part of ['connection.js', 'shared.js', 'vendor']) await cp(new URL(`static/js/${part}`, root), new URL(`${ELEVATOR}/static/js/${part}`, dist), { recursive: true });
await cp(new URL('elevator/index.html', root), new URL(`${ELEVATOR}/index.html`, dist));
for (const page of ['host', 'play']) await cp(new URL(`elevator/${page}.html`, root), new URL(`_pages/${ELEVATOR}/${page}.html`, dist));
