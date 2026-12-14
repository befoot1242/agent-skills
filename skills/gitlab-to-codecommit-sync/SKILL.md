---
name: gitlab-to-codecommit-sync
description: GitLab の特定リポジトリ・特定ブランチの最新内容を、対応する CodeCommit リポジトリの特定ブランチに物理的に反映する（.git 以外を削除してから .git 以外をコピーし、コミットする）。「GitLab の〇〇を CodeCommit に反映」「フロントを同期」などの依頼で使う。
---

# GitLab → CodeCommit 物理反映

## 前提

このスキルは、ワークスペースのルートに `tools/`（スクリプトと設定）と `AGENTS.md` があることを前提にする。無い場合は、スキル `codecommit-gitlab-workspace-init` で先に配置する。コマンドはすべてワークスペースのルートで、Git Bash で実行する。

## 入力（足りなければ利用者に確認する）

| 項目 | 例 |
|---|---|
| 総称（`tools/repo-map.tsv` の1列目） | `front` |
| GitLab 側のブランチ | `develop` |
| CodeCommit 側のブランチ | `develop` |

総称が repo-map.tsv に無い場合は推測しない。利用者に聞き、repo-map.tsv への追記を提案する。

## 手順

1. MFA セッションを確認する（`codecommit-mfa-session` スキル）。
   ```bash
   bash tools/check-session.sh <総称>
   ```
2. 反映を実行する。コミットまで行い、push はしない。
   ```bash
   bash tools/sync.sh <総称> <GitLabブランチ> <CodeCommitブランチ>
   ```
   スクリプトの処理は次のとおり。
   - GitLab 側: 未コミット変更・未追跡ファイルが無いことを確認 → fetch → 指定ブランチを checkout → origin の最新まで fast-forward
   - CodeCommit 側: 作業ツリーがクリーンなことを確認 → fetch → 指定ブランチを checkout → origin の最新まで fast-forward
   - CodeCommit 側の `.git` 以外を全削除 → GitLab 側の `.git` 以外を全コピー（入れ子の `.git` も除外）
   - `git add -A` → 変更概要を表示 → 日本語メッセージでコミット
3. 出力の変更概要を利用者に報告する。改行コードだけの差分の警告が出た場合は、push の前に利用者の判断を仰ぐ。
4. 利用者が承認したら push する。
   ```bash
   source tools/lib.sh && cc_git -C "<CodeCommitフォルダ>" push origin <CodeCommitブランチ>
   ```

## 注意

- `.gitignore` 対象のファイル（`node_modules` など）も削除・コピーの対象になる。ただし `.gitignore` によりコミットはされない。
- `.gitlab-ci.yml` など GitLab 固有のファイルもそのまま反映される。除外したい場合は利用者に確認してから、スクリプトではなく個別に対応する。
- 差分の確認だけしたい場合は `--no-commit` を付ける（ステージまでで止まる）。元に戻す場合は CodeCommit 側で `git reset --hard HEAD` を実行する。これは利用者の承認を得てから行う。
- GitLab 側の未追跡ファイルを承知の上でコピーする場合だけ `--allow-untracked` を付ける。
