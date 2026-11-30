"""指定の失敗を読み取り専用で再現してから、同じ作業ディレクトリでCodexを起動する。"""

import argparse
import os
from pathlib import Path
import shlex
import subprocess
import sys


def observe(command, expected_exit, expected_line):
    # 起動失敗やsandbox自身の診断を、テストが出力した症状として採用しない。
    matched = expected_exit == 0
    with subprocess.Popen(
        command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
    ) as process:
        for line in process.stdout:
            if line.rstrip(b"\r\n") == expected_line:
                matched = True
        status = process.wait()
    if status != expected_exit or not matched:
        print(f"検証コマンドの終了コード {status}（期待値 {expected_exit}）。"
              f"指定の症状との一致: {matched if expected_exit else '対象外'}", file=sys.stderr)
        return 1
    return 0


def sandbox_check(command, expected_exit, expected_line):
    return subprocess.run([
        "codex", "sandbox", "--permission-profile", ":read-only", "--include-managed-config",
        "--", sys.executable, "-I", str(Path(__file__).resolve()), "--observe",
        str(expected_exit), expected_line, *command,
    ], stdin=subprocess.DEVNULL).returncode


def main(argv):
    if argv[:1] == ["--observe"]:
        return observe(argv[3:], int(argv[1]), os.fsencode(argv[2]))

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--expect-line", required=True, help="対象の失敗を識別する出力の1行（完全一致）")
    parser.add_argument("--exit-code", type=int, default=1, help="対象の失敗の終了コード（既定1）")
    parser.add_argument("--prompt", required=True, help="Codexに委任する修正依頼")
    parser.add_argument("check", nargs=argparse.REMAINDER, help="-- に続けて検証コマンドと引数を指定")
    args = parser.parse_args(argv)
    if args.check[:1] != ["--"] or len(args.check) < 2 or not args.prompt.strip():
        parser.error("修正依頼と -- に続く検証コマンドが必要です")
    if not 1 <= args.exit_code <= 125:
        parser.error("--exit-code は1から125の範囲で指定してください")
    if not args.expect_line.strip() or len(args.expect_line.splitlines()) != 1 or args.expect_line.endswith(("\r", "\n")):
        parser.error("--expect-line には対象の失敗を識別する1行を指定してください")

    command = args.check[1:]
    if sandbox_check(command, args.exit_code, args.expect_line):
        print("再現未確認。編集を開始せず終了します。", file=sys.stderr)
        return 1
    print("元の実装で指定の症状を確認しました。編集を開始します。", file=sys.stderr, flush=True)
    prompt = (args.prompt + "\n\n再現入口が編集前の実装で指定の症状を確認しました。"
              + "修正後の検証コマンドは " + shlex.join(command) + " です。")
    edit = subprocess.run(["codex", "exec", "--sandbox", "workspace-write", "-"],
                          input=prompt.encode("utf-8"))
    if edit.returncode:
        print("Codexが正常終了しなかったため修正は未確認です。", file=sys.stderr)
        return 1
    if sandbox_check(command, 0, ""):
        print("修正後の検証が成功しなかったため、修正は未確認です。", file=sys.stderr)
        return 1
    print("修正後の実装で同じ検証コマンドの成功を確認しました。", file=sys.stderr)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except OSError as error:
        sys.exit(f"実行できませんでした: {error}")
