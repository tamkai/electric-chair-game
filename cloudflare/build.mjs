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
await mkdir(new URL('_pages/', dist), { recursive: true });
await cp(new URL('static/', root), new URL(`${BASE}/static/game/`, dist), { recursive: true });

for (const [name, to] of [['index', `${BASE}/index.html`], ['host', '_pages/host.html'], ['player', '_pages/play.html']]) {
  const template = await readFile(new URL(`templates/${name}.html`, root), 'utf8');
  const html = template.replace(/\{\{\s*(.+?)\s*\}\}/g, (_, key) => {
    if (!(key in VALUES)) throw new Error(`templates/${name}.html の {{ ${key} }} を Cloudflare 版でどう埋めるか決まっていません`);
    return VALUES[key];
  });
  if (html.includes('{%')) throw new Error(`templates/${name}.html の {% %} には対応していません`);
  await writeFile(new URL(to, dist), html);
}
