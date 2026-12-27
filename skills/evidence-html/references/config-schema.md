# 設定ファイル（config.json）の書き方

パスは設定ファイルの場所からの相対パス、または絶対パスで書く。実例は `examples/e2e-config.json`。

## トップレベル

| キー | 必須 | 内容 |
| --- | --- | --- |
| `title` | ○ | 根拠集のタイトル（HTMLの `<title>` と見出し） |
| `lead` |  | リード文（HTML可） |
| `retrieved` | ○ | 保存日（例 `"2026-12-07"`） |
| `srcRoot` |  | 原稿リポジトリを置いたフォルダ（`repos.*.dir` の基準） |
| `capsDir` |  | キャプチャ画像を置いたフォルダ |
| `css` |  | 別のCSSを使う場合のパス（省略時は `assets/style.css`） |
| `ruleColumnTitle` |  | ルール表の見出し（既定「ルール」） |
| `layerLabel` |  | `rules[].layer` のラベル（既定「適用範囲」） |
| `kinds` |  | 区分の定義。`{ "rec": {"label": "推奨", "class": "rec"} }`。`class` は `rec`（青）/`must`（赤）/`opt`（紫） |
| `repos` |  | 原稿リポジトリ。`{ "key": {"name": "owner/repo", "branch": "main", "commit": "<40桁>", "dir": "srcRoot からのフォルダ名"} }` |
| `rules` | ○ | ルールの配列（下記） |
| `pages` | ○ | 保存ページの配列（下記）。並び順がHTML内の順になる |
| `notes` |  | 「保存方法について」の箇条書き（HTML可） |

## rules[]

```json
{ "id": "E1", "kind": "rec", "layer": "pages/", "text": "画面の操作とロケータは Page Object にまとめる" }
```

## pages[]（type: "markdown"）

公式リポジトリの原稿から HTML を生成する。

```json
{
  "key": "playwright-auth",                 // ページの識別子（英数字とハイフン）
  "type": "markdown",
  "repo": "playwright",                     // repos のキー
  "file": "docs/src/auth.md",               // リポジトリ内のパス
  "title": "Playwright: Authentication",    // 省略時は front matter の title
  "org": "Microsoft（Playwright 公式）",     // 発行元
  "url": "https://playwright.dev/docs/auth",// 公式サイトの元ページ
  "preprocess": { ... },                    // 原稿の前処理（下記）
  "links": { ... },                         // 相対リンクの変換（下記）
  "shots": ["04_pw_auth_basic.jpg"],        // 末尾に付ける公式サイトのキャプチャ（任意）
  "marks": [ ... ]                          // 根拠の印（下記）
}
```

### marks[]

```json
{ "line": 40, "type": "p", "rules": ["E8"],
  "note": "setup project で一度だけ認証するのが推奨であることの根拠",
  "phrases": ["<strong>recommended</strong>"] }
{ "line": 87, "type": "code", "rules": ["E8"],
  "note": "コード例：setup project の設定", "codeMatch": "testMatch|storageState:" }
```

- `line`：原稿の行番号（1始まり）。その行を含むブロックに印が付く。
- `type`：`p`（段落・既定）/ `list` / `olist` / `quote` / `code`
- `rules`：複数指定可（1つのブロックが複数ルールの根拠になる場合）
- `phrases`：ブロック内で黄色マーカーにする語句。**描画後HTMLの文字列**で書く。
- `codeMatch`：コードブロック内で網掛けにする行の正規表現（文字列）。

### preprocess（すべて任意。行数は保たれる）

| キー | 内容 |
| --- | --- |
| `frontMatter` | `false` で front matter を残す（既定は除去） |
| `langsSections` | Playwright 形式の `* langs: a, b` 行で、指定言語（例 `"js"`）を含まない節を除く |
| `removeLines` | 除去する行の正規表現の配列（例 `["^\\* since:"]`） |
| `stripJsxTags` | 除去する JSX タグ名（例 `["Tabs", "TabItem"]`。中身は残る） |
| `keepFenceLangs` | 残すコードブロックの言語（これ以外は除去。言語なしは `""`） |
| `dropFenceLangs` | 除去するコードブロックの言語 |
| `dropFenceInfo` | info 文字列がこの正規表現に一致するコードブロックを除去（例 `"tab=js-library"`） |
| `replace` | `[[正規表現, 置換後], ...]`（例：`[`method: X`]` を `` `X` `` に） |

### links（相対リンクの変換）

| キー | 内容 |
| --- | --- |
| `base` | 相対リンクの基準URL（既定は `url`） |
| `prefixMap` | 先頭の置換（例 `{"/api/": "/docs/api/"}`） |
| `stripSuffix` | 末尾から取り除く文字列（例 `["-js.md", ".md"]`） |
| `replaceSuffixWith` | 取り除いた後に付ける文字列（例 `".html"`） |

ページ内リンク（`#xxx`）は自動で `#<key>--xxx` に変換される。

## pages[]（type: "shots"）

本文を複製せず、キャプチャに根拠箇所の赤枠を重ねる。

```json
{
  "key": "fowler-pageobject", "type": "shots",
  "title": "Martin Fowler: PageObject（2013-09-10）",
  "org": "Martin Fowler（Thoughtworks）",
  "url": "https://martinfowler.com/bliki/PageObject.html",
  "why": "記事本文は著作物のため複製せず、キャプチャに枠を重ねて保存しています。",
  "shots": [
    { "img": "13_fowler_notes.jpg", "cap": "注1〜3",
      "boxes": [ { "box": [6, 376, 530, 490], "rules": ["E6"], "note": "注2：…の根拠", "top": false } ] }
  ]
}
```

- `box`：画像上のピクセル座標 `[x0, y0, x1, y1]`（画像の実寸で指定。表示倍率は自動で合わせる）
- `top: true`：ラベルを枠の下側に出す（枠が画像の上端に近く、ラベルが切れるとき）
