import os
from pathlib import Path
import subprocess
import sys
import tempfile
import textwrap
import unittest


ENTRY = Path(__file__).resolve().parents[1] / "reproduce_fix.py"
SYMPTOM = "Expected period total 90, received 40"


class ReproduceFixTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.state = self.root / "original input"
        self.edited = self.root / "editor-started"
        self.state.write_text("original")
        (self.root / "check.py").write_text(textwrap.dedent(f"""\
            from pathlib import Path
            import sys
            state = Path(sys.argv[1]).read_text()
            if state == "fixed":
                print({SYMPTOM!r})
                sys.exit(0)
            message = {SYMPTOM!r}
            if state == "other":
                message = "different failure"
            elif state == "partial":
                message = "unrelated diagnostic quoting: " + message
            print(message, file=sys.stderr)
            sys.exit(2 if state == "wrong-exit" else 1)
        """))
        # Codexの起動だけを差し替え、検証コマンドと入口は別プロセスで実行する。
        cli = self.root / "codex"
        cli.write_text("#!" + sys.executable + "\n" + textwrap.dedent("""\
            from pathlib import Path
            import os, sys
            args = sys.argv[1:]
            if args[0] == "sandbox":
                assert args[:5] == ["sandbox", "--permission-profile", ":read-only", "--include-managed-config", "--"]
                if os.environ.get("NO_SANDBOX"):
                    sys.exit(1)
                os.execv(args[5], args[5:])
            assert args == ["exec", "--sandbox", "workspace-write", "-"]
            assert "修正依頼" in sys.stdin.read()
            Path("editor-started").touch(exist_ok=False)
            mode = os.environ.get("EDITOR_RESULT", "fix")
            if mode == "fix":
                Path("original input").write_text("fixed")
            sys.exit(1 if mode == "error" else 0)
        """))
        cli.chmod(0o755)

    def run_entry(self, *, code=1, check="check.py", **env):
        return subprocess.run([
            sys.executable, "-I", str(ENTRY), "--expect-line", SYMPTOM,
            "--exit-code", str(code), "--prompt", "修正依頼", "--",
            sys.executable, check, self.state.name,
        ], cwd=self.root, env={**os.environ, "PATH": str(self.root) + os.pathsep + os.environ["PATH"], **env},
            capture_output=True, text=True, timeout=20)

    def test_expected_failure_opens_editor_and_rechecks(self):
        self.state.write_text("wrong-exit")
        result = self.run_entry(code=2)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue(self.edited.exists())
        self.assertEqual(self.state.read_text(), "fixed")

    def test_original_must_fail_with_named_symptom_and_exit(self):
        for state in ("fixed", "other", "partial", "wrong-exit"):
            with self.subTest(state=state):
                self.state.write_text(state)
                self.assertNotEqual(self.run_entry().returncode, 0)
                self.assertFalse(self.edited.exists())
                self.assertEqual(self.state.read_text(), state)

    def test_missing_check_or_sandbox_keeps_editor_closed(self):
        for options in ({"check": "missing.py"}, {"NO_SANDBOX": "1"}):
            with self.subTest(options=options):
                self.assertNotEqual(self.run_entry(**options).returncode, 0)
                self.assertFalse(self.edited.exists())

    def test_editor_failure_is_incomplete(self):
        result = self.run_entry(EDITOR_RESULT="error")
        self.assertNotEqual(result.returncode, 0)
        self.assertTrue(self.edited.exists())
        self.assertIn("Codexが正常終了しなかった", result.stderr)

    def test_successful_editor_without_fix_is_incomplete(self):
        result = self.run_entry(EDITOR_RESULT="unchanged")
        self.assertNotEqual(result.returncode, 0)
        self.assertTrue(self.edited.exists())
        self.assertIn("修正後の検証が成功しなかった", result.stderr)
