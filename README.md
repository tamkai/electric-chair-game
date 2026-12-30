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

## シンパシー（多数決ゲーム）

みんなと同じ答えを書けたら得点になる、3つ目のゲームです。3〜30人で、親機（iPadやPC）を囲んで遊びます。以前の [sympathy-game](https://github.com/tamkai/sympathy-game) の「Sympathy」を作り直したものです。3Dは使いません。

- お題に、みんなが書きそうな答えをスマホで書く。いちばん多い答えの人に1点（同数で並んだら、どちらにも1点）
- 1人だけの答えの人は爆弾を持たされる。次にほかの人が1人だけになるまで、持っている間は勝てない
- 爆弾を持たずに8点（5点にも変えられる）で勝ち
- スピードスター：多数派でいちばん早い人にもう1点。シャッフル：1人1回、全員の答えを混ぜられる。どちらも切れる
- 表記の揺れ（リンゴ／りんご）は自動でまとまる。意味が同じ答え（水／お水）は、親機でカードを重ねる

`npm run dev` のあと `http://localhost:8787/sympathy/` を開きます。公開先は `games.metacreative.space/sympathy` です。

| ファイル（`sympathy/js/`） | 役割 |
|---|---|
| `game.js` | ルール。Cloudflare の部屋（`cloudflare/sympathy-room.js`）と、ひとり用の両方が使う |
| `questions.js` | お題と、CPUが答えに使う候補。お題を足すときはここだけ |
| `host.js` / `player.js` | 親機 / スマホの画面 |
| `local-room.js` | ひとり用（`solo.html`）の部屋。通信しない |
| `faces.js` / `sound.js` / `timing.js` | 顔と爆弾の絵 / 効果音 / 発表の順番 |

## ものさし（数字を言葉で伝える協力ゲーム）

1〜100の秘密の数字を言葉だけで伝え合い、全員で小さい順に並べる、4つ目のゲームです。3〜10人で、親機（iPadやPC）を囲んで遊びます。以前の [sympathy-game](https://github.com/tamkai/sympathy-game) の「ito」を、名前とお題をオリジナルにして作り直したものです。3Dは使いません。

- お題（例：森で会ったときの強さ）に沿って、自分の数字くらいの言葉をスマホに書く。数字を言うのは禁止。書かずに口で伝えてもよい
- 話し合って、自分がいちばん小さいと思った人がカードを出す。もっと小さい人が残っていたらハートが1つ減り、その人たちは飛ばされる
- 3回戦（1回勝負にも変えられる）を、ハートが残ったまま終えたら全員の勝ち。まちがいなしで終えた回は、ハートが1つ戻る
- ハートは人数から2を引いた数（最低2つ）。「やさしい」にすると2つ増える
- 数字どうしは必ず3以上離れている。スマホが切れた人のカードは、親機で札を押すと出せる

`npm run dev` のあと `http://localhost:8787/monosashi/` を開きます。公開先は `games.metacreative.space/monosashi` です。

| ファイル（`monosashi/js/`） | 役割 |
|---|---|
| `game.js` | ルール。Cloudflare の部屋（`cloudflare/monosashi-room.js`）と、ひとり用の両方が使う |
| `questions.js` | お題と両端の言葉、CPUが使う言葉。お題を足すときはここだけ |
| `host.js` / `player.js` | 親機 / スマホの画面 |
| `local-room.js` | ひとり用（`solo.html`）の部屋。通信しない |
| `pencils.js` / `sound.js` | 色えんぴつのキャラクターとハート / 効果音 |

## ハマリ文句（穴うめ大喜利）

お題の空欄に言葉をはめ、親にいちばん気に入られたら座布団をもらえるゲームです。3〜10人で、親機（iPadやPC）を囲んで遊びます。以前の [sympathy-game](https://github.com/tamkai/sympathy-game) の大喜利を作り直したもので、お題と言葉はすべて新しく書きました。3Dは使いません。

- 親は1問ごとに交代する。親以外は、配られた8つの言葉から選ぶか、自分で書いてはめる（90秒）
- 親が1枚ずつ開いて読み上げ、いちばん気に入ったものを選ぶ。迷っているあいだ、選びかけのカードが大きい画面にも出る
- 選ばれた人に座布団1枚。3枚（5枚にも変えられる）で勝ち
- 山札のカードが1枚（3人以下なら2枚）まぎれこむ。親がそれを選ぶと、親も含む全員が1枚失う

`npm run dev` のあと `http://localhost:8787/hamari/` を開きます。公開先は `games.metacreative.space/hamari` です。

| ファイル（`hamari/js/`） | 役割 |
|---|---|
| `game.js` | ルール。Cloudflare の部屋（`cloudflare/hamari-room.js`）と、ひとり用の両方が使う |
| `words.js` | お題と、手札の言葉。足すときはここだけ |
| `host.js` / `player.js` | 親機 / スマホの画面。親がCPUのときは、親機が代わりに開いて選ぶ |
| `local-room.js` | ひとり用（`solo.html`）の部屋。通信しない |
| `drawing.js` / `sound.js` / `timing.js` | 座布団の人とお題の板 / 効果音 / 発表の順番 |

## ひとりちがい（ワードウルフ）

全員に同じ言葉を配りますが、1人だけ少し違います。話し合ってその1人を見つける、3〜10人のゲームです。親機（iPadやPC）を囲んで遊びます。以前の [sympathy-game](https://github.com/tamkai/sympathy-game) の「ワードウルフ」を作り直したものです。3Dは使いません。

- 自分が「違う1人」かどうかは、本人にも分からない
- 話し合いは3分（2分、5分にも変えられる）。口で話すほか、ひとことを書いて大きい画面に出せる
- 違う1人が、単独でいちばん多く票を集めたら見つかる。票が割れたら逃げ切り
- 見つかっても、みんなの言葉を当てたら逆転。かなの違いは自動で許し、書き方の違いは親機で「当たりにする」を押す
- 見つけたらみんなに1点、逆転は2点、逃げ切りは3点。3回戦（1回、5回にも変えられる）で点の高い人が優勝

`npm run dev` のあと `http://localhost:8787/hitorichigai/` を開きます。公開先は `games.metacreative.space/hitorichigai` です。

| ファイル（`hitorichigai/js/`） | 役割 |
|---|---|
| `game.js` | ルール。Cloudflare の部屋（`cloudflare/hitorichigai-room.js`）と、ひとり用の両方が使う |
| `topics.js` | お題の組と、CPUの発言、話のきっかけ。お題を足すときはここだけ |
| `host.js` / `player.js` | 親機 / スマホの画面 |
| `local-room.js` | ひとり用（`solo.html`）の部屋。通信しない |
| `sock.js` / `sound.js` / `timing.js` | 靴下のキャラクターと言葉の札 / 効果音 / 発表の順番 |

## ひつじのふり（ひと晩だけの人狼ゲーム）

羊のふりをしたオオカミを話し合いで探す、3〜7人のゲームです。親機（iPadやPC）を囲んで遊びます。以前の [sympathy-game](https://github.com/tamkai/sympathy-game) に途中まで入っていた「ワンナイト人狼」を、作り直したものです。3Dは使いません。

- 役職カードは人数より2枚多い。1枚ずつ配り、2枚は場に伏せる。オオカミ2、占い師1、怪盗1、裏切り者1（4人から。外せる）、残りはヒツジ
- **夜**：全員がスマホで1人を選ぶ。占い師は相手の正体（選ばなければ場の2枚）を見る。怪盗は相手とカードを入れかえる。ほかの人の選択は勘の記録だけ
- **朝**：話し合い（1・3・5分）。「占い師です」などの発言を、大きい画面にふきだしで出せる。うそでもよい
- **投票**：最多の人を追い出す。同数なら全員、1票ずつに割れたらだれも追い出さない。オオカミを1匹でも追い出せばヒツジの勝ち。1匹もいないときは、だれも追い出さなければ全員の勝ち
- 役職は本人のスマホにだけ届く。親機にも結果発表まで送らない。スマホでは、カードを指で押さえている間だけ見える

`npm run dev` のあと `http://localhost:8787/hitsuji/` を開きます。公開先は `games.metacreative.space/hitsuji` です。

| ファイル（`hitsuji/js/`） | 役割 |
|---|---|
| `game.js` | ルールとCPU。Cloudflare の部屋（`cloudflare/hitsuji-room.js`）と、ひとり用の両方が使う |
| `words.js` | 役職の説明と、ふきだしの文 |
| `host.js` / `player.js` | 親機 / スマホの画面 |
| `local-room.js` | ひとり用（`solo.html`）の部屋。通信しない |
| `flock.js` / `sound.js` / `timing.js` | 羊とオオカミの絵 / 効果音 / 発表の順番 |

## テスト

    pip install pytest
    python -m pytest
    npm test    # Cloudflare 版

## おんぼろ潜水艦（試作）

叫んで、押さえて、傾けて、海面を目指す協力ゲームです。2〜8人で、親機（iPadやPC）を囲んで遊びます。1回3分くらいです。

- 自分のスマホに出る指示は、たいてい他の人の装置。声に出して伝え、担当の人が操作する
- 水漏れは、穴がふさがるまで指で押さえる。大穴は指が4本いる
- 大波は、見張りの人だけが向きを知っている。全員で同じほうへスマホを傾ける
- 指示の放置、穴、大波で浸水し、100%で沈む

`npm run dev` のあと `http://localhost:8787/onboro/` を開きます。`solo.html` はCPUとのひとり用で、見た目の確認に使います（入口からはリンクしていません）。

| ファイル（`onboro/js/`） | 役割 |
|---|---|
| `game.js` / `words.js` | ルールと時間の経過 / 装置の名前と指示の言い方 |
| `sub.js` / `host.js` | 潜水艦と海と乗組員の絵 / 親機の画面 |
| `player.js` / `controls.js` / `tilt.js` | スマホの画面 / 装置と穴の操作 / 傾き |
| `solo.js` / `cpu.js` / `local-room.js` | ひとり用の画面 / CPUの乗組員 / 通信なしの部屋 |
| `sound.js` | 音。`sounds/sounds.json` にある mp3 を使い、読めなければ合成した仮の音 |

絵は `onboro/img/`。元絵から作り直すときは `python3 onboro/tools/prepare_art.py <元絵のフォルダ>`。

## ねこだまし

2人対戦の読み合いゲーム。スマホ2台、またはCPU（クロ）と遊びます。2人対戦では、自分の猫を6匹から選べます。大きい画面は使いません。
`npm run dev` のあと `http://localhost:8787/nekodamashi/` を開きます。公開先は `games.metacreative.space/nekodamashi` です。

| ファイル（`hako/js/`） | 役割 |
| --- | --- |
| `theme.js` | 名前、ことば、ネコの色。変えるときはここと、2つの HTML の `<title>` |
| `rules.js` | 1本分のルール |
| `match.js` | 部屋の進行と、だれに何を見せるか。Cloudflare の部屋（`cloudflare/hako-room.js`）とCPU対戦の両方が使う |
| `local.js`・`cpu.js`・`odds.js` | CPU対戦 |
| `play.js`・`art.js`・`sound.js` | 画面、絵、音 |

## なまえのない荷物（形を声で伝える協力ゲーム、試作）

名前のない形を声だけで伝え合い、90秒の配達を5回くり返して、どれだけ伸びるかを楽しむゲームです。2〜9人で、親機（iPadやPC）を囲んで遊びます。ルールの理由は `docs/decisions.md` の ADR-024 にあります。

- スマホの上に伝票の形、下に自分の棚。伝票の形はいつもほかの人の棚にあるので、声で伝える。頼まれた形が棚にあれば、頼んだ人の名前へはじいて送る（形、名前の順に押してもよい）
- 始める前に「見える回から」「声だけ」「見える回だけ」を選ぶ。見える回（60秒）では、仲間がほしい形が全員のスマホに見え、各自で送る。長さは `game.js` の `TIME` で変えられる。そのあとの5回は声だけ
- 伝票を配る人は、始める前と作戦会議で、親機の名前を押して変えられる
- 形か宛先がちがうと1個減り、2秒押せない。25秒伝わらない伝票は、後まわしにできる
- あいだに1分の作戦会議。スマホの画面を見せる以外は、何をしてもよい

`npm run dev` のあと `http://localhost:8787/nimotsu/` を開きます。`/nimotsu/solo.html` は、仲間の声を吹き出しで代用した、ひとりで触れるのぞき見版です（2・4・9人を切り替えられます）。

| ファイル（`nimotsu/js/`） | 役割 |
|---|---|
| `game.js` | ルール。Cloudflare の部屋（`cloudflare/nimotsu-room.js`）と、のぞき見版の両方が使う |
| `shapes.js` | 形の一覧。候補は `node nimotsu/tools/shapes.mjs` で作れる |
| `host.js` / `player.js` / `clock.js` | 親機 / スマホの画面 / 残り時間 |
| `flick.js` | 形を名前へはじく動き |
| `local-room.js` / `sound.js` | のぞき見版の部屋 / 効果音 |
