---
name: guardrail-improvement
description: Execute manually approved Audit improvements or PR comment replies and completed Bot thread resolution within the existing development Task.
---

# Guardrail improvement

Match each operation and target to the user's [approval or existing delegation](../../../docs/harness/policies/audit.md#手動承認).
An Audit finding alone grants no permission.

- For approved [improvements](../../../docs/harness/policies/audit.md#改善), stay in the same Task, apply only the approved scope and resume the [development cycle](../../../docs/ai-driven-development/workflow.md#サイクル) with the updated Intent and guardrails.
- For authorized [comment handling](../../../docs/harness/policies/audit.md#分析後のコメント対応), follow [Git Workflow](../../../docs/harness/policies/git-workflow.md#prレビュー対応) through read-back. Reply and resolve completed Bot threads within scope even when no code change is needed. Leave unfinished threads open.
