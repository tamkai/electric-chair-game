/** Cloudflare 版の入口。画面のファイルは配信だけ、部屋の通信は Room に渡す。 */
export { Room } from './room.js';

const BASE = '/denki-isu'; // build.mjs の置き場所と wrangler.jsonc の routes も同じ名前

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL(`${BASE}/`, url), 302); // workers.dev で開いたとき
    const pathname = url.pathname.startsWith(`${BASE}/`) ? url.pathname.slice(BASE.length) : '';

    const page = pathname.match(/^\/(host|play)\/[\w-]{1,32}$/);
    if (page) return env.ASSETS.fetch(new URL(`/_pages/${page[1]}`, request.url));

    const socket = pathname.match(/^\/ws\/([\w-]{1,32})\/((?:HOST|P)-[\w-]{1,64})$/);
    if (socket) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket でつないでください', { status: 426 });
      return env.ROOM.getByName(socket[1]).fetch(request);
    }
    return new Response('ページが見つかりません', { status: 404 });
  },
};
