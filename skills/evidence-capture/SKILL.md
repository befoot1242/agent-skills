---
name: evidence-capture
description: 技術ルール・設計方針の「根拠資料」を、公式ドキュメントの実ページを自動撮影して作る。ヘッドレス Edge/Chrome で公式ページを開き、根拠の文を一字一句で検索して位置を測り、キャプチャ上に枠と吹き出しを重ねた HTML を2種類（ルール単位／ドキュメント単位）生成する。HTML はテンプレート化済みで、案件ごとに書くのは設定ファイル（JSON）1つだけ。「ルールの根拠をキャプチャで示して」「公式のどこに書いてあるか証跡を残して」「Pinia の evidence のような根拠資料を作って」「ルール集の出典をスクショ付きで」など、ルールや方針の出典を公式ページの画像で示したいときに使う。公式の文言が変わったときの撮り直し・資料の更新にも使う。
---

# 根拠資料（evidence-capture）

ルールごとに「公式ページのどの文が根拠か」を、撮影したキャプチャ上の枠と吹き出しで示す資料を作る。

- **ルール単位の資料**：ルールごとに、根拠の節を拡大したキャプチャと説明の吹き出し
- **ドキュメント単位の資料**：公式ページごとに全体のキャプチャ1枚。どこがどのルールの根拠かを色分けの枠で示す

## 生成コストを抑える方針（必ず守る）

- **HTML・CSS・JS は書かない・読まない。** 見た目はすべて `templates/` にあり、`build.mjs` が設定と撮影結果の JSON を差し込むだけ。案件ごとに書くのは `evidence.config.json` だけ。
- **captures.json と画像を読まない。** 大きい。問題はスクリプトのメッセージ（`FAIL <id>: phrase not found ...`）と `check.mjs` の結果で判断する。目視確認は `check.mjs --shots` の画像だけ Read する。
- 撮り直しは `--only <id,...>` で失敗した分だけにする。
- テンプレートを直すのは、ユーザーが見た目の変更を求めたときだけ。

## 同梱ファイル

`<skill>` はこの SKILL.md のあるフォルダ（このプロジェクトでは `.claude/skills/evidence-capture`）。スクリプトはどこからでも `node <skill>/scripts/xxx.mjs` で実行できる。npm パッケージ不要（Node 22 以上、Edge か Chrome が必要）。

| ファイル | 役割 |
| --- | --- |
| `scripts/inspect.mjs` | 根拠の文を選ぶための補助。見出し一覧・節の本文・文がどの見出しの下かを表示 |
| `scripts/capture.mjs` | 撮影と、文の位置の計測。`captures.json` と `img/` を書く |
| `scripts/build.mjs` | テンプレートにデータを差し込み、2つの HTML を書く。`--inline` で画像を埋め込んだ単体ファイルにする |
| `scripts/check.mjs` | 生成した HTML をヘッドレスで開いて検査（描画・画像切れ・吹き出し数・ページ内リンク）。`--shots <dir>` で確認用画像 |
| `scripts/cdp.mjs` / `config.mjs` | ブラウザ操作と設定の読み込み（変えない） |
| `templates/` | `rules.html`・`pages.html`・`base.css`・`common.js`。HTML の雛形 |
| `references/config.md` | 設定ファイルの全項目 |
| `examples/sample.config.json` | 実例（Pinia と MDN の2ルール。VitePress と一般サイトの両方で動作確認済み） |

## 手順

### 1. 何を作るかを決める

ユーザーに確認する（会話で分かっていれば聞かない）：

- 対象のルール（既存のルール集 md があればそれ）と、根拠にしてよい出典の範囲
- 出力先フォルダ（既定：プロジェクトの `docs/evidence/`）
- 区分（既定：必須／推奨／チーム判断）

### 2. ルールと根拠の文を決める

- **根拠は公式ドキュメントに限る。** 個人ブログや記事は根拠にしない。
- **区分は公式の書き方で決める。**
  - 必須：公式が must / cannot / will break などと書いていて、守らないと動作が壊れるもの。条件付きなら条件をルール名に書く
  - 推奨：公式が should / recommended / best と勧めているもの。または公式のコード例が一貫して示す書き方
  - チーム判断：公式が「pick the one」「up to you」など選択を委ねているもの。作成者の推奨を付けるなら、判断であることを明記する
- **文は短く、一字一句そのまま。** ルールの主張にあたる部分だけ（目安20語以内）。強さの根拠になる語（must など）を含む文を選ぶ。言い換えや要約は phrase にしない。日本語の説明は note に書く。
- コード例のコメント（❌／✅ など）も根拠にできる。公式の立場が分かれるときは両方載せる。
- 公式から間接的にしか読み取れないことは根拠にしない。ルール集の「公式に根拠がないもの」に分ける。

文の確認は推測せず、必ず `inspect.mjs` で今のページから取る：

```bash
node <skill>/scripts/inspect.mjs headings <url>                 # 見出しと id（anchor の候補）
node <skill>/scripts/inspect.mjs section  <url> <anchor> [...]  # 節の本文をブロックごとに
node <skill>/scripts/inspect.mjs find     <url> "<phrase>"      # 文がどの見出しの下か
```

### 3. 設定ファイルを書く

出力先フォルダに `evidence.config.json` を作る。`examples/sample.config.json` を写して書き換えるのが最短。項目は `references/config.md`。

- VitePress のサイト（Vue・Pinia・Vite など）は `"capture": { "localStorage": { "vitepress-theme-appearance": "light" } }` でテーマを固定する。
- 見出しが根拠から遠く図が縦長になるときは、その根拠に `"from": "highlight"`。
- 既存のルール集 md へのリンクは `links` に入れる。

### 4. 撮影・生成・検査

```bash
cd <出力先フォルダ>
node <skill>/scripts/capture.mjs evidence.config.json          # 全件撮影
node <skill>/scripts/capture.mjs evidence.config.json --only A-1-a,B-2-a   # 失敗分だけ撮り直し
node <skill>/scripts/build.mjs   evidence.config.json          # 2つの HTML を生成（画像は img/ を参照）
node <skill>/scripts/check.mjs   evidence.config.json --shots <scratchpad>/shots
```

- `FAIL <id>: heading #x not found` → `inspect.mjs headings` で id を確かめて直す。
- `FAIL <id>: phrase not found` → `inspect.mjs section` で今の本文を確かめ、phrase を本文どおりに直す。
- `check.mjs` が `NG` のときは理由に従って直す。`OK` になったら `--shots` の画像（`rules-first.png`・`pages-first.png`）を Read し、枠が正しい文に重なっているかを見る。
- 1ファイルで渡したいときは `build.mjs ... --inline`（画像を埋め込む。ページ全体図が多いと数 MB〜数十 MB になる）。

### 5. 報告

作ったもの（ルール数・ページ数・キャプチャ数）、出力ファイルのパス、撮影できなかった根拠と理由、区分で注意すべきルールを短く伝える。HTML は `img/` と同じフォルダに置いたまま開く（`--inline` 版はどこでも開ける）。

## 公式ドキュメントが更新されたとき

`capture.mjs` を全件で実行し直し、`build.mjs` で作り直す。`phrase not found` で止まったら：

1. `inspect.mjs section` で今の本文を確かめる。
2. 文言が変わっただけで主張が同じなら phrase を直す。
3. 主張が弱まった・消えたなら区分を見直す。根拠がなくなったルールはルール集の「公式に根拠がないもの」へ移す。

## 既知の制約

- 公式ページに手を加えない。枠と吹き出しは資料の側で重ねて描く。広告やバナーも撮影時点のまま写る。
- 根拠の位置は「見出し → 同じ階層以上の次の見出しまで」で節を決める。見出しが `<section>` に包まれたサイトにも対応するが、独自の構造で節が取れない場合は `anchor` を省き、ページ全体から探す。
- 「元のページのこの文へ」リンクは URL のテキストフラグメント（`#:~:text=`）を使う。Chrome / Edge 以外では先頭が開くことがある。
- ブラウザが見つからないときは環境変数 `EVIDENCE_BROWSER` に実行ファイルのパスを入れる。
- 認証が必要なページは撮れない（ヘッドレスは毎回まっさらなプロファイルで起動する）。
