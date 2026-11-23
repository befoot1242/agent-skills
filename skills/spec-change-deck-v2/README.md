# spec-change-deck-v2

Webアプリの仕様変更説明資料（現状の課題 → 対応案 → AS-IS/TO-BE）を、27種類のレイアウトから選んで .pptx で生成するエージェント用スキル。生成後の検証やサムネイル確認まで行う v2 です。

## 構成
```
spec-change-deck-v2/
├─ SKILL.md              # 手順本体（ヒアリング→章立て短中長→テーマ→生成→確認）
├─ scripts/deck-kit.js   # スライド部品（pptxgenjs）。保存時にテーマ色を書き込み
├─ vendor/anthropic-pptx/ # 検証・抽出・サムネイル等のスクリプト（Apache-2.0）
└─ examples/
   ├─ theme.json         # テーマ指定の例
   └─ build-sample.js    # 生成スクリプトの見本
```

## 必要なもの
- Node.js 18+、`npm install pptxgenjs`
- 確認用（任意）：Python 3 + `pip install python-pptx defusedxml lxml pillow`、LibreOffice、Poppler（`pdftoppm`）

## 置き場所
- **Claude Code**：プロジェクトの `.claude/skills/spec-change-deck-v2/`、または個人用 `~/.claude/skills/spec-change-deck-v2/` にフォルダごと置く。
- **SKILL.md 形式に対応した他のエージェント**：各ツールのスキル用フォルダに置く。
- **スキル機能が無いエージェント**（Copilot、Codex 等）：`AGENTS.md` や `.github/copilot-instructions.md` に「仕様変更説明資料を作るときは spec-change-deck-v2/SKILL.md に従う」と1行書き、フォルダをリポジトリに置く。

## 動作確認
```bash
cd spec-change-deck-v2
npm install pptxgenjs
node examples/build-sample.js
python3 vendor/anthropic-pptx/scripts/office/validate.py sample.pptx
```

生成した資料は `vendor/anthropic-pptx/scripts/slide_text.py` で文言を抽出し、`vendor/anthropic-pptx/scripts/thumbnail.py` でサムネイルを作成して確認できます。詳しい手順は [SKILL.md](SKILL.md) を参照してください。

## クレジット
`vendor/anthropic-pptx/` は https://github.com/anthropics/skills の pptx スキル（Apache License 2.0）のスクリプトを同梱しています。
