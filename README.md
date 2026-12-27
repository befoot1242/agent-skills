# Agent Skills

このリポジトリは、ここで管理するスキルと、他のリポジトリから選んだスキルをまとめた公開カタログです。

## 収録スキル

| スキル | 内容 |
|---|---|
| [web-issue-deck](skills/web-issue-deck/SKILL.md) | 画面キャプチャを使った課題説明用PowerPoint資料を作成 |
| [spec-change-deck](skills/spec-change-deck/SKILL.md) | 仕様変更の課題・対応案・AS-IS/TO-BEを整理したPowerPoint資料を作成 |
| [spec-change-deck-v2](skills/spec-change-deck-v2/SKILL.md) | テーマ書き込みや生成後の検証・サムネイル確認を含む仕様変更説明資料を作成 |
| [bug-report-deck](skills/bug-report-deck/SKILL.md) | バグの事象・原因・真因・横展開・再発防止を整理したPowerPoint資料を作成 |
| [excel-doc-understanding](skills/excel-doc-understanding/SKILL.md) | Excel設計書をレイアウト・書式・値の両面から読み取り、検証済みJSONとレポートに整理 |
| [pinia-store-state-design](skills/pinia-store-state-design/SKILL.md) | Piniaの画面操作別状態管理を簡潔な設計書に整理 |
| [pinia-store-state-design-v2](skills/pinia-store-state-design-v2/SKILL.md) | ストア定義・画面操作・参照・状態遷移・テスト状況を含む詳細設計書を作成 |
| [pinia-store-usage-survey-v2](skills/pinia-store-usage-survey-v2/SKILL.md) | 画面操作ごとのPinia参照・更新を調査し、レポートとCSVを作成 |
| [codecommit-gitlab-workspace-init](skills/codecommit-gitlab-workspace-init/SKILL.md) | CodeCommit/GitLab 並行管理ワークスペースに AGENTS.md と共通スクリプト（tools/）を配置・更新 |
| [codecommit-mfa-session](skills/codecommit-mfa-session/SKILL.md) | CodeCommit の MFA 認証を利用者に依頼し、取得した一時認証情報をエージェントが引き継ぐ |
| [gitlab-to-codecommit-sync](skills/gitlab-to-codecommit-sync/SKILL.md) | GitLab の指定ブランチの最新内容を CodeCommit の指定ブランチに物理反映 |
| [branch-revert-replace](skills/branch-revert-replace/SKILL.md) | 指定ブランチの内容で置き換え先ブランチを置き換えるための revert ブランチを作成・検証 |
| [evidence-capture](skills/evidence-capture/SKILL.md) | 公式ドキュメントをヘッドレスブラウザで撮影し、ルール単位とドキュメント単位の根拠資料を作成 |
| [evidence-html](skills/evidence-html/SKILL.md) | 調査ルールと公式原稿・キャプチャを印付きの単一HTMLにまとめる |
| [evidence-report](skills/evidence-report/SKILL.md) | 調査結果と結論を冒頭に示し、公式ドキュメントの根拠をキャプチャ枠・吹き出しで示すHTMLレポートを作成 |

CodeCommit/GitLab 系の4スキルは組で使います。先に `codecommit-gitlab-workspace-init` でワークスペースに `tools/` を配置してから、ほかの3つを使います。

## インストール

Node.js 22.20 以降が必要です。

このカタログ内のスキルを直接インストールするには、次を実行します。

```powershell
npx.cmd skills add befoot1242/agent-skills
```

このカタログ内のスキルと、`sources.json` に記載した外部リポジトリのスキルをまとめてインストールするには、リポジトリを clone して `install.ps1` を実行します。

```powershell
git clone https://github.com/befoot1242/agent-skills.git
cd agent-skills
.\install.ps1
```

既定ではユーザー共通（グローバル）にインストールし、各参照元について、インストールするスキルとエージェントを選択します。現在のプロジェクトにインストールする場合は、対象プロジェクトのディレクトリから `-Project` を付けて実行します。

Windows PowerShell で `npx` の実行がポリシーにより拒否される場合に備え、スクリプトは `npx.cmd` を使います。

```powershell
& 'C:\path\to\agent-skills\install.ps1' -Project
```

`npx skills add` は、別のリポジトリを依存先として自動では取得しません。`install.ps1` は `sources.json` を読み込み、各参照元に対して CLI を実行します。外部スキルの内容はこのリポジトリにコピーせず、元のリポジトリからインストールします。

## スキルを追加する

`skills/` の下にディレクトリを作成し、必須の frontmatter 項目 `name` と `description` を含む `SKILL.md` を配置します。例: `skills/my-skill/SKILL.md`

## 外部の参照元を追加する

`sources.json` には外部リポジトリを GitHub の `owner/repo` 形式で追加します。このリポジトリ内のスキルは自動でインストール対象になるため、`sources.json` への追加は不要です。インストーラーの実行時に、外部リポジトリから導入するスキルとエージェントを選択できます。
