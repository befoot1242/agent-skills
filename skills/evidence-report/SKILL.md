---
name: evidence-report
description: 調査事項への回答を冒頭に明示し、その回答を支える公式ドキュメントの根拠を evidence-capture 型のキャプチャ枠・吹き出しで示す、画像埋め込み済みの単一HTMLレポート（1ファイル）を作成する。調査報告、技術ルールの根拠集、設計方針の根拠資料、公式情報の証跡資料を作るときに使う。
argument-hint: "調査対象・ルール・公式ドキュメント・出力先（省略可）"
---

# 調査結論付き根拠レポート（evidence-report）

調査事項への回答を最初に読み、その根拠である公式ドキュメントの該当箇所へ進める単一HTMLレポートを作る。生成物は画像を埋め込んだ **HTML 1ファイルだけ**で、これを開けばよい。

- 冒頭：調査事項（問い）→ 回答（言い切り）→ 回答の根拠（ルールへのリンク）。続けて確認できた事実、調査範囲、区分、保存日
- 本文：ルールごとに、公式ページのキャプチャと根拠文の枠・吹き出し
- ページ一覧：ドキュメントごとの全体キャプチャと、どのルールの根拠かを示す色枠
- 枠は根拠文の少し外側に描かれ、番号バッジ・見出しラベルは本文の文字に重ならない位置（左余白・帯の上）に出る
- 配色・表・帯・見出し・一覧は `evidence-html` の体裁を参考にする
- 根拠の位置と原文は `evidence-capture` の方式でブラウザから測定する

## 1. 対象を決める

確認する項目は次の通り。会話ですでに分かっている内容は聞き直さない。

- 調査対象、調査した範囲、対象外
- ルールまたは結論になった主張
- 根拠にしてよい公式ドキュメントの範囲
- 出力先（既定は `docs/evidence-report/`）
- 区分（既定は必須／推奨／チーム判断）

公式ドキュメント以外を根拠にする場合は、根拠ではなく補足資料として明記する。

## 2. 回答と根拠を書く

レポートの主役は「調査事項への回答」である。次の3点を必ず設定する。

- `question`：調査事項。調査対象への問いを1文で書く（例「〇〇は△△してよいか」）
- `answer`：回答。問いに対して言い切りで答える1〜2文。「〜と思われる」ではなく「〜である／〜不可」と書き、条件付きなら条件を文中に含める
- `basis`：回答を支えるルール番号の配列（1件以上）。回答パネルからそのルールのキャプチャへ直接リンクされる。basis のルールの根拠文だけで回答が成立することを確認する

`findings` は調査で確認できた事実。各事実にもそれを支える `rules`（ルール番号）を付け、根拠へ飛べるようにする。

- 推測と確認済み事実を混ぜない
- 実行検証・静的確認・公式文言の確認を区別する
- 回答がルールを直接支持しない場合は、間接的な根拠として扱わず「公式根拠なし」と回答に明記する
- 区分は公式の強さに合わせる
  - 必須：must / cannot / will break など
  - 推奨：should / recommended / best または一貫した公式コード例
  - チーム判断：公式が選択を委ねている

## 3. 根拠文を選ぶ

推測で文を選ばない。次のスクリプトで現在のページを確認する。

```bash
node <skill>/scripts/inspect.mjs headings <url>
node <skill>/scripts/inspect.mjs section <url> <anchor> [...]
node <skill>/scripts/inspect.mjs find <url> "<phrase>"
```

`phrase` は公式の文を一字一句、そのまま指定する。目安は20語以内とし、言い換えや要約を使わない。日本語の説明は `note` に書く。

## 4. 設定ファイルを書く

出力先に `evidence.config.json` を作る。`examples/sample.config.json` を写し、次を設定する。

```json
{
  "title": "調査レポート",
  "slug": "report",
  "lead": "調査の目的",
  "retrieved": "2026-12-28",
  "question": "調査対象への問いを1文で。",
  "answer": "問いへの回答を言い切りで。",
  "basis": ["A-1"],
  "findings": [
    { "title": "確認できた事実", "body": "調査で確認した内容。", "rules": ["A-1"] }
  ],
  "levels": [
    { "name": "必須", "desc": "公式が必須とする内容。", "color": "#c62828" },
    { "name": "推奨", "desc": "公式が推奨する内容。", "color": "#1565c0" }
  ],
  "rules": [
    {
      "no": "A-1",
      "level": "推奨",
      "title": "ルールを1文で言い切る",
      "summary": "補足。",
      "evidence": [
        {
          "id": "A-1-a",
          "url": "https://example.com/official/page",
          "anchor": "heading-id",
          "highlights": [
            { "phrase": "Official wording exactly.", "note": "この文が根拠である理由" }
          ]
        }
      ]
    }
  ]
}
```

項目の詳細は `references/config.md` を参照する。

- VitePress のサイトは `capture.localStorage["vitepress-theme-appearance"]` を `"light"` に固定する
- 見出しから根拠節までが長いときは、その根拠に `"from": "highlight"` を付ける
- URL の形式が別のときも、ページ内では元の文へテキストフラグメントでリンクする

## 5. 撮影・生成・検査

```bash
cd <出力先フォルダ>
node <skill>/scripts/capture.mjs evidence.config.json
node <skill>/scripts/build.mjs evidence.config.json
python3 <skill>/scripts/check.py evidence.config.json
```

`build.mjs` は画像を埋め込んだ単一HTML（既定 `<slug>-report.html`）を**1ファイルだけ**生成する。`captures.json` と `img/` は中間生成物で、納品物はこのHTMLのみ。

失敗した根拠だけ撮り直す場合：

```bash
node <skill>/scripts/capture.mjs evidence.config.json --only A-1-a,B-1-a
node <skill>/scripts/build.mjs evidence.config.json
```

`FAIL <id>: heading #x not found` の場合は見出しIDを `headings` で確認する。`phrase not found` の場合は `section` で現在の本文を確認し、原文どおりに直す。

チェックは次を確認する。

- 回答パネル（調査事項・回答・回答の根拠リンク）がある
- `basis` の各ルールへの飛び先が存在する
- ルール・根拠の表示数が設定と一致する
- すべての画像が `data:` で埋め込まれている（単一HTMLになっている）
- 内部アンカーに飛び先がある

目視確認が必要な場合は生成したHTMLをスクリーンショットし、枠が根拠文の文字に重なっていないこと、番号バッジ・見出しラベルが本文の文字を隠していないことを確認する。

## 6. 納品

納品物は生成した単一HTML 1ファイルのみ。どのファイルを開くか迷わせないため、追加のHTMLは作らない。

報告では、調査事項と回答を最初に書き、続けて回答の根拠にしたルール番号、ルール数、公式ページ数、キャプチャ数、生成したファイル、撮影できなかった根拠、区分上の注意点を短く伝える。
