---
name: codecommit-mfa-session
description: CodeCommit 操作で MFA を求められたとき、または 403・ExpiredToken・AccessDenied などの認証エラーが出たときに使う。利用者に STS コマンドを提示して MFA 認証してもらい、取得した一時認証情報をエージェントが引き継ぐ。CodeCommit に fetch / push / ls-remote する前の確認にも使う。
---

# CodeCommit MFA セッション

## 前提

このスキルは、ワークスペースのルートに `tools/`（スクリプトと設定）と `AGENTS.md` があることを前提にする。無い場合は、スキル `codecommit-gitlab-workspace-init` で先に配置する。コマンドはすべてワークスペースのルートで、Git Bash で実行する。

## 仕組み

1. 利用者が自分の Git Bash で `mfa-login.sh` を実行し、MFA コードを入力する。
2. スクリプトが `aws sts get-session-token` を最長期間（129600 秒 = 36 時間）で呼ぶ。結果を AWS プロファイル `codecommit-mfa` に書き込む（名前は `tools/config.sh` の `AWS_MFA_PROFILE` で変更可）。
3. エージェントは `tools/lib.sh` の `cc_git` を使う。このプロファイルの資格情報で CodeCommit に接続するので、利用者の認証をそのまま引き継げる。

環境変数（`export AWS_SESSION_TOKEN=...`）による受け渡しはしない。利用者のシェルとエージェントのシェルは別プロセスなので、環境変数は引き継がれない。プロファイル（`~/.aws/credentials`）経由なら両方から見える。

## 手順

1. CodeCommit を操作する前に確認する。
   ```bash
   bash tools/check-session.sh <総称>
   ```
2. `STATUS=NEED_MFA`（終了コード 2）の場合は作業を止め、次の文面で利用者に依頼する。
   > CodeCommit の MFA 認証が必要です。Git Bash でルートフォルダに移動し、次を実行して MFA コードを入力してください。
   > ```bash
   > bash tools/mfa-login.sh
   > ```
   > 中身は次の STS コマンドです（参考）:
   > ```bash
   > aws sts get-session-token --profile codecommit-base \
   >   --serial-number <MFAデバイスARN> --token-code <6桁> --duration-seconds 129600
   > ```
3. 利用者から「認証した」と返事があったら、もう一度 `check-session.sh` を実行する。`STATUS=OK` を確認してから作業を再開する。
4. 作業中に CodeCommit の git 操作が 403 で失敗した場合も、手順 2 に戻る。

## 禁止事項

- MFA コードをチャットで受け取って、エージェントが `get-session-token` を実行しない。認証は必ず利用者が自分で行う。
- `~/.aws/credentials` を `cat` するなどして、アクセスキーやセッショントークンを表示・転記しない。
- `tools/config.sh` の値を勝手に変更しない。

## 補足

- 有効期限の上限は、IAM ユーザーの `get-session-token` で 129600 秒（36 時間）。
- ロールを経由する構成（ロールの信頼ポリシーで MFA 必須など）の場合は、`~/.aws/config` に次のようなプロファイルを作る。そのプロファイル名を `config.sh` の `CODECOMMIT_AWS_PROFILE` に設定する。
  ```ini
  [profile codecommit-role]
  role_arn = arn:aws:iam::123456789012:role/CodeCommitRole
  source_profile = codecommit-mfa
  duration_seconds = 43200
  ```
  ロールのセッション時間は、ロールに設定された最大セッション時間（1〜12 時間）が上限。ロールの認証情報が切れても、AWS CLI は `codecommit-mfa` が有効な間は自動で取り直す。
- HTTPS の CodeCommit URL（`https://git-codecommit.<region>.amazonaws.com/v1/repos/...`）が前提。SSH の URL の場合、git 操作は IAM の MFA の対象にならない。
