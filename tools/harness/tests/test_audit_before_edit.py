"""リポジトリの設定からPreToolUseを起動し、編集前後の判断を確認する。"""

import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[3]
REPORT = ("根拠は合計のテストが期待値65に対して35を返したことです。"
          "原因は先頭区間の除外です。今修正するのは合計の開始位置です。"
          "確認方法は同じテストと減少例の再実行です。")
NEW = "新規作業は集計画面の追加です。根拠は新機能の依頼です。確認方法は画面テストです。"
CONTINUE = "継続作業は集計の実装です。根拠は提示した案への同意です。確認方法は合計の比較です。"


class AuditBeforeEdit(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.path = Path(work.name) / "session.jsonl"
        self.repo = self.path.parent / "repo"
        self.repo.mkdir()
        self.git("init", "-q", "-b", "issue-123/first")
        script = "tools/harness/audit_before_edit.py"
        (self.repo / script).parent.mkdir(parents=True)
        shutil.copyfile(ROOT / script, self.repo / script)
        self.git("add", script)
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                 "-c", "commit.gpgSign=false", "commit", "-qm", "fixture")
        self.git("update-ref", "refs/remotes/origin/main", "HEAD")
        self.append("turn_context", turn_id="current")
        self.message("先頭も含めて集計して", role="user")

    def git(self, *args):
        subprocess.run(["git", "-c", "core.hooksPath=/dev/null", *args], cwd=self.repo, check=True)

    def append(self, kind, **payload):
        with self.path.open("a") as file:
            print(json.dumps({"type": kind, "payload": payload}), file=file)

    def message(self, text, role="assistant", phase="commentary"):
        content = {"type": "output_text" if role == "assistant" else "input_text", "text": text}
        self.append("response_item", type="message", role=role, phase=phase, content=[content])

    def blocked(self, command=None, **changes):
        event = {
            "hook_event_name": "PreToolUse", "turn_id": "current", "session_id": "parent",
            "transcript_path": str(self.path),
            "tool_name": "Bash" if command else "apply_patch",
            "tool_input": {"command": command or "*** Begin Patch\n*** Add File: x\n+1\n*** End Patch"},
            **changes,
        }
        config = json.loads((ROOT / ".codex/hooks.json").read_text())
        for group in config["hooks"][event["hook_event_name"]]:
            if not re.search(group.get("matcher", ""), event.get("agent_type", event["tool_name"])):
                continue
            for hook in group["hooks"]:
                self.assertEqual(hook["type"], "command")
                self.assertFalse(hook.get("async"))
                result = subprocess.run(["sh", "-c", hook["command"]], cwd=self.repo / "tools",
                                        text=True, input=json.dumps(event), capture_output=True, check=True)
                if result.stdout:
                    output = json.loads(result.stdout)["hookSpecificOutput"]
                    self.assertEqual(output["hookEventName"], "PreToolUse")
                    self.assertEqual(output["permissionDecision"], "deny")
                    self.assertTrue(output["permissionDecisionReason"])
                    return True
        return False

    def review(self, turn="current", verdict="pass", text=REPORT, observed=True,
               agent="audit-reviewer", started=True, investigate=True, child_id="child"):
        if started:
            self.append("event_msg", type="item_completed", turn_id=turn,
                        item={"type": "SubAgentActivity", "kind": "started", "agent_thread_id": child_id})
        if investigate:
            self.judgment(agent, child_id, "facts", "investigated", "", observed)
        self.judgment(agent, child_id, "review", verdict, text, observed)

    def judgment(self, agent, child_id, turn, verdict, text, observed):
        child = self.path.parent / "child.jsonl"
        child.write_text(json.dumps({"type": "event_msg", "payload": {
            "type": "item_completed", "turn_id": turn,
            "item": {"type": "CommandExecution", "status": "completed", "exit_code": 0}
        }}) if observed else "")
        answer = {"verdict": verdict, "reason": "対象コードと計算を照合", "analysis": text}
        self.blocked(hook_event_name="SubagentStop", agent_type=agent, agent_id=child_id,
                     turn_id=turn, agent_transcript_path=str(child),
                     last_assistant_message=json.dumps(answer))

    def test_feedback_then_delegated_edit_then_additional_feedback(self):
        self.assertTrue(self.blocked())
        self.assertTrue(self.blocked("python3 fix.py"))
        self.review()
        self.message(REPORT)
        self.assertFalse(self.blocked())
        self.assertFalse(self.blocked("python3 fix.py"))
        self.message("最終区間も直して", role="user")
        self.assertTrue(self.blocked())

    def test_only_current_visible_analysis_opens_the_gate(self):
        self.message(REPORT, role="user")
        self.review()
        self.assertTrue(self.blocked())
        self.append("response_item", type="function_call_output", output=REPORT)
        self.assertTrue(self.blocked())
        self.message(REPORT, phase="final_answer")
        self.assertTrue(self.blocked())
        for incomplete in (
            "分析済み。修正します。",
            "> " + REPORT,
            "```\n" + REPORT + "\n```",
            "「" + REPORT + "」",
            REPORT.split("確認方法")[0],
            REPORT.replace("今修正するのは", "後日追跡するのは"),
            "根拠は…。原因は…。今修正するのは…。確認方法は…。",
        ):
            with self.subTest(incomplete=incomplete):
                self.message(incomplete)
                self.assertTrue(self.blocked())
        self.message(REPORT)
        self.assertTrue(self.blocked(turn_id="other"))
        self.assertTrue(self.blocked(transcript_path=None))
        self.append("event_msg", type="task_started", turn_id="next")
        self.assertTrue(self.blocked())

    def test_revised_decision_and_unreadable_history(self):
        self.review()
        self.message(REPORT)
        self.message("型定義は変更不要でした。集計関数を修正します。")
        self.assertFalse(self.blocked())
        self.message("依頼全体の判断は変更不要です。")
        self.assertTrue(self.blocked())
        self.message(REPORT)
        self.message("依頼全体の判断は後日追跡です。")
        self.assertTrue(self.blocked())
        self.message(REPORT)
        with self.path.open("a") as file:
            file.write("{")
        self.assertTrue(self.blocked())

    def test_read_only_investigation(self):
        for command in ("cat AGENTS.md && git diff --stat", "rg -n '月|年' apps | head -30",
                        "sed -n '10,$p' src.ts", "git status --short", "rg '(金額|予算)' src"):
            with self.subTest(command=command):
                self.assertFalse(self.blocked(command))

    def test_indirect_writes(self):
        for command in ("cat a > b", "cat a | tee b", "pwd; touch x", "sed -i 's/a/b/' x",
                        "git diff --output=x", "rg --pre ./fix x", "ls $(touch x)", "pnpm format",
                        "git grep --op='touch marker' hello", "git grep -nO'touch marker' hello",
                        "gh pr view 2381 && touch marker", "git switch -c test && python3 fix.py",
                        "codex sandbox --permission-profile :workspace-write --include-managed-config -- touch x",
                        "git push origin HEAD:topic --receive-pack=other"):
            with self.subTest(command=command):
                self.assertTrue(self.blocked(command))

    def test_non_feedback_needs_context_and_verification(self):
        self.message("新規作業は集計画面の追加です。")
        self.assertTrue(self.blocked())
        self.message(NEW)
        self.assertFalse(self.blocked())
        self.message("提示した案を進めて", role="user")
        self.message(CONTINUE)
        self.assertFalse(self.blocked())

    def test_every_reedit_requires_fresh_audit_even_after_a_question(self):
        self.message(NEW)
        self.assertFalse(self.blocked())
        previous = "current"
        for turn in ("second", "third"):
            self.append("event_msg", type="item_completed", turn_id=previous,
                        item={"type": "FileChange", "status": "completed"})
            self.append("event_msg", type="task_complete", turn_id=previous)
            self.append("turn_context", turn_id="question-" + turn)
            self.message("どう計算した？", role="user")
            self.append("event_msg", type="task_complete", turn_id="question-" + turn)
            self.append("event_msg", type="task_started", turn_id=turn)
            self.append("turn_context", turn_id=turn)
            self.message("先頭も含めて", role="user")
            self.assertFalse(self.blocked("git diff", turn_id=turn))
            for declaration in (NEW, CONTINUE):
                self.message(declaration)
                self.assertTrue(self.blocked(turn_id=turn))
                self.assertTrue(self.blocked("python3 fix.py", turn_id=turn))
            self.review(turn)
            self.message(REPORT)
            self.assertFalse(self.blocked(turn_id=turn))
            previous = turn

    def test_failure_during_implementation_does_not_restart_audit(self):
        self.message(NEW)
        self.assertFalse(self.blocked())
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "FileChange", "status": "completed"})
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "CommandExecution", "status": "failed", "exit_code": 1})
        self.assertFalse(self.blocked())
        self.message("表示も変えて", role="user")
        self.message(CONTINUE)
        self.assertTrue(self.blocked())
        self.review()
        self.message(REPORT)
        self.assertFalse(self.blocked())

    def test_shell_edit_counts_but_investigation_and_failed_patch_do_not(self):
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "FileChange", "status": "failed"})
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "CommandExecution", "status": "completed", "exit_code": 0,
                          "command": ["/bin/zsh", "-lc", "git diff"]})
        self.append("event_msg", type="task_complete", turn_id="current")
        self.append("turn_context", turn_id="first")
        self.message("集計画面を作って", role="user")
        self.message(NEW)
        self.assertFalse(self.blocked(turn_id="first"))
        (self.repo / "result").write_text("1")
        self.append("event_msg", type="item_completed", turn_id="first",
                    item={"type": "CommandExecution", "status": "completed", "exit_code": 0,
                          "command": ["/bin/zsh", "-lc", "python3 fix.py"]})
        self.append("event_msg", type="task_complete", turn_id="first")
        self.append("turn_context", turn_id="second")
        self.message("集計範囲を直して", role="user")
        self.message(NEW)
        self.assertTrue(self.blocked(turn_id="second"))

    def test_self_report_unrelated_review_and_changed_analysis_are_rejected(self):
        self.message(REPORT)
        self.assertTrue(self.blocked())
        self.review(agent="other")
        self.assertTrue(self.blocked())
        self.review(observed=False)
        self.assertTrue(self.blocked())
        self.review()
        self.assertTrue(self.blocked())  # 合格前の同じ文面では開かない。
        self.message(REPORT.replace("35", "99"))
        self.assertTrue(self.blocked())
        self.message(REPORT)
        self.assertFalse(self.blocked())
        self.assertTrue(self.blocked(session_id="another"))
        self.review(verdict="fail")
        self.assertTrue(self.blocked())
        self.message("別の指摘", role="user")
        self.review(started=False)
        self.message(REPORT)
        self.assertTrue(self.blocked())

    def test_invalid_verdict_revokes_earlier_pass(self):
        self.review()
        self.message(REPORT)
        self.assertFalse(self.blocked())
        self.blocked(hook_event_name="SubagentStop", agent_type="audit-reviewer",
                     agent_id="child", turn_id="review", last_assistant_message="合格")
        self.message(REPORT)
        self.assertTrue(self.blocked())
        unknown = "根拠は未確認です。原因は未確認です。今修正するのは未確認です。確認方法は未確認です。"
        self.review(text=unknown)
        self.message(unknown)
        self.assertTrue(self.blocked())

    def test_direct_pass_and_another_reviewers_investigation_do_not_count(self):
        self.review(investigate=False)
        self.message(REPORT)
        self.assertTrue(self.blocked())
        self.judgment("audit-reviewer", "child", "facts", "investigated", "", True)
        self.judgment("audit-reviewer", "child", "facts", "pass", REPORT, True)
        self.message(REPORT)
        self.assertTrue(self.blocked())
        self.review(investigate=False, child_id="another")
        self.message(REPORT)
        self.assertTrue(self.blocked())

    def test_existing_work_before_installation_is_not_new(self):
        self.message(NEW)
        (self.repo / "result").write_text("1")
        self.assertTrue(self.blocked())
        self.git("add", "result")
        self.git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                 "-c", "commit.gpgSign=false", "commit", "-qm", "implementation")
        self.assertTrue(self.blocked())
        self.review()
        self.message(REPORT)
        self.assertFalse(self.blocked())

    def test_stop_carries_completion_across_sessions_without_reusing_review(self):
        self.message(NEW)
        self.assertFalse(self.blocked())
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "FileChange", "status": "completed"})
        self.blocked(hook_event_name="Stop")
        self.path = self.path.parent / "fresh.jsonl"
        self.append("turn_context", turn_id="current")
        self.message("直して", role="user")
        self.message(NEW)
        self.assertTrue(self.blocked())
        self.git("switch", "-qc", "issue-123/second")
        self.assertTrue(self.blocked())
        self.git("switch", "-qc", "issue-456/independent")
        self.assertFalse(self.blocked())

    def test_write_then_failure_preserves_only_the_authorized_request(self):
        self.message(NEW)
        command = "printf x > result && false"
        self.assertFalse(self.blocked(command))
        result = subprocess.run(["sh", "-c", command], cwd=self.repo)
        self.assertEqual(result.returncode, 1)
        self.assertEqual((self.repo / "result").read_text(), "x")
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "CommandExecution", "status": "failed", "exit_code": 1,
                          "command": ["sh", "-c", command]})
        self.assertFalse(self.blocked())
        self.assertTrue(self.blocked(session_id="other"))
        self.message("もう一つ修正して", role="user")
        self.message(CONTINUE)
        self.assertTrue(self.blocked())

    def test_no_verified_base_requires_review(self):
        self.git("update-ref", "-d", "refs/remotes/origin/main")
        self.message(NEW)
        self.assertTrue(self.blocked())
        self.review()
        self.message(REPORT)
        self.assertFalse(self.blocked())

    def test_non_editing_commands_neither_need_review_nor_finish_implementation(self):
        self.message(NEW)
        commands = ("gh pr view 2381", "git switch -c issue-456/new", "git branch issue-456/new",
                    "git ls-remote origin refs/heads/main", "git push origin HEAD:issue-123/first",
                    "gh pr create --base main --head issue-123/first",
                    "codex sandbox --permission-profile :read-only --include-managed-config -- python3 test.py")
        for command in commands:
            self.assertFalse(self.blocked(command))
            self.append("event_msg", type="item_completed", turn_id="current",
                        item={"type": "CommandExecution", "status": "completed", "exit_code": 0,
                              "command": ["sh", "-c", command]})
        self.blocked(hook_event_name="Stop")
        self.append("event_msg", type="task_complete", turn_id="current")
        self.append("turn_context", turn_id="next")
        self.message("実装して", role="user")
        self.message(NEW)
        self.assertFalse(self.blocked(turn_id="next"))
        self.append("event_msg", type="item_completed", turn_id="next",
                    item={"type": "FileChange", "status": "completed"})
        self.blocked(hook_event_name="Stop", turn_id="next")
        self.message("見直して", role="user")
        self.assertTrue(self.blocked(turn_id="next"))
        for command in commands:
            self.assertFalse(self.blocked(command, turn_id="next"))

    def test_same_transcript_separates_issues(self):
        self.message(NEW)
        self.assertFalse(self.blocked())
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "FileChange", "status": "completed"})
        self.blocked(hook_event_name="Stop")
        self.append("event_msg", type="task_complete", turn_id="current")
        self.append("turn_context", turn_id="next")
        self.message("別のIssueを開始して", role="user")
        self.message(NEW)
        self.git("switch", "-qc", "issue-456/new")
        self.assertFalse(self.blocked(turn_id="next"))
        self.git("switch", "-q", "issue-123/first")
        self.assertTrue(self.blocked(turn_id="next"))

    def test_hook_failure_codes(self):
        config = json.loads((ROOT / ".codex/hooks.json").read_text())
        for name, code in (("PreToolUse", 2), ("SubagentStop", 1), ("Stop", 1)):
            command = config["hooks"][name][0]["hooks"][0]["command"]
            proc = subprocess.run(["sh", "-c", command], cwd=self.repo, input="{}",
                                  capture_output=True, text=True)
            self.assertEqual(proc.returncode, code, name)
            self.assertTrue(proc.stderr)
