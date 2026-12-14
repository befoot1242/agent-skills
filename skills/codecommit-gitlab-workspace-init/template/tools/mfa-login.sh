#!/usr/bin/env bash
# 【利用者が自分の Git Bash で実行する】MFA コードで一時認証情報を取得し、
# AWS_MFA_PROFILE（既定: codecommit-mfa）に書き込む。エージェントはこのプロファイルを使って作業を引き継ぐ。
# 使い方: bash tools/mfa-login.sh [MFAコード6桁]
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash

code="${1:-}"
if [[ -z "$code" ]]; then
  read -r -p "MFA コード（6桁）: " code
fi
[[ "$code" =~ ^[0-9]{6}$ ]] || die "MFA コードは6桁の数字です。"

# 実体は次の STS コマンド（期間は可能な限り長く: IAM ユーザーは最大 129600 秒 = 36 時間）
out="$(aws sts get-session-token \
  --profile "$AWS_BASE_PROFILE" \
  --serial-number "$MFA_SERIAL" \
  --token-code "$code" \
  --duration-seconds "$MFA_DURATION_SECONDS" \
  --query 'Credentials.[AccessKeyId,SecretAccessKey,SessionToken,Expiration]' \
  --output text)" || die "get-session-token に失敗しました（MFA コード・ARN・プロファイル名を確認してください）。"

read -r ak sk st exp <<<"$out"
[[ -n "${st:-}" ]] || die "一時認証情報を取得できませんでした。"

aws configure set aws_access_key_id     "$ak" --profile "$AWS_MFA_PROFILE"
aws configure set aws_secret_access_key "$sk" --profile "$AWS_MFA_PROFILE"
aws configure set aws_session_token     "$st" --profile "$AWS_MFA_PROFILE"
aws configure set region "$AWS_CC_REGION"     --profile "$AWS_MFA_PROFILE"
printf '%s\n' "$exp" > "$HOME/.aws/${AWS_MFA_PROFILE}.expiration"

echo "MFA セッションを取得しました。プロファイル: $AWS_MFA_PROFILE / 有効期限(UTC): $exp"
echo "エージェントに「認証しました」と伝えてください。"
