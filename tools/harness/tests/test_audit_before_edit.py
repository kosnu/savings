"""リポジトリの設定からPreToolUseを起動し、編集前後の判断を確認する。"""

import json
from pathlib import Path
import re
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
        self.append("turn_context", turn_id="current")
        self.message("先頭も含めて集計して", role="user")

    def append(self, kind, **payload):
        with self.path.open("a") as file:
            print(json.dumps({"type": kind, "payload": payload}), file=file)

    def message(self, text, role="assistant", phase="commentary"):
        content = {"type": "output_text" if role == "assistant" else "input_text", "text": text}
        self.append("response_item", type="message", role=role, phase=phase, content=[content])

    def blocked(self, command=None, **changes):
        event = {
            "hook_event_name": "PreToolUse", "turn_id": "current",
            "transcript_path": str(self.path),
            "tool_name": "Bash" if command else "apply_patch",
            "tool_input": {"command": command or "*** Begin Patch\n*** Add File: x\n+1\n*** End Patch"},
            **changes,
        }
        config = json.loads((ROOT / ".codex/hooks.json").read_text())
        for group in config["hooks"]["PreToolUse"]:
            if not re.search(group["matcher"], event["tool_name"]):
                continue
            for hook in group["hooks"]:
                self.assertEqual(hook["type"], "command")
                self.assertFalse(hook.get("async"))
                result = subprocess.run(["sh", "-c", hook["command"]], cwd=ROOT / "tools",
                                        text=True, input=json.dumps(event), capture_output=True, check=True)
                if result.stdout:
                    output = json.loads(result.stdout)["hookSpecificOutput"]
                    self.assertEqual(output["hookEventName"], "PreToolUse")
                    self.assertEqual(output["permissionDecision"], "deny")
                    self.assertTrue(output["permissionDecisionReason"])
                    return True
        return False

    def test_feedback_then_delegated_edit_then_additional_feedback(self):
        self.assertTrue(self.blocked())
        self.assertTrue(self.blocked("python3 fix.py"))
        self.message(REPORT)
        self.assertFalse(self.blocked())
        self.assertFalse(self.blocked("python3 fix.py"))
        self.message("最終区間も直して", role="user")
        self.assertTrue(self.blocked())

    def test_only_current_visible_analysis_opens_the_gate(self):
        self.message(REPORT, role="user")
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
        self.message(REPORT)
        self.message("追加確認の結果、変更不要と判断しました。")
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
                        "git diff --output=x", "rg --pre ./fix x", "ls $(touch x)", "pnpm format"):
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
            self.message(REPORT)
            self.assertFalse(self.blocked(turn_id=turn))
            previous = turn

    def test_failure_during_implementation_does_not_restart_audit(self):
        self.message(NEW)
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "FileChange", "status": "completed"})
        self.append("event_msg", type="item_completed", turn_id="current",
                    item={"type": "CommandExecution", "status": "failed", "exit_code": 1})
        self.assertFalse(self.blocked())
        self.message("表示も変えて", role="user")
        self.message(CONTINUE)
        self.assertTrue(self.blocked())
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
        self.append("event_msg", type="item_completed", turn_id="first",
                    item={"type": "CommandExecution", "status": "completed", "exit_code": 0,
                          "command": ["/bin/zsh", "-lc", "python3 fix.py"]})
        self.append("event_msg", type="task_complete", turn_id="first")
        self.append("turn_context", turn_id="second")
        self.message("集計範囲を直して", role="user")
        self.message(NEW)
        self.assertTrue(self.blocked(turn_id="second"))
