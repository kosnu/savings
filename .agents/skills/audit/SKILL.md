---
name: audit
description: Analyze findings, corrections, and fix instructions about implemented work, including chat feedback before Ship or without a PR. Use also for explicit Audit requests.
---

# Audit

Start when feedback identifies a problem or requests a correction to implemented work, or when the user requests Audit. Ordinary chat and review findings qualify without naming a skill. A request to review a diff for new findings follows the code review policy.
Apply [エージェント中心の開発](../../../docs/ai-driven-development/workflow.md) and
[Audit policy](../../../docs/harness/policies/audit.md).
Before analysis, resolve the target and retrieve current findings following
[Audit policy](../../../docs/harness/policies/audit.md#audit).
Honor an explicit target. Otherwise retain the current Task and its local or shipped deliverable, even if another Issue was edited more recently.
Read the current Intent, authority, decisions, and verification or review evidence from the conversation and local changes. Include Issue, PR, and delivery references when available.
Test the finding against the Intent, diff, and observed behavior. Evaluate the proposed remedy separately and explain the evidence for adopting, changing, or declining it. Preserve resolved status.
Development-process retrospection belongs to [Retrospective](../../../docs/harness/policies/retrospective.md)
after Merge / Close; do not search for process improvements during Audit.
Present evidence, causes or uncertainty, concrete proposals, finite targets, and validation.
Before presenting the result, apply [analysis-result review](../../../docs/harness/policies/audit.md#分析結果のレビュー), address findings, and re-review affected conclusions. Include the three review conclusions and resolution status; never report unresolved evidence or decisions as cleared.
Present the reviewed handling plan before ending Audit. For a fix request, continue with the
delegated fix from the appropriate point in the [development cycle](../../../docs/ai-driven-development/workflow.md#サイクル), including verification, review, and Ship within scope.
Use the original request as authority for in-scope work. Guardrail and Intent improvements require manual approval.
Include the change/improvement decision and, for each target PR comment/thread, the reason,
evidence, proposed reply, Bot resolution conditions, and remaining work, following Audit policy.
Report the analysis in the PR or conversation. If this cycle already uses Core phase records, update its audit result. A task without records needs no backfilled design or audit file. Do not persist operation events, snapshots, Ship records, or command stdout/stderr; do not create a record-only commit. End analysis-only requests after presenting the result.
Carry out replies and completed Bot thread resolution after Audit when the original request delegates them or the user approves the presented actions. Follow Audit policy and Git Workflow, preserving explicit limits and unresolved work. No-change handling
requires no Task/approval event, empty commit, or improvement cycle; report read-back results. The audit result is analysis, not the next cycle Intent, execution instruction, or approval.
