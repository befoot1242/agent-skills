# Copilot 向け指示

このフォルダの作業規約は、ルートの `AGENTS.md` にまとめてあります。
作業を始める前に必ず `AGENTS.md` を読み、そこに書かれた規約と手順に従ってください。
定型操作の詳しい手順は、インストール済みのスキル（codecommit-mfa-session / gitlab-to-codecommit-sync / branch-revert-replace）にあります。

`AGENTS.md` が読み込まれていない場合に備えて、特に重要なルールを挙げておきます（詳細と正本は `AGENTS.md`）。

- コマンドはすべて Git Bash で実行する。PowerShell・コマンドプロンプトは使わない。
- CodeCommit への git 操作は `tools/lib.sh` の `cc_git` を使う。MFA が必要になったら作業を止め、スキル `codecommit-mfa-session` の手順で利用者に認証を依頼する。
- コミットメッセージは日本語で書く。AI が関与したとわかる語（Copilot, AI, Co-authored-by など）は入れない。コミットは `tools/commit.sh` を通して行う。
- push は利用者の承認を得てから行う。force push はしない。
