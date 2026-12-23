---
title: エージェント中心の開発の変更範囲とレビュー
doc_type: policy
status: accepted
area: repository
applies_to:
  - tools/harness
  - docs/ai-driven-development
topics:
  - ai-driven-development
  - aidd-v4
when_to_read:
  - 開発基盤の変更範囲とレビューを判断または変更するとき
---

# エージェント中心の開発の変更範囲とレビュー

変更の意味から、正本、索引、実装、CLI、host入口、CI、検証のうち同期が必要な面を判断する。
データ形式・入出力契約の変更では、[Code Review Policyの確認基準](../../.agents/skills/code-review/references/code-review.md#レビューで確認する内容)を適用し、生成側と利用側を同期対象と検証範囲へ含める。
全Taskに固定の台帳やID体系を要求しない。判断した範囲と省略理由は既存Issue・PR・会話の判断またはレビュー要約に絞って示す。
通常の証拠は対象差分・検証結果・既存PRまたは会話に集約する。引き継ぎに工程記録を使う条件は[Workflow](workflow.md#intentと実行権限)に従う。操作ごとの履歴、全ファイルsnapshot、コマンド生出力は保存しない。

[現行ルールの選択](../harness/policies/documentation-policy.md#現行ルールの選択)に従い、ADRで決めた現行の条件は責務ある正本へ反映する。索引の選択結果と実際に本文を適用した結果を照合する。過去のADRやTaskは[履歴の扱い](../harness/policies/documentation-policy.md#現行仕様と履歴)に従う。

代表pathの選択結果、実際の呼出経路、旧実装への残存参照を確認し、
[レビュー形式](../../.agents/skills/code-review/references/code-review.md#レビュー結果)で適用規則と未解決事項を記録する。
