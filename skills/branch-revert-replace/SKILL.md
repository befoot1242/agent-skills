---
name: branch-revert-replace
description: CodeCommit リポジトリで、置き換え先ブランチ <TARGET_BRANCH> を指定ブランチ（ABranch）の内容で置き換えるため、<TARGET_BRANCH> から feature/XXXX を切り、root 以外のコミットを revert するブランチを作って検証する。「〇〇ブランチを△△ブランチで置き換え」「revert ブランチを作って」などの依頼で使う。
---

# ブランチの revert 置き換え

## 前提

このスキルは、ワークスペースのルートに `tools/`（スクリプトと設定）と `AGENTS.md` があることを前提にする。無い場合は、スキル `codecommit-gitlab-workspace-init` で先に配置する。コマンドはすべてワークスペースのルートで、Git Bash で実行する。

このスキルでは、置き換え先ブランチを `<TARGET_BRANCH>` という仮の表記で書いている。`<TARGET_BRANCH>` は実在するブランチ名ではない。

## 最初に必ず行うこと: <TARGET_BRANCH> を実ブランチ名に決める

- 作業を始める前に、`<TARGET_BRANCH>` をどの実ブランチ名に置き換えるか、利用者の指示を必ず得る。
- 利用者の依頼に置き換え先ブランチが明示されていない場合は、何もせずに次のように確認する。
  > 置き換え先のブランチ（<TARGET_BRANCH>）はどのブランチですか？　実際のブランチ名を指定してください。
- 推測しない。過去の作業で使ったブランチ名や、それらしい名前（main など）を勝手に当てはめない。
- 以降の手順の `<TARGET_BRANCH>` は、すべて利用者が指定した実ブランチ名に読み替える。
- スクリプトは `<TARGET_BRANCH>` を必須の引数として受け取る。未指定の場合や、`<TARGET_BRANCH>` という文字のまま渡された場合は停止する。

## 入力（すべて必須。足りなければ利用者に確認する）

| 項目 | 例 |
|---|---|
| `<TARGET_BRANCH>`（置き換え先ブランチ） | 利用者が指定した実ブランチ名 |
| 総称（`tools/repo-map.tsv`） | `back` |
| 置き換え元ブランチ（ABranch） | `release/2026-12` |
| 作業ブランチ名 | `feature/1234`（`feature/` で始まること） |

## 満たすべき条件

1. この revert を `<TARGET_BRANCH>` に適用した後、ABranch を `<TARGET_BRANCH>` にマージしてもコンフリクトしない。
2. ただし root によるコミットは revert しない。それによって起きるコンフリクトは許容する。
   root の判定は `tools/config.sh` の `ROOT_AUTHOR_REGEX`（既定 `^root <`）と `ROOT_MATCH_FIELD`（既定 author）で行う。

## 考え方

全体は二段構えにする。

1. 手順1: マージベースの状態まで1件ずつ revert し、ABranch とのマージがコンフリクトしないか検証する。
2. 手順2: 検証が不合格のときだけ、利用者の承認を得て、`[NG]` のファイルだけを ABranch の内容に直接書き換える。

手順1は履歴が読みやすいが、必ず成功するとは限らない。手順2は必ず成功する。

- `<TARGET_BRANCH>` にだけあるコミット（`origin/ABranch..origin/<TARGET_BRANCH>`）を、新しい順に1件ずつ revert する。そうすると `<TARGET_BRANCH>` の内容は、マージベース（ABranch との共通祖先）の状態に戻る。その状態なら ABranch をマージしても ABranch 側の変更がそのまま入り、コンフリクトしない。
- root のコミットだけは revert せずに残す。そのため、root が触った箇所に限ってコンフリクトしうる（条件 2 で許容）。
- マージコミット自体は revert しない。マージで取り込まれた個々のコミットを revert する。ただし、コンフリクト解消による独自の変更を含むマージは警告を出す。その分は revert されないので、最後の検証結果を見て判断する。
- revert コミットのメッセージは「取り消し: 元の件名」と元コミットの SHA を記した日本語のメッセージにする（git 標準の英語メッセージは使わない）。

## 手順

1. 上の「最初に必ず行うこと」に従い、`<TARGET_BRANCH>` の実ブランチ名を確定する。
2. MFA セッションを確認する（`codecommit-mfa-session` スキル）。
3. まず計画だけを出して、利用者に見せる。
   ```bash
   bash tools/revert-replace.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX> --plan-only
   ```
   revert 件数と、root として残すコミットの件数・一覧を報告する。root の判定が意図どおりかを利用者に確認してもらう。
4. 実行する（ローカルにブランチを作り、revert コミットを積み、検証まで行う。push はしない）。
   ```bash
   bash tools/revert-replace.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX>
   ```
5. 最後に出る検証結果（`verify.sh`）を報告する。
   - `判定: 合格`: コンフリクトが無いか、あっても root の変更によるものだけ。マージ結果は root の変更分を除いて ABranch と一致する。手順 7 へ進む。
   - `判定: 不合格`、または revert が途中でコンフリクトして打ち切られた場合: `[NG]` のファイルを報告し、手順 6 へ進む。
6. 手順2（不合格の場合だけ）: `[NG]` のファイルだけを ABranch の内容に書き換える。
   1. まず対象の一覧だけを出す（何も変更しない）。
      ```bash
      bash tools/fix-conflicts.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX>
      ```
   2. 一覧を利用者に見せて、次のように承認を求める。承認が無ければ先へ進まない。
      > revert だけでは条件を満たせませんでした。次の N ファイルを ABranch の内容に書き換えて、1つの「取り消し」コミットにしてよいですか？
      > （root が変更したファイルには触りません）
   3. 承認を得たら `--yes` を付けて実行する。書き換え・コミット・再検証まで行う。
      ```bash
      bash tools/fix-conflicts.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX> --yes
      ```
   - 書き換えの中身は既定で ABranch の内容にする。マージベースが複数あっても、必ずコンフリクトしない。
   - 利用者が「マージベースの内容に戻したい」と指定した場合だけ `--source base` を付ける。マージベースが1つの場合しか使えない。
   - `[NG]` には、コンフリクトするファイルに加えて、コンフリクト解消の独自変更などが原因で「マージ結果が ABranch と異なる」ファイルも含まれる。
   - git revert を使わず内容を直接書くので、この手順は途中でコンフリクトしない。
7. 利用者が承認したら push する。
   ```bash
   source tools/lib.sh && cc_git -C "<CodeCommitフォルダ>" push -u origin <feature/XXXX>
   ```
   プルリクエストの作成は、利用者から依頼された場合だけ行う（`aws codecommit create-pull-request --profile codecommit-mfa ...`）。

検証だけを後から再実行する場合:
```bash
bash tools/verify.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX>
```
`git merge-tree --write-tree` を使うので、作業ツリーは変更されない（Git 2.38 以降が必要）。

## revert 中にコンフリクトした場合

スクリプトはその時点で revert を打ち切る。途中までの revert は feature ブランチに残したまま検証を行い、手順 6（手順2）へ進むよう案内する。主な原因は次の2つ。

- 後続のコミットが同じ行を変更している。
- 並行ブランチのマージ時に解消されたコンフリクトがある。

## 注意（利用者に伝える）

- このブランチを `<TARGET_BRANCH>` にマージすると、revert コミットが `<TARGET_BRANCH>` に入る。後で `<TARGET_BRANCH>` を ABranch 側へマージし戻すと、revert も ABranch に伝わる。ABranch の変更が打ち消されるおそれがあるので注意する。
- feature を作った後に `<TARGET_BRANCH>` が進んだ場合は、`verify.sh` が警告を出す。その場合は作り直す。
