# 電気椅子ゲーム

12脚のイスのうち1脚に電流が流れています。避けて座れば、番号がそのまま得点。
2人がスマホで対戦します。遊び方は2つあります。

- **対戦モード**：スマホ2台だけで遊びます。親機はいりません。片方が部屋をつくり、相手がQRコードを読み取って、2人とも「準備OK」を押すと始まります
- **パーティーモード**：iPadやPCを親機にして、観客も一緒に楽しみます

部屋、QRコード、再接続、同期、3Dの土台は [party-box-framework](https://github.com/tamkai/party-box-framework) にあります。
版を固定して使っているので、土台を直してもこのゲームは変わりません。上げるときは `package.json` と `requirements.txt` を同じ番号にします。

## 動かす

    pip install -r requirements.txt
    python main.py

`http://localhost:8000` をPCで開いて「パーティーモード」を押し、同じWi-FiのスマホでQRコードを読み取ります。
対戦モードは、`http://<PCのIPアドレス>:8000` をスマホで開きます。
ひとりで見た目だけ確かめたいときは `http://localhost:8000/static/game/solo.html`（CPU対戦）を開きます。

## 画面のしくみ

| ファイル（`static/js/`） | 役割 |
|---|---|
| `stage.js` | three.js の3D舞台。イス、キャラクター、稲妻、カメラ。ルールは知らない |
| `director.js` | ゲームの状態を舞台への演出に変える。どの画面も共通 |
| `host.js` / `player.js` | 大きい画面 / スマホの操作 |
| `local-game.js` | ひとり用の進行とCPU |
| `rules.js` | ひとり用と Cloudflare 版が使うルール。`game/engine.py` と同じルールなので、変えるときは両方直す |

- 重い端末では画質を自動で下げます。URLに `?quality=0`〜`2` を付けると固定できます。
- 3Dが使えない端末では、スマホに番号ボタンが出てそのまま遊べます。

## Cloudflare 版（試作）

`https://games.metacreative.space/denki-isu` で動かすための版です。画面は Render 版と同じファイルを使い、サーバーだけが違います。
同じドメインのほかのページには影響しません（`wrangler.jsonc` の `routes` で `/denki-isu` だけを受け持ちます）。

| ファイル | 役割 |
|---|---|
| `cloudflare/worker.js` | 入口。どのアドレスをどの部屋に渡すか |
| `cloudflare/room.js` / `elevator-room.js` | 電気椅子 / 欲ばりエレベーターの部屋。接続と保存は土台にある |
| `cloudflare/build.mjs` | `templates/` と `static/` から配信用の `dist/` を作る。自動で動く |

    npm install
    npm run dev      # 手元で動かす
    npm run deploy   # 公開する（Cloudflare へのログインが必要）

## 欲ばりエレベーター

同じ仕組みで動く2つ目のゲームです。3〜8人で、親機（iPadやPC）を囲んで遊びます。サーバーは Cloudflare 版だけです。

- 金塊を1〜10本、こっそり持ち込む。合計が制限を超えたら、軽くなるまで多い人から順に落ちる（同じ本数なら一緒に落ちる）
- 本数と一緒にセリフを選ぶ（ウソでもよい）。全員のセリフが出たあと、本数を最終決定する
- 乗りきれば本数ぶん得点、落ちたら本数ぶん減点。5階まで上がり、最上階はどちらも3倍
- 乗りきった中で単独でいちばん多ければ「欲ばり王」で得点2倍。最下位の人は乗りきれば3倍（重なったら大きいほう。最下位が半数を超えて並んだらなし）
- キャラクターは8種類。見た目だけで、強さの差はない

`npm run dev` のあと `http://localhost:8787/yokubari/` を開きます。公開先は `games.metacreative.space/yokubari` です。

| ファイル（`elevator/js/`） | 役割 |
|---|---|
| `rules.js` / `cast.js` | ルールとCPU / キャラクターの一覧 |
| `models.js` | キャラクターと金塊の形。追加するときは `cast.js` とここに足す |
| `stage.js` / `figure.js` / `portraits.js` | 親機のエレベーター / スマホの自分のキャラクター / 全員の顔写真 |
| `show.js` | ゲームの状態を演出・文字・音に変える。親機とひとり用が共用 |
| `host.js` / `player.js` / `solo.js` | 親機 / スマホ / ひとり用の画面 |
| `sound.js` | 効果音。音のファイルは使わず合成する |

## テスト

    pip install pytest
    python -m pytest
    npm test    # Cloudflare 版
