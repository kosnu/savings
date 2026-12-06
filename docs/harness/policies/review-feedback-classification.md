---
title: Review Feedback Classification
doc_type: policy
status: accepted
area: repository
applies_to:
  - docs
  - apps/web
  - apps/api
topics:
  - review
  - pull-request
  - ai-driven-development
  - requirements
  - design
  - verification
when_to_read:
  - PRレビューコメントに対応するとき
  - 未解決review threadを確認するとき
  - レビュー指摘の局所修正とAuditでの改善提案を分けるとき
---

# Review Feedback Classification

指摘の妥当性を実際の差分と関連規則で判断し、症状と原因を分ける。
症状は局所defect、要求不足、設計問題、配信不具合など。原因は局所的な誤り、再利用できる
ガードレールの問題、未確定を区別する。policy不足、routing、読込・適用、機械検出漏れを
必要な証拠で調べ、推測だけで恒久的な制約を増やさない。

分類は[Audit](audit.md#audit)の判断材料にする。原因が未確定なら不足する証拠を示す。分類だけを理由にTaskを分けたり、委任済みの修正を止めたりしない。ガードレールの検証だけで製品の修正を完了扱いしない。

意図・完了条件・権限を変える判断はユーザーに確認し、出典と変更した判断をIssue・PR・会話に要約する。改善案とコメントごとの方針は[Audit結果](audit.md#audit結果の報告形式)に含め、[手動承認](audit.md#手動承認)を適用する。

変更要否と、実際の返信・解決状態を分けて分類する。threadごとの確認と対応は[Git Workflow](git-workflow.md#prレビュー対応)に従う。
