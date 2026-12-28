# 同梱しているライブラリ

外部のCDNが落ちていても遊べるように、使うものだけを同梱しています。

- `three.js`：three.js 0.187.0（MIT、© three.js authors）。`tools/vendor/three-entry.js` に書いた部品だけを1つにまとめたもの
- `qrcode.js`：qrcode-generator 2.0.4（MIT、© Kazuhiko Arase）

## three.js を更新する

作業用の空フォルダに `tools/vendor/three-entry.js` をコピーし、そこで次を実行します。

    npm i three esbuild
    npx esbuild three-entry.js --bundle --format=esm --minify --legal-comments=inline --outfile=<このリポジトリ>/static/js/vendor/three.js
