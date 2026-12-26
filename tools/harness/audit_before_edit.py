"""今回の依頼への対応判断を会話に提示するまで、Codexの編集を止める。"""

import json
import re
import shlex
import sys


GUIDE = (
    "編集前に今回の依頼を分類してください。実装済みの成果への指摘は「〇〇して」でも "
    "docs/harness/policies/audit.md に従い、調査・レビュー後に会話の進捗で "
    "「根拠は…」「原因は…（未確定なら不足資料）」「今修正するのは…」「確認方法は…」"
    "を具体的に示してください。修正の委任がなければ分析で終了します。"
    "実装完了後の再編集では毎回この分析が必要です。"
    "初回実装中の新規作業または提示済みの案の継続に限り、原因と今修正の代わりに"
    "「新規作業は…」または「継続作業は…」と対象を示します。"
    "調査には cat、rg、git diff 等の単純な読み取りコマンドを使えます。"
)


def read_only(command):
    # 書き込み語の列挙では、未登録のスクリプトや複合コマンドが通る。
    # 単一引用符内の検索式やsedの範囲指定では展開されない。
    unquoted = command if '"' in command or "\\" in command else re.sub(r"'[^']*'", "", command)
    if re.search(r"[\n\r<>$`\\()]", unquoted):
        return False
    lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|")
    lexer.whitespace_split = True
    lexer.commenters = ""
    args = []
    for token in lexer:
        if token in (";", "&&", "|", "||"):
            if not simple_read(args):
                return False
            args = []
        else:
            args.append(token)
    return simple_read(args)


def simple_read(args):
    if not args or any(re.fullmatch(r"[;&|]+", arg) for arg in args):
        return False
    if args[0] == "git" and len(args) > 1:
        return (args[1] in {"diff", "show", "log", "status", "rev-parse", "ls-files", "grep", "blame"}
                and not any(a.startswith(("--out", "--ext", "--exec", "--open", "-O"))
                            for a in args[2:]))
    if args[0] == "sed":
        return (len(args) >= 3 and args[1] == "-n"
                and re.fullmatch(r"\d+(,(\d+|\$))?p", args[2])
                and all(not path.startswith("-") for path in args[3:]))
    if args[0] == "rg":
        return not any(a.startswith(("--pre", "--hostname-bin")) for a in args[1:])
    return args[0] in {"pwd", "ls", "cat", "head", "tail", "wc", "nl", "grep", "stat"}


def presented(text, audit_required):
    # 規約の例やツール出力を引用しただけでは解除しない。
    text = re.sub(r"```[\s\S]*?(?:```|$)", "", text)
    text = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith(">"))

    def detail(label):
        return re.search(r"(?:^|[。\n])\s*" + label + r"は[ \t、]*[^\s。、…「」.]+", text)

    if not detail("根拠") or not detail("確認方法"):
        return False
    if audit_required or "原因は" in text or "今修正" in text:
        return bool(detail("原因") and detail("今修正するの"))
    return bool(detail("新規作業") or detail("継続作業"))


def edit_completed(item, ready):
    if item.get("status") != "completed":
        return False
    if item["type"] == "FileChange":
        return True
    if not ready or item["type"] != "CommandExecution" or item.get("exit_code") != 0:
        return False
    # シェル経由の変更にはFileChangeがない。読み取りと判定できない成功を含める。
    argv = item["command"]
    command = argv[-1] if len(argv) == 3 and argv[1] in ("-lc", "-c") else shlex.join(argv)
    try:
        return not read_only(command)
    except ValueError:
        return True


def current_result(event):
    turn = None
    edited = audit_required = requested = ready = False
    with open(event["transcript_path"], encoding="utf-8") as transcript:
        for line in transcript:
            entry = json.loads(line)
            item = entry["payload"]
            if entry["type"] == "turn_context" or (
                entry["type"] == "event_msg" and item.get("type") == "task_started"
            ):
                if turn != item["turn_id"]:
                    turn = item["turn_id"]
                    edited = requested = ready = False
            elif entry["type"] == "event_msg" and turn and item.get("turn_id") == turn:
                if item["type"] == "item_completed":
                    edited = edited or edit_completed(item["item"], ready)
                elif item["type"] in ("task_complete", "turn_aborted"):
                    if item["type"] == "task_complete" and edited:
                        audit_required = True
                    turn = None
                    edited = requested = ready = False
            elif turn and entry["type"] == "response_item" and item.get("type") == "message":
                if item["role"] == "user":
                    # 同じターンへの追加指摘にも、直前の分析を流用しない。
                    audit_required = audit_required or edited
                    requested, ready = True, False
                elif requested and item["role"] == "assistant" and item.get("phase") == "commentary":
                    text = "".join(c["text"] for c in item["content"] if c["type"] == "output_text")
                    if presented(text, audit_required):
                        ready = True
                    elif "変更不要" in text or "後日追跡" in text:
                        ready = False
    return ready and turn == event["turn_id"]


def main():
    try:
        event = json.load(sys.stdin)
        if event["tool_name"] == "Bash" and read_only(event["tool_input"]["command"]):
            return
        if current_result(event):
            return
        reason = GUIDE
    except (ValueError, KeyError, OSError, TypeError, AttributeError):
        reason = "今回の会話またはツール入力を確認できません。保存されるセッションとhookの入力を確認してください。"
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "deny",
        "permissionDecisionReason": reason,
    }}, ensure_ascii=False))


if __name__ == "__main__":
    main()
