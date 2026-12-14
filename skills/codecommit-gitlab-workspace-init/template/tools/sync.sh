#!/usr/bin/env bash
# GitLab の指定ブランチの最新内容を、CodeCommit の指定ブランチに物理的に反映する。
# CodeCommit 側の .git 以外を全削除し、GitLab 側の .git 以外を全コピーしてコミットする（push はしない）。
#
# 使い方:
#   bash tools/sync.sh <総称> <GitLabブランチ> <CodeCommitブランチ> [--no-commit] [--allow-untracked]
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash

no_commit=0; allow_untracked=0; args=()
for a in "$@"; do
  case "$a" in
    --no-commit) no_commit=1 ;;
    --allow-untracked) allow_untracked=1 ;;
    -*) die "不明なオプション: $a" ;;
    *) args+=("$a") ;;
  esac
done
[[ ${#args[@]} -eq 3 ]] || die "使い方: sync.sh <総称> <GitLabブランチ> <CodeCommitブランチ> [--no-commit] [--allow-untracked]"
alias="${args[0]}"; gl_branch="${args[1]}"; cc_branch="${args[2]}"

gl="$(resolve_repo "$alias" gitlab)"
cc="$(resolve_repo "$alias" codecommit)"
[[ "$gl" != "$cc" ]] || die "GitLab 側と CodeCommit 側が同じフォルダです。"

# ---- 1. GitLab 側を指定ブランチの最新にする ----
info "GitLab: $gl の $gl_branch を最新化"
if [[ -n "$(git -C "$gl" status --porcelain --untracked-files=no)" ]]; then
  git -C "$gl" status --short >&2
  die "GitLab 側に未コミットの変更があります。コピーすると混入するため中止します。"
fi
if [[ $allow_untracked -eq 0 && -n "$(git -C "$gl" ls-files --others --exclude-standard)" ]]; then
  git -C "$gl" ls-files --others --exclude-standard | head -20 >&2
  die "GitLab 側に未追跡ファイル（.gitignore 対象外）があります。コピーすると混入するため中止します（承知の上なら --allow-untracked）。"
fi
git -C "$gl" fetch --quiet origin "$gl_branch" || die "GitLab の fetch に失敗しました（GitLab の認証を確認してください）。"
git -C "$gl" rev-parse --verify --quiet "refs/remotes/origin/$gl_branch" >/dev/null \
  || die "GitLab にブランチ $gl_branch がありません。"
git -C "$gl" checkout --quiet "$gl_branch" 2>/dev/null \
  || git -C "$gl" checkout --quiet -b "$gl_branch" --track "origin/$gl_branch"
git -C "$gl" merge --quiet --ff-only "origin/$gl_branch" \
  || die "GitLab 側のローカル $gl_branch が origin と分岐しています。利用者に確認してください。"
gl_sha="$(git -C "$gl" rev-parse --short HEAD)"
gl_name="$(basename "$gl")"

# ---- 2. CodeCommit 側を指定ブランチの最新にする ----
info "CodeCommit: $cc の $cc_branch を最新化"
ensure_clean "$cc"
cc_git -C "$cc" fetch --quiet origin "$cc_branch" || die "CodeCommit の fetch に失敗しました。"
git -C "$cc" rev-parse --verify --quiet "refs/remotes/origin/$cc_branch" >/dev/null \
  || die "CodeCommit にブランチ $cc_branch がありません。"
git -C "$cc" checkout --quiet "$cc_branch" 2>/dev/null \
  || git -C "$cc" checkout --quiet -b "$cc_branch" --track "origin/$cc_branch"
git -C "$cc" merge --quiet --ff-only "origin/$cc_branch" \
  || die "CodeCommit 側のローカル $cc_branch が origin と分岐しています。利用者に確認してください。"

# ---- 3. .git 以外を削除 → .git 以外をコピー ----
info "CodeCommit 側の .git 以外を削除"
find "$cc" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf -- {} +
info "GitLab 側の .git 以外をコピー"
( cd "$gl" && tar --exclude=.git -cf - . ) | ( cd "$cc" && tar -xf - )

# ---- 4. 差分確認 ----
git -C "$cc" add -A
if git -C "$cc" diff --cached --quiet; then
  info "差分はありません（すでに同じ内容です）。"
  exit 0
fi
total="$(git -C "$cc" diff --cached --name-only | wc -l)"
real="$(git -C "$cc" diff --cached --ignore-cr-at-eol --numstat | awk '$1 != 0 || $2 != 0' | wc -l)"
echo "---- 変更概要（$total ファイル）----"
git -C "$cc" diff --cached --stat | tail -n 30
if (( total - real > 0 )); then
  warn "$((total - real)) ファイルは改行コード（CRLF/LF）だけの差分です。core.autocrlf の設定差の可能性があります。コミット前に利用者に確認してください。"
fi

if [[ $no_commit -eq 1 ]]; then
  info "--no-commit 指定のため、ステージまでで止めました。"
  exit 0
fi

# ---- 5. コミット（push はしない）----
msg="GitLab「${gl_name}」${gl_branch} ブランチの最新（${gl_sha}）を反映"
safe_commit "$cc" "$msg"
git -C "$cc" log -1 --format='コミットしました: %h %s'
echo "push は未実施です。利用者の承認後に次を実行:"
echo "  （tools/lib.sh を source した上で）cc_git -C \"$cc\" push origin $cc_branch"
