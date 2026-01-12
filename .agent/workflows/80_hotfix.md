---
description: 緊急の修正（ホットフィックス）
---
1. **Load Context**: `.agent/agents/coder.md` と `.agent/rules.md` を読み込む。
2. **Analysis**: 修正対象のファイルとエラー内容（または微修正の要望）を特定する。
3. **Execution**: **ドキュメント更新をスキップし**、`src/` を直接修正する。
4. **Validation**: 修正が動作することを確認する（最小限のテスト）。
5. **Post-Report**: **事後報告として**、修正内容を `docs/decisions.md` の末尾に「Hotfix」として簡潔に追記する。
