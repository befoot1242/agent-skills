#!/usr/bin/env bash
# revert ブランチが条件を満たすか検証する（作業ツリーは変更しない）。
#   条件1: revert 適用後の <TARGET_BRANCH> に ABranch をマージしたとき、コンフリクトしない
#   条件2: ただし root が変更したファイルでのコンフリクトは許容する
#   追加: マージ結果が ABranch と一致すること（root が変更したファイルを除く）
#
# 使い方:
#   bash tools/verify.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX>
# 終了コード: 0=合格 / 1=不合格
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash

[[ $# -eq 4 ]] || die "使い方: verify.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX>（TARGET_BRANCH は必須）"
alias="$1"; target_branch="$2"; a_branch="$3"; feature="$4"
check_target_branch "$target_branch"
cc="$(resolve_repo "$alias" codecommit)"
target="origin/$target_branch"
source_ref="origin/$a_branch"

mt_help="$(git -C "$cc" merge-tree -h 2>&1 || true)"
[[ "$mt_help" == *--write-tree* ]] \
  || die "git merge-tree --write-tree が使えません。Git for Windows を 2.38 以降に更新してください。"
git -C "$cc" rev-parse --verify --quiet "$feature^{commit}" >/dev/null || die "ブランチ $feature がありません。"

if ! git -C "$cc" merge-base --is-ancestor "$target" "$feature"; then
  warn "$target_branch が $feature の作成後に進んでいます。$feature をマージすると新しいコミットが残るため、作り直しを利用者に提案してください。"
fi

# root が変更したファイル一覧（<TARGET_BRANCH> にだけあるコミットのうち root のもの）
root_files="$(mktemp)"; trap 'rm -f "$root_files"' EXIT
while read -r sha; do
  if is_root_commit "$cc" "$sha"; then
    git -C "$cc" diff-tree --no-commit-id --name-only -r "$sha"
  fi
done < <(git -C "$cc" rev-list --no-merges "$source_ref..$target") | sort -u > "$root_files"

# feature に ABranch をマージした結果を作業ツリーを使わずに計算
set +e
mt_out="$(git -C "$cc" merge-tree --write-tree --name-only --no-messages "$feature" "$source_ref")"
mt_rc=$?
set -e
(( mt_rc <= 1 )) || die "merge-tree の実行に失敗しました: $mt_out"
tree="$(printf '%s\n' "$mt_out" | head -n1)"
conflicts="$(printf '%s\n' "$mt_out" | tail -n +2 | sed '/^$/d' | sort -u)"

# 不合格ファイルの一覧（fix-conflicts.sh が読む）
ng_file="$(git -C "$cc" rev-parse --absolute-git-dir)/branch-revert-ng.txt"
: > "$ng_file"

ng=0
echo "---- 検証結果: $feature に $a_branch をマージした場合 ----"
if [[ -z "$conflicts" ]]; then
  echo "コンフリクト: なし"
else
  echo "コンフリクト:"
  while read -r f; do
    if grep -Fxq -- "$f" "$root_files"; then
      echo "  [許容] $f （root の変更によるもの）"
    else
      echo "  [NG]   $f"
      printf '%s\n' "$f" >> "$ng_file"
      ng=1
    fi
  done <<<"$conflicts"
fi

# マージ結果と ABranch の差（コンフリクトファイルと root のファイルを除く）
diff_files="$(git -C "$cc" diff --name-only "$source_ref" "$tree" | sort -u)"
unexpected="$(comm -23 <(printf '%s\n' "$diff_files" | sed '/^$/d') \
                      <( { cat "$root_files"; printf '%s\n' "$conflicts"; } | sed '/^$/d' | sort -u))"
if [[ -n "$unexpected" ]]; then
  echo "マージ結果が $a_branch と異なるファイル（root の変更以外）:"
  while read -r f; do echo "  [NG]   $f"; printf '%s\n' "$f" >> "$ng_file"; done <<<"$unexpected"
  ng=1
else
  echo "マージ結果と $a_branch の差: root の変更分のみ"
fi

if [[ -s "$root_files" ]]; then
  echo "root が変更したファイル（revert していない）:"
  sed 's/^/  /' "$root_files"
fi

if (( ng )); then
  echo "判定: 不合格"
  echo "不合格ファイル一覧: $ng_file"
  exit 1
fi
echo "判定: 合格"
