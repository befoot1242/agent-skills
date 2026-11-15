---
name: pinia-store-usage-survey-v2
description: "Survey Pinia store usage in a Vue 3 project (v2: output location follows the project docs rules and the result feeds pinia-store-state-design-v2). Use when asked to map which screen operations read or update which stores, generate store-usage-report.md and store-usage.csv, or identify suspicious Pinia access patterns."
argument-hint: "任意: 対象のストア名または画面/ディレクトリ"
---

# Pinia ストア使用箇所調査

## 目的

既存の Vue 3 + Pinia プロジェクトについて、**どの画面の・どの操作で・どのストアの・何が更新／参照されるか**を、画面操作単位で一覧化する。あわせて、ルール違反の候補（不審な更新・参照）を洗い出す。

この調査はコードを変更しない。読み取りと集計のみを行う。

このスキルは**調査・監査**用で、成果物はアクセス明細と違反候補である。画面操作とストアの関係を設計書として残す場合は、プロジェクト側の `pinia-store-state-design-v2` スキルがこの成果物を入力として設計書に仕立てる。両方を頼まれたら、先にこの調査を行い、その結果を設計スキルに渡す。

## 入力

- 対象リポジトリ（ルートはカレントディレクトリ。異なる場合はユーザーに確認する）
- 任意：調査対象のストア・画面の絞り込み。指定がなければ全件を対象とする
- 任意：出力先ディレクトリ。指定がなければプロジェクトの文書配置規則（`docs/` 配下の一覧や構成ファイルなど）を確認し、調査レポートの置き場があればそこに、なければリポジトリ直下に置く。配置規則が文書一覧の同時更新を求める場合はそれに従う

## 出力

- `store-usage-report.md`：人が読むためのレポート
- `store-usage.csv`：後で集計・フィルタするための明細（1 行 = 1 アクセス）

ファイル名は調査レポートであることが分かるよう `*-report` のままにし、設計書の名前（`*-design`）は使わない。

## 手順

### 1. プロジェクト構造を把握する

- `package.json` で、`vue`・`pinia`・`vue-router` のバージョン、`pinia-plugin-persistedstate` などのプラグインの有無を確認する
- ストアの置き場所を特定する。`defineStore(` を grep し、`src/stores/**` 以外にあるものも拾う
- ルーター定義（`src/router/**`）を読み、**ルート名 / パス → ページコンポーネント**の対応表を作る。lazy import（`() => import(...)`）も解決する
- パスエイリアス（`@/`）は `tsconfig.json` / `vite.config.*` から解決する

### 2. ストア定義を棚卸しする

各ストアについて、次の項目を記録する。

- ID（`defineStore` の第 1 引数）と export 名（`useXxxStore`）
- 書き方（Option Store / Setup Store）
- state の各キー、getter（Setup Store では `computed`）、action（Setup Store では関数）
- 他ストアへの依存（ストア内での `useYyyStore()` 呼び出し）
- 永続化の設定の有無

Setup Store では、return された `ref` / `reactive` を state、`computed` を getter、関数を action として扱う。

### 3. 使用箇所を列挙する

`useXxxStore` を grep し、呼び出しているファイルをすべて洗い出す。ファイルごとに、ストアがどの名前で束縛されているかを特定する。

- `const store = useXxxStore()` → `store.*` を追う
- `const { a, b } = storeToRefs(store)` → `a.value` / テンプレート上の `a` を追う
- `const { a } = store`（storeToRefs を使わない分割代入）→ **違反候補**として記録したうえで追う
- `const { doSomething } = store`（action の分割代入）→ 問題なし。関数呼び出しを追う

### 4. 各アクセスを分類する

**種別（R / W）**

- **W（更新）**
  - action の呼び出し
  - 直接代入（`store.x = ...`、`x.value = ...`（storeToRefs 経由））
  - 破壊的メソッド（`store.list.push()`、`splice`、`sort`、`Object.assign(store.obj, ...)`、ネストしたプロパティへの代入）
  - `$patch`、`$reset`、`$state =`
  - テンプレートの `v-model="store.x"`、または storeToRefs 経由の ref への `v-model`
- **R（参照）**
  - テンプレートでの表示、`computed` 内、ハンドラ内での読み取り、getter の呼び出し
  - `watch` / `watchEffect` の監視対象

**経路**：ストアの更新が action 経由か直接更新かを必ず区別する。

### 5. 画面操作（トリガー）まで遡る

アクセスが起きている箇所から呼び出し元を辿り、最終的にユーザー操作または画面ライフサイクルに行き着くまで遡る。

| トリガー種別 | 見る場所 |
| --- | --- |
| ボタン押下・クリック | テンプレートの `@click` |
| フォーム送信 | `@submit` |
| 入力変更 | `@input` / `@change` / `@update:modelValue` / `v-model` |
| その他の UI イベント | `@keydown`、子コンポーネントの emit（`@select` など） |
| 画面表示（初期化） | `<script setup>` のトップレベル、`onMounted`、`onBeforeMount` |
| 画面離脱 | `onUnmounted`、`onBeforeRouteLeave` |
| 画面遷移 | `router.beforeEach` / `afterEach`、ルート定義の `beforeEnter`、`onBeforeRouteUpdate` |
| 状態変化の連鎖 | `watch` / `watchEffect` → 監視対象を更新した操作まで遡り、「連鎖」として記録する |
| 描画 | テンプレート上での参照は「画面表示時と state 変化時」として記録する |
| その他 | `setInterval`、WebSocket、`window` イベントなど、ユーザー操作以外のもの |

遡るときのルール：

- **composable 経由**の場合は、`useFoo()` の呼び出し元と、どの戻り値（関数）がどのハンドラで呼ばれているかを追う
- **子コンポーネント経由**の場合は、`emit('xxx')` → 親の `@xxx` → 親のハンドラ、と辿る。子でストアを直接更新している場合はその旨を記録する
- **ストア内の action が別ストアの action を呼ぶ**場合は、呼び出し元の操作に連鎖として紐づける
- **ページコンポーネントまで辿れたら**、手順 1 のルート対応表で画面（ルート名 / パス）を特定する。複数の画面で使われる共通コンポーネントは、使用している画面ごとに行を分ける

### 6. 違反候補を判定する

次のパターンに当てはまるアクセスに、フラグを付ける。

- **直接更新**：`src/stores/**` 以外での、action を経由しない更新（直接代入・破壊的メソッド・`$patch`・`$state`）
- **リアクティビティ喪失**：`storeToRefs` を使わずに state / getter を分割代入している
- **ストアへの直接 v-model**：フォームがストアのオブジェクトを直接編集している（編集途中の値がストアに反映される）
- **参照の持ち出しと書き換え**：ストアから取り出したオブジェクトや配列を、ローカル変数経由で変更している
- **副作用のある参照箇所での更新**：`computed` 内での更新、`watch` から別ストアへの書き込み（連鎖更新）
- **下位コンポーネントからの更新**：ページ以外の汎用コンポーネントがストアを更新している
- **ストア間の循環依存**：A → B → A のような依存
- **リセット漏れの疑い**：ログアウトや画面離脱時に初期化されていないストア（判断材料として記録するのみで、断定はしない）

### 7. 確度を付ける

静的解析では追い切れないケースがある。各行に確度を付ける。

- **確定**：呼び出し経路を最後まで辿れた
- **推定**：props 経由、動的なキーアクセス（`store[key]`）、関数を変数に渡して呼んでいる、などで経路が推測を含む
- **不明**：トリガーまで辿れなかった。どこで止まったかを備考に書く

## レポートの構成（store-usage-report.md）

1. **概要**：ストア数、画面数、総アクセス数、違反候補の件数（パターン別）
2. **ストア一覧**：ID / 書き方 / state・getter・action の一覧 / 依存ストア / 永続化の有無
3. **画面別・操作単位の一覧**（メイン）

   画面ごとに見出しを立て、次の表を作る。

   | 操作 | トリガー種別 | ハンドラ | ストア | R/W | 対象 | 経路 | 場所 | 確度 | 違反候補 |
   | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
   | 「保存」ボタン | click | `onSave` | order | W | `saveOrder` | action | `OrderEdit.vue:42` | 確定 | - |

   - 「対象」には state / getter / action 名を書く
   - 「経路」は action / 直接代入 / `$patch` / `v-model` など
   - 「場所」はアクセスが起きている `ファイル:行`。ハンドラと離れている場合は経路（`OrderEdit.vue:42 → useOrderForm.ts:18`）を書く
4. **ストア別マトリクス**：行 = ストア、列 = 画面。セルに R / W / RW を記入する。どのストアがどの画面にまたがって使われているかを一目で示す
5. **違反候補の一覧**：パターン別に、該当箇所と簡単な説明を記載する
6. **調査の限界**：「不明」「推定」の件数と、辿れなかった主な理由

## CSV の列（store-usage.csv）

```csv
screen,route,operation,trigger_type,handler,store,rw,target,path_kind,location,call_chain,confidence,violation
```

## 進め方の注意

- 規模が大きい場合は、まずストア一覧（手順 2）と、ストアごとの使用ファイル数を出し、ユーザーに対象を絞るか確認してから詳細調査に入る
- 画面単位で調査し、1 画面ずつ表を埋める。途中経過は CSV に追記していく
- grep の結果は数が多くなりがちなので、ファイルに保存してから処理する
- 違反候補は**候補**として記録するにとどめ、意図的な設計の可能性があれば備考に書く。断定や修正はしない
- 調査中にコードを変更しない