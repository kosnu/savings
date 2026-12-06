---
name: audit
description: Analyze findings, corrections, and fix instructions about implemented work, including chat feedback before Ship or without a PR. Use also for explicit Audit requests.
---

# Audit

Start when feedback identifies a problem or requests a correction to implemented work, or when the user requests Audit. Ordinary chat and review findings qualify without naming a skill. A request to review a diff for new findings follows the code review policy.
Apply [エージェント中心の開発](../../../docs/ai-driven-development/workflow.md) and
[Audit policy](../../../docs/harness/policies/audit.md).
Resolve the target and analyze the findings under [Audit](../../../docs/harness/policies/audit.md#audit),
then apply the [analysis review](../../../docs/harness/policies/audit.md#分析結果のレビュー)
and [report format](../../../docs/harness/policies/audit.md#audit結果の報告形式).
Present the reviewed handling plan before ending Audit. For a fix request, continue with the
delegated fix from the appropriate point in the [development cycle](../../../docs/ai-driven-development/workflow.md#サイクル), including verification, review, and Ship within scope.
Use the original request as authority for in-scope work. Guardrail and Intent improvements require manual approval.
Include the change/improvement decision and, for each target PR comment/thread, the reason,
evidence, proposed reply, Bot resolution conditions, and remaining work, following Audit policy.
Report the analysis in the PR or conversation. If this cycle already uses Core phase records, update its audit result. A task without records needs no backfilled design or audit file. Do not persist operation events, snapshots, Ship records, or command stdout/stderr; do not create a record-only commit. End analysis-only requests after presenting the result.
Carry out replies and completed Bot thread resolution after Audit when the original request delegates them or the user approves the presented actions. Follow Audit policy and Git Workflow, preserving explicit limits and unresolved work. No-change handling
requires no Task/approval event, empty commit, or improvement cycle; report read-back results. The audit result is analysis, not the next cycle Intent, execution instruction, or approval.
