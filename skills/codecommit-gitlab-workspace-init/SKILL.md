---
name: codecommit-gitlab-workspace-init
description: CodeCommit と GitLab のリポジトリを並べて管理するワークスペースに、作業規約（AGENTS.md・CLAUDE.md・copilot-instructions.md）と共通スクリプト（tools/）を配置・更新する。codecommit-mfa-session・gitlab-to-codecommit-sync・branch-revert-replace を使う前の準備として、または「ワークスペースを初期化」「tools を最新にして」などの依頼で使う。
---

# CodeCommit / GitLab ワークスペースの初期化

次の3つのスキルは、ワークスペースのルートにある `tools/` のスクリプトと設定を使う。このスキルは、それらとエージェント向けの規約ファイルを配置する。

- `codecommit-mfa-session`（MFA 認証の確認・依頼）
- `gitlab-to-codecommit-sync`（GitLab → CodeCommit の物理反映）
- `branch-revert-replace`（ブランチの revert 置き換え）

## ワークスペースの想定

```
<ルート>/
├─ CodeCommit/   ← CodeCommit のリポジトリ群
└─ GitLab/       ← GitLab のリポジトリ群
```

ルート自体は Git リポジトリではない。

## 手順

1. ワークスペースのルート（CodeCommit/ と GitLab/ の親フォルダ）を確認する。はっきりしなければ利用者に聞く。
2. このスキルのフォルダにある `scripts/init.sh` を Git Bash で実行する。
   ```bash
   bash <このスキルのフォルダ>/scripts/init.sh <ワークスペースのルート>
   ```
   - 配置するもの: `AGENTS.md`、`CLAUDE.md`、`.github/copilot-instructions.md`、`tools/`（設定・共通関数・各操作のスクリプト）
   - 既にあるファイルは上書きしない。
3. スクリプトを最新版にしたいときは `--update` を付ける。規約ファイルとスクリプトが上書きされる。
   ```bash
   bash <このスキルのフォルダ>/scripts/init.sh <ワークスペースのルート> --update
   ```
   - `--update` でも `tools/config.sh` と `tools/repo-map.tsv` は上書きしない。これらは利用者の設定だからである。
   - 利用者が `AGENTS.md` を独自に編集している場合、`--update` でその編集は失われる。実行前に利用者に確認する。
4. 結果を報告し、利用者に次の2点の編集を依頼する。エージェントはこれらを勝手に書き換えない。
   - `tools/config.sh`: AWS プロファイル名、MFA デバイスの ARN、リージョン、root と判定する条件
   - `tools/repo-map.tsv`: 総称（front / back など）と、CodeCommit 側・GitLab 側のフォルダの対応

## 補足

- 置き換え先ブランチは、設定ファイルには持たせない。revert 置き換えのたびに、利用者が実際のブランチ名を指定する（AGENTS.md の「置き換え先ブランチ `<TARGET_BRANCH>`」参照）。
- テンプレートの本体は、このスキルのフォルダの `template/` にある。`.github` は、配布時に隠しフォルダが落ちないよう `dot-github` という名前で格納している。
