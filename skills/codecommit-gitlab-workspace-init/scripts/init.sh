#!/usr/bin/env bash
# CodeCommit / GitLab 並行管理ワークスペースに、AGENTS.md・CLAUDE.md・copilot-instructions.md・tools/ を配置する。
#
# 使い方:
#   bash <このスキルのフォルダ>/scripts/init.sh <ワークスペースのルート> [--update]
#     --update なし: 既にあるファイルは上書きしない（新規配置のみ）
#     --update あり: スクリプトと規約ファイルを最新版で上書きする
#   どちらの場合も tools/config.sh と tools/repo-map.tsv は上書きしない（利用者の設定のため）。
set -euo pipefail

die() { echo "エラー: $*" >&2; exit 1; }

case "$(uname -s)" in
  MINGW*|MSYS*) ;;
  *) [[ "${ALLOW_NON_GITBASH:-}" == "1" ]] || die "Git Bash で実行してください（現在: $(uname -s)）。" ;;
esac

update=0; root=""
for a in "$@"; do
  case "$a" in
    --update) update=1 ;;
    -*) die "不明なオプション: $a" ;;
    *) root="$a" ;;
  esac
done
[[ -n "$root" ]] || die "使い方: init.sh <ワークスペースのルート> [--update]"
[[ -d "$root" ]] || die "フォルダがありません: $root"
root="$(cd "$root" && pwd)"
tpl="$(cd "$(dirname "${BASH_SOURCE[0]}")/../template" && pwd)"

[[ -d "$root/CodeCommit" && -d "$root/GitLab" ]] \
  || echo "警告: $root に CodeCommit/ と GitLab/ の両方がありません。フォルダが正しいか利用者に確認してください。" >&2
[[ -d "$root/.git" ]] \
  && echo "警告: $root 自体が Git リポジトリです。ワークスペースのルート（CodeCommit/ と GitLab/ の親）を指定しているか確認してください。" >&2

place() {  # $1=テンプレート内のパス $2=配置先（ルートからの相対パス） $3=keep なら常に上書きしない
  local src="$tpl/$1" dst="$root/$2" mode="${3:-}"
  mkdir -p "$(dirname "$dst")"
  if [[ -e "$dst" ]]; then
    if [[ "$mode" == "keep" || $update -eq 0 ]]; then
      echo "  そのまま: $2"
      return
    fi
    if cmp -s "$src" "$dst"; then
      echo "  変更なし: $2"
      return
    fi
    cp "$src" "$dst"; echo "  上書き  : $2"
  else
    cp "$src" "$dst"; echo "  新規    : $2"
  fi
}

echo "配置先: $root"
place AGENTS.md AGENTS.md
place CLAUDE.md CLAUDE.md
place dot-github/copilot-instructions.md .github/copilot-instructions.md
place tools/config.sh tools/config.sh keep
place tools/repo-map.tsv tools/repo-map.tsv keep
for f in "$tpl"/tools/*.sh; do
  name="$(basename "$f")"
  [[ "$name" == "config.sh" ]] && continue
  place "tools/$name" "tools/$name"
done
chmod +x "$root"/tools/*.sh 2>/dev/null || true

echo
echo "完了しました。次を利用者に依頼してください:"
echo "  1. tools/config.sh の AWS プロファイル名・MFA デバイスの ARN・リージョン・root の判定条件を編集する"
echo "  2. tools/repo-map.tsv に、総称と CodeCommit/GitLab のフォルダの対応を書く"
