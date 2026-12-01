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

- 実装済みの成果への指摘は[Audit](audit.md#audit)で分類し、判断の根拠と対応案を提示する。修正が必要な場合は、現在のIntentと権限の範囲で同じTaskの修正・再検証へ進む。
- 意図・完了条件・権限を変える判断はユーザーへ確認し、出典と変更した採用判断をIssue・PR・会話に要約する。
- 再利用可能な改善案は[Audit](audit.md)へ記録し、手動承認後に対象範囲だけを改善する。
- 原因未確定は不足する証拠を示す。分類自体をTask分割や、許可済み修正の中断理由にしない。

threadごとの解決状態を確認し、解決済みを未解決として報告しない。
局所defectの修正とその過程から得た改善案は区別する。ガードレール検証の成功はproduct修正の代替ではない。
変更不要の判断には理由と根拠を示し、Audit結果の対象コメントごとに返信・Bot thread解決の方針と残る論点を明記する。
その方針を提示した後は、[実行権限のあるコメント対応](audit.md#手動承認)を追加指示なしで行う。
対応済みの証拠と返信権限がある場合だけ返信する。解決権限のあるBot threadは、理由返信を含む対応の完了を確認してから解決する。
変更不要を返信済み・解決済みと混同せず、未完了threadは未解決のまま保持する。
[Git Workflow](git-workflow.md)と[エージェント中心の開発](../../ai-driven-development/workflow.md)を適用する。
