# bug-report-deck

アプリケーションのバグ説明資料（事象 → 原因 → 真因 → 横展開観点 → 横展開結果 → 再発防止）を .pptx で生成するエージェント用スキル。リポジトリがあれば横展開調査も行う。

## 構成
```
bug-report-deck/
├─ SKILL.md                     # 手順本体（ヒアリング→章立て→横展開調査→生成→確認）
├─ references/bug-samples.md    # 記載例5件と横展開観点
├─ scripts/
│  ├─ deck-kit.js              # スライド部品
│  └─ build_from_spec.js       # spec.json から定型資料を生成
├─ vendor/anthropic-pptx/       # 検証・抽出・サムネイル等のスクリプト（Apache-2.0）
└─ examples/
   ├─ build-sample.js          # 生成スクリプトの見本
   ├─ theme.json               # テーマ指定の例
   └─ specs/                   # 5件の spec.json 見本
```

## 必要なもの
- Node.js 18+、`npm install pptxgenjs`
- 確認用（任意）：Python 3 と `pip install python-pptx defusedxml lxml pillow`、LibreOffice、Poppler（`pdftoppm`）

## 置き場所
- **Claude Code**：プロジェクトの `.claude/skills/bug-report-deck/`、または個人用 `~/.claude/skills/bug-report-deck/` にフォルダごと置く。
- **SKILL.md 形式に対応した他のエージェント**：各ツールのスキル用フォルダに置く。
- **スキル機能が無いエージェント**：`AGENTS.md` や `.github/copilot-instructions.md` に「バグ説明資料を作るときは bug-report-deck/SKILL.md に従う」と記載し、フォルダをリポジトリに置く。

## 動作確認
```bash
cd bug-report-deck
npm install pptxgenjs
node examples/build-sample.js
node scripts/build_from_spec.js examples/specs/02_lock.json 02_lock.pptx
python3 vendor/anthropic-pptx/scripts/office/validate.py 02_lock.pptx
```

`examples/build-sample.js` は `sample.pptx` を、`build_from_spec.js` の例は指定した出力名の `.pptx` を生成します。出力先を変えたい場合は、生成コマンドの最後の引数を変更してください。

## クレジット
`vendor/anthropic-pptx/` は https://github.com/anthropics/skills の pptx スキル（Apache License 2.0）を改変せずに同梱しています。
