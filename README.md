# 電気椅子ゲーム

12脚のイスのうち1脚に電流が流れています。避けて座れば、番号がそのまま得点。
2人がスマホで対戦します。遊び方は2つあります。

- **対戦モード**：スマホ2台だけで遊びます。親機はいりません。片方が部屋をつくり、相手がQRコードを読み取って、2人とも「準備OK」を押すと始まります
- **パーティーモード**：iPadやPCを親機にして、観客も一緒に楽しみます

土台は [party-box-framework](https://github.com/tamkai/party-box-framework) です。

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
| `connection.js` | 部屋への接続と自動再接続 |
| `local-game.js` | ひとり用のルールとCPU。`game/engine.py` と同じルールなので、変えるときは両方直す |

- 重い端末では画質を自動で下げます。URLに `?quality=0`〜`2` を付けると固定できます。
- 3Dが使えない端末では、スマホに番号ボタンが出てそのまま遊べます。

## テスト

    pip install pytest
    python -m pytest
