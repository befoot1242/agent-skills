# evidence-report 設定ファイル

`evidence.config.json` は出力先フォルダの相対パスで、設定項目は次のとおり。

| キー | 必須 | 内容 |
|---|---|---|
| `title` | ○ | レポートのタイトル |
| `lead` |  | 冒頭の調査目的・リード文 |
| `retrieved` |  | 調査・保存日 |
| `question` |  | 調査事項。調査対象への問いを1文で書く（回答パネルに表示） |
| `answer` | ○ | 調査事項への回答。問いに言い切りで答える1〜2文（旧 `conclusion` も可） |
| `basis` | ○ | 回答を支えるルール番号の配列。1件以上。回答パネルから各ルールへリンクされる |
| `findings` |  | 調査で確認できた事実。文字列配列、または `{title, body, rules}` 配列。`rules` は事実を支えるルール番号 |
| `limits` |  | 調査範囲・制約 |
| `links` |  | ルール集や調査記録へのリンク配列 |
| `levels` |  | 区分と説明・色 |
| `sources` |  | URL前方一致と表示名 |
| `capture` |  | 幅・テーマ・待機時間・本文セレクタ |
| `rules` | ○ | ルール配列 |
| `slug` |  | ファイル名の接頭辞。既定 `evidence-report` |
| `output.report` |  | 出力HTML名。既定 `<slug>-report.html`。画像埋め込みの単一HTMLが1つだけ生成される |

## rules[]

```json
{
  "no": "A-1",
  "level": "推奨",
  "title": "ルール本文",
  "summary": "補足説明",
  "evidence": [
    {
      "id": "A-1-a",
      "url": "https://example.com/official",
      "anchor": "heading-id",
      "from": "highlight",
      "contentSelector": ".vp-doc, article, main",
      "highlights": [
        { "phrase": "公式の文一字一句", "note": "日本語の根拠説明" }
      ]
    }
  ]
}
```

- `no` はルール番号
- `level` は `levels[].name` に合わせる
- `evidence[].id` は全体で一意
- `anchor` は見出しID。省略するとページ全体から検索する
- `from: "highlight"` は見出しを除いて根拠ブロックから撮る
- `phrase` はページ本文に一字一句存在する原文
- `note` は吹き出しに表示する日本語説明
