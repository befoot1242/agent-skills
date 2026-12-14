#!/usr/bin/env bash
# 共通関数。各スクリプトから source して使う。
set -euo pipefail

TOOLS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$TOOLS_DIR/.." && pwd)"
# shellcheck source=config.sh
source "$TOOLS_DIR/config.sh"

die()  { echo "エラー: $*" >&2; exit 1; }
warn() { echo "警告: $*" >&2; }
info() { echo "[情報] $*" >&2; }

# Git Bash（MINGW/MSYS）以外での実行を拒否する
require_gitbash() {
  case "$(uname -s)" in
    MINGW*|MSYS*) ;;
    *) [[ "${ALLOW_NON_GITBASH:-}" == "1" ]] \
         || die "Git Bash で実行してください（現在: $(uname -s)）。" ;;
  esac
}

# 総称 → フォルダの絶対パス。$1=総称 $2=codecommit|gitlab
resolve_repo() {
  local alias="$1" kind="$2" col rel
  case "$kind" in codecommit) col=2 ;; gitlab) col=3 ;; *) die "resolve_repo: 種別が不正: $kind" ;; esac
  rel="$(awk -F'\t' -v a="$alias" -v c="$col" '$0 !~ /^#/ && $1 == a { print $c; exit }' "$TOOLS_DIR/repo-map.tsv")"
  [[ -n "$rel" ]] || die "総称「$alias」が tools/repo-map.tsv にありません。"
  [[ -d "$ROOT_DIR/$rel/.git" ]] || die "$ROOT_DIR/$rel は Git リポジトリではありません。"
  printf '%s\n' "$ROOT_DIR/$rel"
}

cc_profile() { printf '%s\n' "${CODECOMMIT_AWS_PROFILE:-$AWS_MFA_PROFILE}"; }

# CodeCommit 用の git。MFA 済みプロファイルの資格情報を credential-helper 経由で使う。
# 先頭の空の credential.helper で Git Credential Manager の古い資格情報を無効化している。
cc_git() {
  AWS_PROFILE="$(cc_profile)" AWS_REGION="$AWS_CC_REGION" \
    git -c credential.helper= \
        -c 'credential.helper=!aws codecommit credential-helper $@' \
        -c credential.UseHttpPath=true "$@" && return 0
  local rc=$?
  warn "CodeCommit への git 操作が失敗しました（終了コード $rc）。403 / 認証エラーの場合は MFA セッション切れの可能性があります。codecommit-mfa-session スキルの手順に従ってください。"
  return "$rc"
}

# 作業ツリーがクリーン（未コミット変更・未追跡ファイルなし）であることを確認
ensure_clean() {
  local dir="$1"
  if [[ -n "$(git -C "$dir" status --porcelain)" ]]; then
    git -C "$dir" status --short >&2
    die "$dir に未コミットの変更か未追跡ファイルがあります。利用者に確認してください。"
  fi
}

# コミットメッセージの検査。日本語を含み、禁止語を含まないこと。
check_commit_msg() {
  local msg="$1"
  printf '%s' "$msg" | perl -CSD -0777 -ne 'exit(/[\p{Hiragana}\p{Katakana}\p{Han}]/ ? 0 : 1)' \
    || die "コミットメッセージは日本語で書いてください: $msg"
  if printf '%s' "$msg" | FORBID="$FORBIDDEN_COMMIT_WORDS_REGEX" \
       perl -CSD -0777 -ne 'my $r = $ENV{FORBID}; utf8::decode($r); exit(/$r/i ? 0 : 1)'; then
    die "コミットメッセージに禁止語（AI を示す語など）が含まれています: $msg"
  fi
}

# 禁止語を含むか（含めば 0）
has_forbidden_word() {
  printf '%s' "$1" | FORBID="$FORBIDDEN_COMMIT_WORDS_REGEX" \
    perl -CSD -0777 -ne 'my $r = $ENV{FORBID}; utf8::decode($r); exit(/$r/i ? 0 : 1)'
}

# 検査付きコミット。$1=リポジトリ $2=メッセージ（複数行可）
safe_commit() {
  local dir="$1" msg="$2" tmp
  check_commit_msg "$msg"
  tmp="$(mktemp)"
  printf '%s\n' "$msg" > "$tmp"
  git -C "$dir" commit --quiet --cleanup=strip -F "$tmp"
  rm -f "$tmp"
}

# 置き換え先ブランチ名の確認。未指定・プレースホルダのままなら停止する。
check_target_branch() {
  local b="${1:-}"
  [[ -n "$b" ]] || die "置き換え先ブランチ（TARGET_BRANCH）が指定されていません。利用者に実ブランチ名を確認してください。"
  [[ "$b" != *"<"* && "$b" != *">"* && "$b" != *TARGET_BRANCH* ]] \
    || die "置き換え先ブランチがプレースホルダ（$b）のままです。利用者に実ブランチ名を確認してください。"
  git check-ref-format --branch "$b" >/dev/null 2>&1 || die "ブランチ名が不正です: $b"
}

# コミットが root によるものか（root なら 0）
is_root_commit() {
  local dir="$1" sha="$2" who
  if [[ "$ROOT_MATCH_FIELD" == "committer" ]]; then
    who="$(git -C "$dir" log -1 --format='%cn <%ce>' "$sha")"
  else
    who="$(git -C "$dir" log -1 --format='%an <%ae>' "$sha")"
  fi
  printf '%s\n' "$who" | grep -Eq -- "$ROOT_AUTHOR_REGEX"
}
