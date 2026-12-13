# 設定ファイル（evidence.config.json / .mjs）の書き方

案件ごとに書くのはこのファイルだけ。HTML・CSS・JS はテンプレートにあり、手で書かない。

- `.json`：そのまま読み込む。
- `.mjs`：`export default { ... }`。URL を定数にしたい、既存の `rules.mjs` を import したいときに使う。

出力（captures.json、img/、2つの HTML）は、設定ファイルと同じフォルダに書き出される。

## トップレベル

| キー | 必須 | 内容 |
| --- | --- | --- |
| `title` | ○ | 資料のタイトル。HTML の見出しは「`title` ルール単位」「`title` ドキュメント単位」になる |
| `slug` | | 出力ファイル名の接頭辞。既定 `evidence` → `evidence-rules-evidence.html` / `evidence-pages-evidence.html` |
| `output` | | `{ "rules": "...html", "pages": "...html" }` でファイル名を直接指定 |
| `leadRules` / `leadPages` | | 各資料のリード文。省略時は定型文 |
| `sources` | | `[{ "match": "URLの前方一致", "name": "表示名" }]`。省略時はホスト名を表示 |
| `levels` | | 区分の定義 `[{ "name", "desc", "color" }]`。`desc` があると基本思想パネルに凡例が出る。`color` 省略時、`必須`/`must` で始まれば赤、`推奨`/`should`/`rec` は緑、それ以外は黄土色 |
| `principles` | | 基本思想。文字列か `{ "title", "body" }` の配列 |
| `principlesTitle` | | 基本思想パネルの見出し。既定「基本思想」 |
| `links` | | 調査の記録に足す行 `[{ "label", "href", "text", "note" }]`（ルール集の md や README へのリンク） |
| `reproduce` | | 再現手順の文。省略時は定型文 |
| `footer` | | フッターの文 |
| `palette` | | ドキュメント単位の資料でルールに割り当てる色の配列 |
| `capturesFile` / `imgDir` | | 既定 `captures.json` / `img` |
| `capture` | | 撮影の設定（下表） |
| `rules` | ○ | ルールの配列（下記） |

### capture

| キー | 既定 | 内容 |
| --- | --- | --- |
| `width` | 1280 | 画面の幅 |
| `scale` | 2 | 拡大図の解像度倍率（ページ全体図は常に 1 倍の JPEG） |
| `theme` | `light` | `prefers-color-scheme`。`null` で指定しない |
| `localStorage` | `{}` | 読み込み前に設定する値。サイト独自のテーマ切替を固定する（VitePress: `{"vitepress-theme-appearance":"light"}`） |
| `waitMs` | 1500 | 読み込み後の待ち時間 |
| `contentSelector` | `.vp-doc, article, main, body` | 本文領域。カンマ区切りで優先順。`anchor` なしの根拠で探す範囲に使う（例 `.vp-doc, article, main`） |
| `versionPattern` | `^v\d+(\.[\dx]+)*$` | ヘッダーのナビにある版表示（`v4.x` など）を拾う正規表現 |

## rules[]

```json
{
  "no": "A-1",
  "level": "必須",
  "title": "1文で言い切るルール",
  "summary": "補足説明（任意）",
  "evidence": [
    {
      "id": "A-1-a",
      "url": "https://example.com/guide/page.html",
      "anchor": "heading-id",
      "from": "highlight",
      "contentSelector": ".doc-body",
      "highlights": [
        { "phrase": "公式の文そのまま（20語以内目安）", "note": "何の根拠か（日本語）" }
      ]
    }
  ]
}
```

| キー | 内容 |
| --- | --- |
| `no` | ルール番号。ページ内リンク `#rule-<no>` に使う |
| `level` | 区分名。`levels[].name` と一致させる |
| `evidence[].id` | 全体で一意。画像ファイル名 `img/<id>.png` になる。慣例は `<no>-a`, `<no>-b` |
| `evidence[].url` | ページの URL（`#` なし） |
| `evidence[].anchor` | 見出しの id。その見出しから、同じ階層以上の次の見出しまでを「節」として文を探す。省略するとページ本文全体から探し、見出しは撮らない |
| `evidence[].from` | `"highlight"` で、見出しではなく最初の根拠ブロックから撮る（見出しが遠く図が縦長になるとき） |
| `evidence[].contentSelector` | この根拠だけ本文領域を変える |
| `highlights[].phrase` | 節の本文に**一字一句そのまま**含まれる文字列。空白の連続は1つにまとめて照合。太字・コードをまたいでもよい |
| `highlights[].note` | 吹き出しに出す説明。「〜するべき」「〜であることの根拠」「コード例：〜」などにそろえる |

## captures.json（生成物・手で編集しない）

撮影日時、ページごとの全体図ファイル、根拠ごとの切り抜き範囲と文の位置（画像に対する割合）を記録する。大きいので普段は読まない。
