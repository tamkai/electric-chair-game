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
