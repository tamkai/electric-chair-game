# party-box フレームワーク調査結果

## 概要
party-box は FastAPI + WebSocket ベースのパーティーゲームフレームワーク。
ホスト/プレイヤー分離型のリアルタイムゲームを簡単に構築できる。

## 主要コンポーネント

### BaseGameEngine (継承して使う)
```python
class BaseGameEngine(ABC):
    name: str
    min_players: int
    max_players: int

    # 必須実装
    def setup(self, room: Room) -> None  # ゲーム開始時の初期化
    def process_message(self, room, client_id, msg_type, payload) -> bool  # メッセージ処理

    # オプション
    def on_player_join(self, room, player_id, name) -> bool
    def on_player_leave(self, room, player_id) -> bool
    def get_filtered_view(self, room, viewer_id) -> dict  # 情報フィルタリング
```

### Phase (enum)
標準フェーズ: `LOBBY`, `INSTRUCTION`, `ANSWERING`, `JUDGING`, `RESULT`
→ カスタムフェーズも文字列で自由に設定可能

### Room
- `room_id`: ルームID
- `phase`: 現在のフェーズ
- `players`: Dict[str, Player]
- `config`: Dict[str, Any] - 設定値
- `game_state`: Any - ゲーム固有の状態（Pydantic ModelをセットするとJSONシリアライズされる）

### Player
- `player_id`: プレイヤーID
- `name`: 表示名
- `score`: スコア
- `is_connected`: 接続状態
- `metadata`: Dict[str, Any] - ゲーム固有データ

## メッセージフロー

### 共通メッセージ (handle_common_message で処理)
- `JOIN`: プレイヤー参加 `{name: "..."}`
- `START_GAME`: ゲーム開始（setup()を呼ぶ）
- `RESET_GAME`: リセット
- `UPDATE_CONFIG`: 設定変更 `{key: "...", value: ...}`

### ゲーム固有メッセージ
- `process_message()` で処理
- `True` を返すと全クライアントにブロードキャスト

## テンプレート構造
- `base-host.html`: ホスト画面ベース（Alpine.js, WebSocket接続）
- `base-player.html`: プレイヤー画面ベース
- ゲーム固有の `host.html`, `player.html` で拡張

## 電気イスゲームへの適用

### カスタムフェーズ
```python
LOBBY → SETTING → TURN_DECIDE → DEFENSE_SELECT → ATTACK_SELECT → RESULT → GAME_OVER
```

### 必要なメッセージタイプ
- `UPDATE_CONFIG`: タイマー設定
- `SELECT_CHAIR`: 椅子選択 `{chair_number: int}`
- `CONFIRM_SELECTION`: 選択確定
- `NEXT_ROUND`: 次のラウンドへ
- `TIMEOUT`: タイムアウト（サーバーから）

### get_filtered_view での情報制御
- `trapped_chair`: 守備側とホストのみに送信
- プレイヤーには自分の役割に応じた情報のみ表示
