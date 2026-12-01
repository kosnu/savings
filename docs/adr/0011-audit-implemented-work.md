---
title: ADR 0011 実装済みの成果への指摘をAuditから扱う
doc_type: adr
status: accepted
area: repository
applies_to:
  - docs/ai-driven-development
  - docs/harness/policies/audit.md
topics:
  - ai-driven-development
  - audit
when_to_read:
  - Auditの開始条件と開発サイクルへの復帰を見直すとき
---

# ADR 0011 実装済みの成果への指摘をAuditから扱う

## Context

Ship前のチャットとShip後のPRでは、同じ実装への指摘でも扱う工程が異なっていた。修正方法を指定された場合にも、実際の問題とその方法の妥当性を編集前に判断する必要がある。

## Decision

[ADR 0009](0009-rebuild-aidd-v4.md)のうち、Auditの開始時点を実装済みの成果への指摘・修正指示を受けた時点に広げる。[Auditの開始条件](../harness/policies/audit.md#audit)を通常のチャットとレビュー対応にも適用する。

## Consequences

直接修正は、Ship前なら同じサイクル、Ship後なら同じTaskの次サイクルで行う。分析と実行の権限は元の委任に照らして判断する。復帰先と必要な検証・レビューは[開発サイクル](../ai-driven-development/workflow.md#サイクル)に従う。
