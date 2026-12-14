#!/usr/bin/env bash
# CodeCommit リポジトリで、<TARGET_BRANCH> を指定ブランチ（ABranch）の内容で置き換えるための
# revert ブランチ（feature/XXXX）を作る。
#
#   - <TARGET_BRANCH> から feature/XXXX を作成
#   - <TARGET_BRANCH> にだけあるコミット（ABranch に含まれないもの）を、新しい順に1件ずつ revert
#   - ただし root によるコミットは revert しない（それによるコンフリクトは許容）
#   - 最後に verify.sh で条件を検証
#
# 使い方:
#   bash tools/revert-replace.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX> [--plan-only]
#   <TARGET_BRANCH> は置き換え先の実ブランチ名（例: main-xxx）。省略不可。
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

plan_only=0; args=()
for a in "$@"; do
  case "$a" in
    --plan-only) plan_only=1 ;;
    -*) die "不明なオプション: $a" ;;
    *) args+=("$a") ;;
  esac
done
[[ ${#args[@]} -eq 4 ]] || die "使い方: revert-replace.sh <総称> <TARGET_BRANCH> <ABranch> <feature/XXXX> [--plan-only]（TARGET_BRANCH は必須）"
alias="${args[0]}"; target_branch="${args[1]}"; a_branch="${args[2]}"; feature="${args[3]}"
check_target_branch "$target_branch"
[[ "$target_branch" != "$a_branch" ]] || die "置き換え先と置き換え元が同じブランチです: $a_branch"
[[ "$feature" == feature/* ]] || die "作業ブランチ名は feature/ で始めてください: $feature"
git check-ref-format --branch "$feature" >/dev/null || die "ブランチ名が不正です: $feature"

cc="$(resolve_repo "$alias" codecommit)"
target="origin/$target_branch"
source_ref="origin/$a_branch"

info "CodeCommit: $cc を fetch"
cc_git -C "$cc" fetch --quiet --prune origin || die "CodeCommit の fetch に失敗しました。"
git -C "$cc" rev-parse --verify --quiet "$target^{commit}" >/dev/null || die "$target がありません。"
git -C "$cc" rev-parse --verify --quiet "$source_ref^{commit}" >/dev/null || die "$source_ref がありません。"

base="$(git -C "$cc" merge-base "$target" "$source_ref")" \
  || die "$target_branch と $a_branch に共通の祖先がありません。"
nbase="$(git -C "$cc" merge-base --all "$target" "$source_ref" | wc -l)"
(( nbase > 1 )) && warn "マージベースが ${nbase} 個あります（交差マージ）。最後の検証結果を必ず確認してください。"

# ---- 計画 ----
plan="$(git -C "$cc" rev-parse --git-dir)/branch-revert-plan.tsv"
[[ "$plan" = /* ]] || plan="$cc/$plan"
: > "$plan"
n_revert=0; n_root=0; n_merge=0
while read -r sha; do
  subj="$(git -C "$cc" log -1 --format='%s' "$sha")"
  who="$(git -C "$cc" log -1 --format='%an' "$sha")"
  if [[ "$(git -C "$cc" rev-list --parents -n1 "$sha" | wc -w)" -gt 2 ]]; then
    # マージコミット自体は revert しない（取り込まれた各コミットを個別に revert する）
    if [[ -n "$(git -C "$cc" diff-tree --cc --no-commit-id "$sha")" ]]; then
      printf 'MERGE_WITH_RESOLUTION\t%s\t%s\t%s\n' "$sha" "$who" "$subj" >> "$plan"
      warn "マージ ${sha:0:8} にはコンフリクト解消による独自の変更があります。その部分は revert されません。"
    else
      printf 'MERGE_SKIP\t%s\t%s\t%s\n' "$sha" "$who" "$subj" >> "$plan"
    fi
    n_merge=$((n_merge + 1))
  elif is_root_commit "$cc" "$sha"; then
    printf 'KEEP_ROOT\t%s\t%s\t%s\n' "$sha" "$who" "$subj" >> "$plan"
    n_root=$((n_root + 1))
  else
    printf 'REVERT\t%s\t%s\t%s\n' "$sha" "$who" "$subj" >> "$plan"
    n_revert=$((n_revert + 1))
  fi
done < <(git -C "$cc" rev-list --topo-order "$source_ref..$target")

echo "---- revert 計画（新しい順）----"
echo "マージベース: $(git -C "$cc" log -1 --format='%h %s' "$base")"
echo "revert: ${n_revert} 件 / root のため残す: ${n_root} 件 / マージ（対象外）: ${n_merge} 件"
column -t -s $'\t' "$plan" 2>/dev/null || cat "$plan"
echo "計画ファイル: $plan"

if [[ $plan_only -eq 1 ]]; then
  info "--plan-only 指定のため、ここで終了します。"
  exit 0
fi
(( n_revert > 0 )) || { info "revert 対象がありません。"; exit 0; }

# ---- 作業ブランチ作成 ----
ensure_clean "$cc"
git -C "$cc" rev-parse --verify --quiet "refs/heads/$feature" >/dev/null \
  && die "ローカルにブランチ $feature が既にあります。別名にするか、利用者に削除の可否を確認してください。"
git -C "$cc" rev-parse --verify --quiet "refs/remotes/origin/$feature" >/dev/null \
  && die "CodeCommit にブランチ $feature が既にあります。別名を利用者に確認してください。"
git -C "$cc" checkout --quiet -b "$feature" --no-track "$target"
info "ブランチ $feature を $target から作成しました。"

# ---- revert 実行（手順1: マージベースまで1件ずつ revert）----
done_count=0; stopped=""
while IFS=$'\t' read -r action sha who subj; do
  [[ "$action" == "REVERT" ]] || continue
  if ! git -C "$cc" revert --no-commit "$sha" >/dev/null 2>&1; then
    echo "---- revert 中のコンフリクト: ${sha:0:8} $subj ----" >&2
    git -C "$cc" diff --name-only --diff-filter=U >&2 || true
    git -C "$cc" reset --merge >/dev/null 2>&1 || git -C "$cc" reset --hard --quiet HEAD
    git -C "$cc" revert --quit 2>/dev/null || true
    stopped="${sha:0:8} $subj"
    break
  fi
  if git -C "$cc" diff --cached --quiet; then
    info "${sha:0:8} は revert しても差分がないためスキップ（既に打ち消し済み）。"
    git -C "$cc" reset --quiet --merge 2>/dev/null || true
    git -C "$cc" revert --quit 2>/dev/null || true
    continue
  fi
  title="$subj"
  has_forbidden_word "$title" && title="（件名省略）"
  msg="$(printf '取り消し: %s\n\n元コミット: %s\n理由: %s ブランチの内容で %s を置き換えるため' \
          "$title" "$sha" "$a_branch" "$target_branch")"
  safe_commit "$cc" "$msg"
  done_count=$((done_count + 1))
done < "$plan"
info "revert コミットを ${done_count} 件作成しました。"
[[ -n "$stopped" ]] && warn "「$stopped」の revert でコンフリクトしたため、revert をここで打ち切りました（${done_count} 件は $feature に残っています）。"

# ---- 検証 ----
if bash "$SCRIPT_DIR/verify.sh" "$alias" "$target_branch" "$a_branch" "$feature" && [[ -z "$stopped" ]]; then
  exit 0
fi
echo
echo "次の手順（手順2）: 利用者の承認を得たうえで、[NG] のファイルだけを $a_branch の内容に書き換える。"
echo "  まず対象の確認: bash tools/fix-conflicts.sh $alias $target_branch $a_branch $feature"
exit 1
