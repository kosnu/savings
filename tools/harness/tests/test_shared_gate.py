"""実際の共有設定・pre-commit・vpを一時Gitリポジトリで検証する。"""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


REPOSITORY = Path(__file__).resolve().parents[3]
GO_FIXTURE = "tools/harness/checker/shared_gate_fixture"
GO_FILE = f"{GO_FIXTURE}/main.go"
GO_HELPER = f"{GO_FIXTURE}/helper.go"
GOOD_GO = 'package main\n\nimport "fmt"\n\nfunc main() { fmt.Println("ok") }\n'
BAD_GO = 'package main\n\nimport "fmt"\n\nfunc main() { fmt.Printf("%d", "bad") }\n'


class SharedGateTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="shared gate ")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
        node = subprocess.run(
            ["node", "-p", "process.execPath"], cwd=REPOSITORY, env=self.env,
            capture_output=True, text=True, check=True, timeout=30,
        ).stdout.strip()
        self.env.update(
            GIT_CONFIG_NOSYSTEM="1",
            GIT_CONFIG_GLOBAL=os.devnull,
            GIT_TERMINAL_PROMPT="0",
            GOENV="off",
            GOWORK="off",
            GOFLAGS="",
            GOTOOLCHAIN="local",
            PATH=os.pathsep.join((str(REPOSITORY / "node_modules/.bin"), str(Path(node).parent), os.environ["PATH"])),
        )
        for command in ("git", "go", "gofmt", "node", "vp"):
            self.assertIsNotNone(shutil.which(command, path=self.env["PATH"]), command)
        # 設定とローカル依存の相対パスを保ち、追加・編集中のファイルも検証に使う。
        files = self.run_command(
            "git", "ls-files", "-z", "--cached", "--others", "--exclude-standard",
            "--deduplicate", "--", ":(top,exclude)node_modules", cwd=REPOSITORY,
        ).stdout
        for path in os.fsdecode(files).split("\0"):
            if not path:
                continue
            source = REPOSITORY / path
            if not (source.is_file() or source.is_symlink()):
                continue
            target = self.root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target, follow_symlinks=False)

        self.run_command("git", "init", "-q")
        # commit後のバックグラウンド処理と一時リポジトリの削除が競合するのを防ぐ。
        self.run_command("git", "config", "maintenance.auto", "false")
        self.run_command("git", "config", "user.name", "Shared Gate Test")
        self.run_command("git", "config", "user.email", "shared-gate@example.invalid")
        self.run_command("git", "config", "commit.gpgsign", "false")
        self.write(GO_FILE, GOOD_GO)
        self.write(GO_HELPER, "package main\n\nfunc helper() {}\n")
        self.write("note.txt", "before\n")
        self.write("remove.txt", "remove me\n")
        self.write(".git/info/exclude", "/node_modules\n")
        (self.root / "node_modules").symlink_to(REPOSITORY / "node_modules", target_is_directory=True)
        self.run_command("git", "add", ".")
        self.run_command("git", "-c", "core.hooksPath=/dev/null", "commit", "-qm", "fixture")
        self.run_command("git", "config", "core.hooksPath", ".vite-hooks")

    def write(self, path, content):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content)

    def run_command(self, *argv, success=True, cwd=None):
        result = subprocess.run(argv, cwd=cwd or self.root, env=self.env, capture_output=True, timeout=120)
        if success:
            self.assertEqual(result.returncode, 0, result.stdout.decode() + result.stderr.decode())
        return result

    def git_bytes(self, *args):
        return self.run_command("git", *args).stdout

    def commit(self, success=True):
        return self.run_command("git", "commit", "-qm", "exercise actual hook", success=success)

    def assert_blocked_and_restored(self, expected_error=b"fmt.Printf"):
        before = [self.git_bytes(*args) for args in (
            ("rev-parse", "HEAD"), ("diff", "--cached", "--binary"),
            ("diff", "--binary"), ("status", "--porcelain"), ("stash", "list"),
        )]
        result = self.commit(success=False)
        self.assertNotEqual(result.returncode, 0, "検査失敗でcommitが止まらない")
        self.assertIn(expected_error, result.stdout + result.stderr)
        after = [self.git_bytes(*args) for args in (
            ("rev-parse", "HEAD"), ("diff", "--cached", "--binary"),
            ("diff", "--binary"), ("status", "--porcelain"), ("stash", "list"),
        )]
        self.assertEqual(after, before, "失敗時にHEAD/index/未ステージ差分/stashを保持する")

    def test_check_and_preserve_unstaged(self):
        staged = GOOD_GO.replace('fmt.Println("ok")', 'fmt.Println("staged")')
        self.write(GO_FILE, staged)
        self.run_command("git", "add", GO_FILE)
        # 同じファイルの別hunkと、完全に未ステージの変更を保護する。
        unstaged = "\n// unstaged marker\n"
        self.write(GO_FILE, staged + unstaged)
        self.write("note.txt", "unstaged note\n")
        hidden_go = BAD_GO.replace("func main()", "func helper()")
        self.write(GO_HELPER, hidden_go)
        self.commit()
        self.assertEqual(self.git_bytes("show", "HEAD:" + GO_FILE), staged.encode())
        self.assertEqual((self.root / GO_FILE).read_bytes(), (staged + unstaged).encode())
        self.assertEqual(self.git_bytes("show", "HEAD:note.txt"), b"before\n")
        self.assertEqual((self.root / "note.txt").read_bytes(), b"unstaged note\n")
        self.assertEqual((self.root / GO_HELPER).read_text(), hidden_go)
        self.assertEqual(self.git_bytes("show", f"HEAD:{GO_HELPER}"), b"package main\n\nfunc helper() {}\n")
        self.assertEqual(self.git_bytes("diff", "--cached"), b"")
        self.assertEqual(self.git_bytes("stash", "list"), b"")

    def test_go_format_failure_blocks_commit_without_rewriting(self):
        staged = GOOD_GO.replace('fmt.Println("ok")', 'fmt.Println( "staged" )')
        self.write(GO_FILE, staged)
        self.run_command("git", "add", GO_FILE)
        self.write(GO_FILE, staged + "\n// unstaged marker\n")
        self.write("note.txt", "unstaged note\n")
        self.assert_blocked_and_restored(b"gofmt")

    def test_vet_failure_blocks_commit(self):
        self.write(GO_FILE, BAD_GO)
        self.run_command("git", "add", GO_FILE)
        self.write(GO_FILE, (self.root / GO_FILE).read_text() + "\n// unstaged marker\n")
        self.write("note.txt", "unstaged note\n")
        self.assert_blocked_and_restored()

    def seed_vet_failure(self):
        # 検証対象のcommitにはGo変更を含めず、module全体のvet実行を観測する。
        self.write(GO_FILE, BAD_GO)
        self.run_command("git", "add", GO_FILE)
        self.run_command("git", "-c", "core.hooksPath=/dev/null", "commit", "-qm", "invalid baseline")

    def test_non_go_runs_vet(self):
        self.seed_vet_failure()
        self.write("note.txt", "staged note\n")
        self.run_command("git", "add", "note.txt")
        self.assert_blocked_and_restored()

    def test_deletion_runs_vet(self):
        self.run_command("git", "rm", "remove.txt")
        self.commit()
        self.assertFalse((self.root / "remove.txt").exists())
        self.seed_vet_failure()
        self.run_command("git", "rm", "note.txt")
        self.assert_blocked_and_restored()

    def test_check_and_canonical_json(self):
        canonical = '{\n  "a": [\n    1,\n    2\n  ]\n}\n'
        formatted = '{\n  "a": [1, 2]\n}\n'
        self.write(".aidd/v4/fixture/task.json", canonical)
        self.write("example.json", formatted)
        self.run_command("git", "add", ".aidd", "example.json")
        self.commit()
        self.assertEqual(self.git_bytes("show", "HEAD:.aidd/v4/fixture/task.json"), canonical.encode())
        self.assertEqual((self.root / ".aidd/v4/fixture/task.json").read_bytes(), canonical.encode())
        self.assertEqual(self.git_bytes("show", "HEAD:example.json"), formatted.encode())
        self.assertEqual(self.git_bytes("status", "--porcelain"), b"")

    def test_format_failure_blocks_commit_without_rewriting(self):
        self.write("example.json", '{"a":[1,2]}\n')
        self.run_command("git", "add", "example.json")
        self.write("example.json", '{"a":[1,2],"unstaged":true}\n')
        self.write("note.txt", "unstaged note\n")
        self.assert_blocked_and_restored(b"example.json")

    def test_lint_failure_blocks_commit_without_rewriting(self):
        self.write("example.js", "export const equal = (left, right) => left === right\n")
        self.run_command("git", "add", "example.js")
        self.commit()
        self.write("example.js", "export const equal = (left, right) => left == right\n")
        self.run_command("git", "add", "example.js")
        self.assert_blocked_and_restored(b"eqeqeq")

    def test_feature_boundary_lint(self):
        (self.root / "apps/web/node_modules").symlink_to(REPOSITORY / "apps/web/node_modules", target_is_directory=True)
        features = "apps/web/src/features"
        entry = f"{features}/exampleConsumer/total.ts"
        self.write(f"{features}/exampleOwner/amount.ts", "export const amount = 1\n")
        self.write(f"{features}/exampleOwner/index.ts", 'export { amount } from "./amount"\n')
        for module, allowed in (("index", True), ("amount", False)):
            with self.subTest(module=module):
                self.write(entry, f'import {{ amount }} from "../exampleOwner/{module}"\n\nexport const total = amount\n')
                result = self.run_command(
                    "vp", "lint", Path(entry).relative_to("apps/web"),
                    cwd=self.root / "apps/web", success=allowed,
                )
                if not allowed:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(b"public-imports", result.stdout + result.stderr)

    def test_component_entry_lint(self):
        web = self.root / "apps/web"
        (web / "node_modules").symlink_to(REPOSITORY / "apps/web/node_modules", target_is_directory=True)
        for directory, source, allowed in (
            ("components/inputs/Field", 'export { Field } from "./Field"', True),
            ("features/example/Field", 'export type { Props } from "./Field.tsx"', True),
            ("features/example/Shadow", 'export { helper } from "./Shadow.ts"', False),
            ("features/example/Shadow", 'export { helper } from "./Shadow"', False),
            ("features/example", 'export { helper } from "./helper"', True),
            ("features/example/Field", 'export { helper } from "./helper"', False),
            ("components/inputs/Field", 'export * from "./helper"', False),
            ("app/Field", 'import { helper } from "./helper"\nexport { helper as Field }', False),
        ):
            with self.subTest(directory=directory, source=source):
                folder = f"apps/web/src/{directory}"
                entry = f"{folder}/index.ts"
                self.write(f"{folder}/{Path(directory).name}.tsx", "export type Props = string\nexport const Field = () => null\n")
                self.write(f"{folder}/helper.ts", "export const helper = 1\n")
                if Path(directory).name == "Shadow":
                    self.write(f"{folder}/Shadow.ts", "export const helper = 1\n")
                self.write(entry, source + "\n")
                result = self.run_command("vp", "lint", Path(entry).relative_to("apps/web"), cwd=web, success=allowed)
                if not allowed:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(b"component-entry", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
