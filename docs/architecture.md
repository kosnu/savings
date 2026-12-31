---
title: Architecture Overview
doc_type: overview
status: accepted
area: repository
applies_to:
  - .
topics:
  - architecture
  - monorepo
  - project-structure
when_to_read:
  - リポジトリ全体の構成を確認するとき
  - アプリ間の役割分担を確認するとき
---

# Architecture Overview

このリポジトリはモノリポジトリ形式で、フロントエンド、バックエンド、運用用スクリプトを分離して管理しています。ここでは高レベルなディレクトリ構成と各領域の役割を簡潔に説明します。詳細な操作手順や実装の細かい説明は各サブプロジェクトの README を参照してください。

## ルート構成（要旨）

- apps/ — アプリケーション群
  - apps/web/ — React + TypeScript + Vite フロントエンド（UI、Storybook、Vitest 等）
    詳細: [apps/web/README.md](../apps/web/README.md)
  - apps/api/ — Supabase (DB migrations, Auth config)
    詳細: [apps/api/README.md](../apps/api/README.md)
  - apps/mcp/ — MCPサーバー（外部クライアントとの連携）
    詳細: [apps/mcp/README.md](../apps/mcp/README.md)
- docker/ — Docker 用イメージと設定（現在未使用）
- docs/ — リポジトリ全体のドキュメント（このファイルを含む）
- tools/ — リポジトリ所有の開発・検証CLI（`tools/harness/checker/`はGo製Harness checker）
- その他: CI ワークフロー、タスクランナー、環境設定ファイル（.env 等）

## 開発フローのポイント（短く）

- 依存関係のインストールはリポジトリルートで `pnpm install` を実行し、各アプリは `pnpm workspace` 配下のパッケージとして扱うこと。参照: [apps/web/README.md](../apps/web/README.md)
- ローカルで Supabase（Auth / DB）を使う場合はリポジトリルートで `pnpm run api:start` を実行してから Web アプリを起動する。

## ドキュメントの参照先

- [インフラ構成と運用](infrastructure/overview.md)
- [文書の配置先](harness/policies/documentation-policy.md#配置先)
- フロントエンド（開発・テスト・Storybook）: [apps/web/README.md](../apps/web/README.md)
- リポジトリ全体のトップ説明: [README.md](../README.md)

必要に応じて各 README の「セットアップ」や「テスト」セクションを参照してください。運用上の注意（シークレット管理、CI 設定、エミュレータ要件等）は各アプリケーションの README にまとめています。
