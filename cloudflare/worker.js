/** Cloudflare 版の入口。画面のファイルは配信だけ、部屋の通信はゲームごとの部屋に渡す。 */
export { Room } from './room.js';
export { ElevatorRoom } from './elevator-room.js';

// アドレスの先頭 -> 部屋。build.mjs の置き場所と wrangler.jsonc の routes も同じ名前
const GAMES = { 'denki-isu': 'ROOM', yokubari: 'ELEVATOR_ROOM' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/') return Response.redirect(new URL('/denki-isu/', url), 302); // workers.dev で開いたとき
    const [, game, path] = url.pathname.match(/^\/([\w-]+)(\/.*)$/) ?? [];

    if (Object.hasOwn(GAMES, game ?? '')) {
      const page = path.match(/^\/(host|play)\/[\w-]{1,32}$/);
      if (page) return env.ASSETS.fetch(new URL(`/_pages/${game}/${page[1]}`, request.url));

      const socket = path.match(/^\/ws\/([\w-]{1,32})\/((?:HOST|P)-[\w-]{1,64})$/);
      if (socket) {
        if (request.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket でつないでください', { status: 426 });
        return env[GAMES[game]].getByName(socket[1]).fetch(request);
      }
    }
    return new Response('ページが見つかりません', { status: 404 });
  },
};
