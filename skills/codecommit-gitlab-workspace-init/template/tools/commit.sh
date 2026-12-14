#!/usr/bin/env bash
# 検査付きコミット。手作業のコミットもこれを経由する。
# 使い方: bash tools/commit.sh <リポジトリのフォルダ> "<コミットメッセージ>"
#   ステージ済みの内容をコミットする（git add は事前に行う）。
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
require_gitbash

[[ $# -eq 2 ]] || die "使い方: bash tools/commit.sh <リポジトリのフォルダ> \"<メッセージ>\""
dir="$1"; msg="$2"
[[ -d "$dir/.git" ]] || die "$dir は Git リポジトリではありません。"
git -C "$dir" diff --cached --quiet && die "ステージされた変更がありません。"
safe_commit "$dir" "$msg"
git -C "$dir" log -1 --format='コミットしました: %h %s'
