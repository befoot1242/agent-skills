# spec-change-deck

Webアプリの仕様変更説明資料（現状の課題 → 対応案 → AS-IS/TO-BE）を、27種類のレイアウトから選んで .pptx で生成するエージェント用スキル。

## 構成
```
spec-change-deck/
├─ SKILL.md              # 手順本体（ヒアリング→章立て短中長→テーマ→生成→確認）
├─ scripts/deck-kit.js   # スライド部品（pptxgenjs）。保存時にテーマ色書き込み・ZIP整形
├─ vendor/anthropic-pptx/ # Anthropic公式pptxスキルのスクリプト（Apache-2.0, 検証・抽出・サムネイル等）
└─ examples/
   ├─ theme.json         # テーマ指定の例
   └─ build-sample.js    # 生成スクリプトの見本（node examples/build-sample.js）
```

## 必要なもの
- Node.js 18+、`npm install pptxgenjs`
- 確認用：Python3 + `pip install python-pptx defusedxml lxml pillow`、LibreOffice、Poppler（pdftoppm）

## 置き場所
- **Claude Code**：プロジェクトの `.claude/skills/spec-change-deck/`、または個人用 `~/.claude/skills/spec-change-deck/` にフォルダごと置く。
- **SKILL.md 形式に対応した他のエージェント**：各ツールのスキル用フォルダに置く。
- **スキル機能が無いエージェント**（Copilot、Codex 等）：`AGENTS.md` や `.github/copilot-instructions.md` に「仕様変更説明資料を作るときは spec-change-deck/SKILL.md に従う」と1行書き、フォルダをリポジトリに置く。

## 動作確認
```bash
cd spec-change-deck
npm install pptxgenjs
node examples/build-sample.js                                  # sample.pptx ができる
python3 vendor/anthropic-pptx/scripts/office/validate.py sample.pptx   # All validations PASSED!
```

## クレジット
`vendor/anthropic-pptx/` は https://github.com/anthropics/skills の pptx スキル（Apache License 2.0）を改変せずに同梱しています。
