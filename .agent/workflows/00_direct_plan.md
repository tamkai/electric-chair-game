---
description: 新しいタスクの開始または再計画
---
1. **Load Context**: `.agent/agents/director.md` と `.agent/rules.md` を読み込む。
2. **Analyze**: ユーザーのリクエストを読む。
3. **Document**: `docs/requirements.md` を更新する。**重要: チャットでの回答だけでは不十分です。必ず `write_to_file` などのツールを使用して、実際にテキストファイルとして保存してください。ファイル保存が完了するまで次に進んではいけません。**
4. **Optimize Team**: 要件に基づき、各エージェント（特にCoderとQA）に求められる専門スキルを特定する。現在の定義と比較し、より適切なペルソナ（例: "Reactエキスパート"）への変更案があればユーザーに提案する。
5. **Plan**: アーキテクチャの決定事項を `docs/decisions.md` に作成/更新する。
6. **Delegate**: 次のステップを Researcher または Coder に割り当てる。
