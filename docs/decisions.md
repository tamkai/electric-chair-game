# Architecture Decision Records

## ADR-001: ゲームエンジン設計
Status: Accepted

### Context
電気イスゲームは複雑な状態遷移を持つ2人用ターン制ゲーム。
既存の `party-box` フレームワークのサンプル（早押しクイズ）を参考に設計する。

### Decision
以下の Phase（ゲームフェーズ）を定義する：

```
LOBBY → SETTING → TURN_DECIDE → DEFENSE_SELECT → ATTACK_SELECT → RESULT → (繰り返し or GAME_OVER)
```

| Phase | 説明 |
|-------|------|
| LOBBY | プレイヤー参加待ち |
| SETTING | ホストがタイマー設定 |
| TURN_DECIDE | 先攻/後攻決定演出 |
| DEFENSE_SELECT | 守備側が電流を仕掛ける椅子を選択 |
| ATTACK_SELECT | 攻撃側が座る椅子を選択 |
| RESULT | 結果発表（成功/失敗演出） |
| GAME_OVER | 勝敗決定、最終結果表示 |

### Consequences
- 明確なフェーズ管理で状態遷移が追いやすい
- 各フェーズで必要なUIを切り替えやすい
- party-boxの `Phase` enum を拡張して使用

---

## ADR-002: ゲーム状態モデル
Status: Accepted

### Context
ゲームの状態を効率的に管理し、クライアントに必要な情報だけを送信する必要がある。

### Decision
`ElectricChairState` モデルを定義：

```python
class ElectricChairState(BaseModel):
    # 椅子の状態
    chairs: List[Chair]  # 1-12の椅子、removed: bool

    # プレイヤー情報
    player1_id: str
    player2_id: str
    player1_name: str
    player2_name: str
    player1_score: int = 0
    player2_score: int = 0
    player1_shocks: int = 0  # 電流被弾回数
    player2_shocks: int = 0

    # ターン管理
    round_number: int = 1
    attacker_id: str  # 今回の攻撃側
    defender_id: str  # 今回の守備側
    first_attacker_id: str  # 先攻プレイヤー

    # 選択状態
    trapped_chair: Optional[int] = None  # 電流を仕掛けた椅子（守備側のみ知る）
    selected_chair: Optional[int] = None  # 座った椅子

    # 結果
    last_result: Optional[str] = None  # "success" or "shock"
    winner_id: Optional[str] = None
    win_reason: Optional[str] = None

    # 設定
    defense_time: int = 60  # 守備側の制限時間（秒）
    attack_time: int = 120  # 攻撃側の制限時間（秒）
```

### Consequences
- 明確な状態管理
- `trapped_chair` は守備側とホストのみに送信（攻撃側には隠す）
- 勝利判定ロジックで `winner_id` と `win_reason` を設定

---

## ADR-003: UIコンポーネント設計
Status: Accepted

### Context
ホスト画面とプレイヤー画面で共通部分と異なる部分がある。

### Decision
#### ホスト画面 (host.html)
- 円形配置の椅子表示（SVG or CSS Grid）
- 両プレイヤーのスコアボード
- タイマー表示
- 演出エリア（先攻/後攻決定、成功/失敗）

#### プレイヤー画面 (player.html)
- グリッド配置の椅子選択ボタン（3x4）
- 自分の役割表示（攻撃/守備）
- タイマー表示
- 選択確定ボタン

#### 共通
- Alpine.js でリアクティブUI
- Tailwind CSS でスタイリング
- Web Audio API で効果音

### Consequences
- ホスト画面は「見せる」に特化
- プレイヤー画面は「操作する」に特化
- 効果音はブラウザの制約（自動再生禁止）に注意

---

## ADR-004: 演出実装方針
Status: Accepted

### Context
派手な演出で盛り上がるゲーム体験を提供したい。

### Decision
#### 先攻/後攻決定演出
- ルーレット風アニメーション
- 2人の名前が交互に点滅 → 最終的に1人に決定

#### 成功演出
- 椅子が光る
- 紙吹雪エフェクト（CSS animation）
- 「セーフ！」効果音

#### 失敗演出
- 画面全体が黄色く点滅（電流イメージ）
- 椅子が振動アニメーション
- 「ビリビリ」効果音

#### 勝利演出
- 勝者の名前を大きく表示
- 花火エフェクト

### Consequences
- CSSアニメーションで軽量に実装
- 効果音ファイルは `static/sounds/` に配置
- 演出は派手だが、長すぎない（3秒以内）

---

## ADR-005: タイマー実装
Status: Accepted

### Context
制限時間内に選択しなかった場合の処理が必要。

### Decision
- サーバー側でタイマー管理（信頼性のため）
- クライアントは表示用に同期
- 時間切れ時はサーバーがランダムで椅子を選択
- タイマーはゲーム開始時にホストが設定可能

### Consequences
- サーバー主導で公平性を担保
- ネットワーク遅延による多少のズレは許容

---

## ADR-006: 画面を3D（three.js）で作り直す
Status: Proposed（ADR-003 の画面構成と ADR-004 のCSS演出を置き換える）

### Context
1年ぶりの刷新。3Dで没入感を出しながら、誰でも迷わず遊べるようにしたい。

### Decision
- 見た目はロゴの世界（夜の紺、ネオンの管のイス、輪の頭のキャラクター）をそのまま立体にする
- 3Dモデルのファイルは使わず、すべてコードで形を作る。読み込みが軽く、色や大きさを後から変えやすい
- ホストとスマホで同じ舞台を使う。座る側が迷っている様子は、全員の画面でキャラクターが歩いて見える
- スマホの操作は「イスをタップ → 大きいボタンで決定」に統一する。3Dは押し間違えやすいため、タップ即決定はやめた
- 感電の回数、40点までの進み、番だけを常に出す。回ごとの表は勝負がついてから見せる（段階的開示）
- Alpine.js、Tailwind、外部CDNのスクリプトは使わない

### Consequences
- リポジトリは分けない。サーバーのルールと通信はそのまま使える
- `connection.js` と画面の部品は、見た目が固まったら party-box-framework に移す候補
- ひとり用はルールをJavaScript（いまは `rules.js`）でも持つため、変更時は2か所を直す必要がある

---

## ADR-007: 親機ありと親機なしの両方に対応する
Status: Proposed

### Context
iPadやPCを親機にする遊び方は観客が楽しめ、スマホ2台だけの遊び方はすぐ始められる。どちらも残したい。

### Decision
- 入口での呼び名は「パーティーモード」（親機あり）と「対戦モード」（スマホ同士）
- 部屋の種類は分けない。親機（`/host/部屋`）が開いているかどうかだけで画面を切り替える
- 親機がないときは、開いたらすぐ部屋に入れてQRコードを出す。名前は相手が来てから入れる（なくてもよい）。先に名前を聞くと、どう相手とつながるのか分からず迷うため
- 親機がないときは、2人とも「準備OK」（`READY`）を押すと始まる。再戦も同じ
- 親機があるときは、これまでどおり親機だけが開始できる
- 3人目以降は参加できず、観戦になる。仕掛けた場所は結果が出るまで本人の端末にしか送らない

### Consequences
- 途中で親機を開けば観客に見せられ、親機を閉じてもスマホだけで続けられる

---

## ADR-008: Cloudflare でも動くようにする
Status: Proposed

### Context
Render の無料版は使わないと止まり、URLも分かりにくい。`games.metacreative.space/denki-isu` に置きたい。有料プランは使わない。

### Decision
- 部屋1つを Durable Object 1つにする。全員が同じ場所につながるので、状態の食い違いが起きない
- サーバーは JavaScript で書く。Python も動くが、使っていない部屋が眠るたびに起動し直すため待ち時間が長く（FastAPI 入りで約1秒）、無料プランのCPU制限（1回10ミリ秒）にも余裕がない。ルールはひとり用に JavaScript 版がすでにあったので `rules.js` に切り出して共用する
- 操作がない間は部屋を眠らせる（WebSocket Hibernation）。状態は変わるたびに保存し、接続中の人は毎回数え直す
- 最後の操作から24時間たち、誰もいない部屋は消す
- 画面のファイルは相対パスで参照し、Render の直下でも `/denki-isu` の下でも同じものを使う
- 開始と時間の設定は親機だけ、進行とリセットは親機と対戦者だけができる（Render 版は誰でも送れる）

### 無料枠の見積もり（2026-12-29 時点の公式の値。アカウント全体で共有）
1試合15分、操作150回とし、一度も眠らない場合で計算した。

| 枠（1日） | 上限 | 1試合 | 試合数の目安 |
|---|---|---|---|
| 稼働時間 | 13,000 GB秒 | 約113 GB秒（128MB × 900秒） | 約115 |
| 書き込み | 100,000行 | 約150行 | 約660 |
| リクエスト | 100,000 | 約20（受信メッセージは20件で1回） | 約5,000 |

超えると課金ではなくエラーになり、日本時間の朝9時に戻る。

### Consequences
- Render 版を残す間は、ルールが `engine.py` と `rules.js` の2か所にある。Cloudflare に一本化すれば `rules.js` だけになる

---

## ADR-009: 2つ目のゲーム「欲ばりエレベーター」を同じリポジトリに置く
Status: Proposed

### Context
電気椅子ゲームの仕組みで、親機の演出が主役になる多人数のゲームを作りたい。

### Decision
- 同じリポジトリの `elevator/` に置き、同じ Worker で `/yokubari` として公開する。公開の設定を新しく作らずに済み、接続や3Dの部品をそのまま使える
- 部屋の接続と保存を `BaseRoom` に切り出し、ゲームごとのクラスはルールの受け渡しだけにする
- 「いちばん多い人だけ落ちる」ではなく「軽くなるまで多い人から落ちる」にする。1人落ちて必ず助かるルールでは、最多さえ避ければよく、制限の意味がなくなるため
- 落ちたら本数ぶん減点。3〜8人の試算（ばらつきのある打ち手で各2万回）では、公平な取り分の前後1本がいちばん得で、大きく欲ばると損になった。だれかが落ちる回は6〜8割
- 発表の進行は親機が握る。スマホには親機の演出が終わるまで結果を送らず、得点も入れない
- キャラクターに能力差はつけない。まずは10秒で説明できることを優先する

### Consequences
- 親機がないと進まない。発表中に親機が閉じたときは、上限時間（75秒）でスマホから先へ進められる
- リポジトリ名と中身が合わなくなる。ゲームが増えたら名前を変えるか、分けるかを決める
