#!/usr/bin/env bash
# 手順2: revert だけでは条件を満たせなかった場合に、検証で [NG] になったファイルだけを
# ABranch（または マージベース）の内容に書き換えて、1つの「取り消し」コミットにする。
# root が変更したファイル（[許容]）には触らない。git revert を使わずに内容を直接書くため、途中でコンフリクトしない。
#
# 使い方:
#   bash tools/fix-conflicts.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX> [--source abranch|base] [--yes]
#     --yes を付けない場合: 書き換え対象の一覧を表示するだけ（何も変更しない）
#     --yes を付けた場合  : 書き換えてコミットし、再検証する（利用者の承認後にだけ付ける）
#     --source abranch（既定）: ABranch の内容にする。マージベースが複数あっても必ずコンフリクトしない
#     --source base           : マージベースの内容にする。マージベースが1つの場合だけ使える
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

yes=0; src_mode="abranch"; args=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    --yes) yes=1 ;;
    --source) shift; src_mode="${1:-}" ;;
    -*) die "不明なオプション: $1" ;;
    *) args+=("$1") ;;
  esac
  shift
done
[[ ${#args[@]} -eq 4 ]] || die "使い方: fix-conflicts.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX> [--source abranch|base] [--yes]"
alias="${args[0]}"; target_branch="${args[1]}"; a_branch="${args[2]}"; feature="${args[3]}"
check_target_branch "$target_branch"
cc="$(resolve_repo "$alias" codecommit)"
source_ref="origin/$a_branch"

case "$src_mode" in
  abranch) src="$source_ref"; src_label="$a_branch" ;;
  base)
    n="$(git -C "$cc" merge-base --all "origin/$target_branch" "$source_ref" | wc -l)"
    (( n == 1 )) || die "マージベースが ${n} 個あるため --source base は使えません。--source abranch を使ってください。"
    src="$(git -C "$cc" merge-base "origin/$target_branch" "$source_ref")"; src_label="マージベース（${src:0:8}）" ;;
  *) die "--source は abranch か base を指定してください。" ;;
esac

# 最新の検証を実行して [NG] 一覧を作る
info "現在の状態を検証します。"
if bash "$SCRIPT_DIR/verify.sh" "$alias" "$target_branch" "$a_branch" "$feature"; then
  info "すでに合格しています。書き換えは不要です。"
  exit 0
fi
ng_file="$(git -C "$cc" rev-parse --absolute-git-dir)/branch-revert-ng.txt"
[[ -s "$ng_file" ]] || die "[NG] のファイル一覧が見つかりません。"
mapfile -t files < <(sort -u "$ng_file")

echo
echo "---- 書き換え対象（${#files[@]} ファイル）: $src_label の内容にする ----"
for f in "${files[@]}"; do
  if git -C "$cc" cat-file -e "$src:$f" 2>/dev/null; then
    echo "  変更: $f"
  else
    echo "  削除: $f （$src_label に存在しないため）"
  fi
done

if [[ $yes -eq 0 ]]; then
  echo
  echo "まだ何も変更していません。利用者の承認を得たら、--yes を付けて再実行してください。"
  exit 2
fi

# ---- 書き換え ----
ensure_clean "$cc"
[[ "$(git -C "$cc" symbolic-ref --short HEAD)" == "$feature" ]] \
  || git -C "$cc" checkout --quiet "$feature"
for f in "${files[@]}"; do
  if git -C "$cc" cat-file -e "$src:$f" 2>/dev/null; then
    git -C "$cc" checkout "$src" -- "$f"
  else
    git -C "$cc" rm -q --ignore-unmatch -- "$f"
  fi
done
git -C "$cc" diff --cached --quiet && die "書き換えても差分がありませんでした。"

list="$(printf -- '- %s\n' "${files[@]}")"
msg="$(printf 'コンフリクト回避のため %d ファイルを %s の内容に変更\n\n理由: %s ブランチの内容で %s を置き換えるため（revert だけでは解消できなかった分）\n対象:\n%s' \
        "${#files[@]}" "$src_label" "$a_branch" "$target_branch" "$list")"
safe_commit "$cc" "$msg"
git -C "$cc" log -1 --format='コミットしました: %h %s'

echo
info "再検証します。"
bash "$SCRIPT_DIR/verify.sh" "$alias" "$target_branch" "$a_branch" "$feature"
