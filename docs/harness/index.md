---
title: Harness Documentation Index
doc_type: overview
status: draft
area: repository
applies_to:
  - AGENTS.md
  - docs
  - docs/harness
topics:
  - ai-driven-development
  - agentic-coding
  - agent-guidance
  - documentation
  - harness-engineering
when_to_read:
  - AI agent向けのリポジトリ構造やドキュメント体系を設計するとき
  - AGENTS.mdを薄い入口として整理するとき
  - docsをagentが辿れる記録システムとして整備するとき
---

# Harness Documentation Index

`docs/harness/` は、AI agent が作業時に参照するガードレール文書と索引を置きます。

ここには、agent が実際に参照するpolicy、domain rule、探索メタデータ、ルールマップを置きます。
開発方法と基盤・改善活動の呼び分けは[用語と命名指針](../ai-driven-development/glossary.md)を参照します。
実行基盤のツールは`tools/harness/`に配置します。

ハーネスエンジニアリングの採用判断は [../adr/0001-adopt-harness-engineering.md](../adr/0001-adopt-harness-engineering.md) に、ルールグラフと関連参照 edge の採用判断は [../adr/0002-adopt-agent-rule-graph.md](../adr/0002-adopt-agent-rule-graph.md) に置きます。

## 構成

- [Copilotのレビュー設定](copilot-code-review.md): レビュー入口の採用理由と復旧手順。
- [rule-map.json](./rule-map.json): 作業対象に応じて読むべき Markdown へ案内する初期索引。
- [policies/](./policies/): Git、code review、review feedback、transaction boundary、temporal data、documentation policy など、agent が守るリポジトリ横断の運用ルール。
- [domain/](./domain/): 金額、支払い、カテゴリ、月予算など、agent が仕様判断や実装判断で参照するドメインルール。
- [contracts/](./contracts/): ドメインルールから分離して機能タスクが更新できる、属性一覧などの機械可読contract。

## 使い方

[rule-map.json](./rule-map.json) は、作業対象から読むべき正本へ案内する索引です。
[文書の選択と依存・競合の扱い](./policies/documentation-policy.md#現行ルールの選択)に従います。
レビューでは[必須参照と追加探索](./policies/code-review.md#文脈取得とレビュー権限)も適用します。

## Rule Map Semantics

フィールドの用途、必須の依存、任意の併読、競合の扱いは[現行ルールの選択](./policies/documentation-policy.md#現行ルールの選択)が正本です。

## Selected Subgraph

索引の選択結果だけで、追加の正本・関連コードの確認が不要とは判断しません。[変更範囲とレビュー](../ai-driven-development/change-coverage.md)に従います。

## Provenance

適用した規則と確認結果は、[レビュー結果](./policies/code-review.md#レビュー結果)の形式で既存のPR・Issue・会話に示します。専用の台帳は作りません。

## 他のdocsとの関係

`docs/harness/` は、既存の `docs/` を置き換えません。

- [docs/ai-driven-development/](../ai-driven-development/overview.md): AI駆動開発の考え方と現行の運用契約。工程・記録形式・権限境界は対応する正本が所有します。
- `docs/harness/policies/`: リポジトリ横断の運用ガードレール。
- `docs/harness/domain/`: ドメイン判断のガードレール。
- `apps/*/docs/`: アプリ固有のADR、設計判断、実装方針。

`docs/harness/` は、agent が読むべきガードレールの正本と、それ以外の docs を含めて辿るための索引を持ちます。`docs/ai-driven-development/` や `apps/*/docs/` は責務が異なるため移動せず、[rule-map.json](./rule-map.json) から `file` で参照します。

## 配置基準

次に該当する文書は `docs/harness/` に置きます。

- agent が作業時に守る policy、rule、domain constraint。
- agent が読むべき文書を選択する索引、ルールマップ、探索プロトコルそのもの。
- Markdown のルールを lint、CI、tests、scripts へ昇格する判断基準。
- 恒久ルールが参照し、機能タスクで同期更新する機械可読なドメインcontract。

次に該当する文書は `docs/harness/` に置きません。

- 個別機能の要求や設計の記録。
- 特定アプリに閉じたcomponent、DB、API、UIの設計判断。
- ハーネスエンジニアリングやルールグラフの採用判断。

[文書の配置先](policies/documentation-policy.md#配置先)に従い、必要に応じて `docs/harness/rule-map.json` から参照します。
