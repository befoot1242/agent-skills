#!/usr/bin/env bash
# 【エージェントが実行する】MFA セッションが有効かを確認する。秘密情報は表示しない。
# 使い方: bash tools/check-session.sh [総称]
#   総称を渡すと、その CodeCommit リポジトリに git ls-remote できるかまで確認する。
# 終了コード: 0=有効 / 2=認証が必要（利用者に mfa-login.sh の実行を依頼する）
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash

need_login() {
  echo "STATUS=NEED_MFA"
  echo "理由: $1"
  echo "利用者に次のコマンドを Git Bash で実行するよう依頼してください:"
  echo "  bash tools/mfa-login.sh"
  exit 2
}

profile="$(cc_profile)"
arn="$(aws sts get-caller-identity --profile "$profile" --query Arn --output text 2>/dev/null)" \
  || need_login "プロファイル $profile の認証情報が無いか期限切れです。"

exp_file="$HOME/.aws/${AWS_MFA_PROFILE}.expiration"
exp="不明"
[[ -f "$exp_file" ]] && exp="$(cat "$exp_file")"

if [[ "$exp" != "不明" ]]; then
  exp_epoch="$(date -d "$exp" +%s 2>/dev/null || echo 0)"
  now_epoch="$(date +%s)"
  remain=$(( (exp_epoch - now_epoch) / 60 ))
  (( exp_epoch > 0 && remain < 0 )) && need_login "有効期限（$exp）を過ぎています。"
  (( exp_epoch > 0 && remain < 60 )) && warn "残り約 ${remain} 分です。長い作業の前に再認証を依頼してください。"
fi

if [[ -n "${1:-}" ]]; then
  dir="$(resolve_repo "$1" codecommit)"
  cc_git -C "$dir" ls-remote --heads origin >/dev/null 2>&1 \
    || need_login "CodeCommit（$1）への git アクセスが拒否されました。"
fi

echo "STATUS=OK"
echo "プロファイル: $profile / 実体: $arn / 有効期限(UTC): $exp"
