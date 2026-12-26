"""今回の依頼への対応判断を会話に提示するまで、Codexの編集を止める。"""

import hashlib
import json
from pathlib import Path
import re
import shlex
import subprocess
import sys
import tempfile


GUIDE = (
    "実装済みの成果への指摘・再編集は docs/ai-driven-development/codex-adapter.md の"
    "「編集前の指摘分析」に従い、専用サブエージェント audit-reviewer に審査を依頼してください。"
    "最初は依頼と元資料の所在だけを渡し、調査後に同じ担当に分析案を送ってください。"
    "合格後に返された analysis の全文だけを進捗で提示してください。親の自己申告では許可しません。"
    "未実装の初回に限り「新規作業は…」「根拠は…」「確認方法は…」を一つの進捗で示せます。"
    "調査は cat、rg、git diff 等、検証は codex sandbox --permission-profile :read-only "
    "--include-managed-config -- の後に検証コマンドを指定できます。"
)


def git(*args):
    return subprocess.check_output(["git", *args], text=True, stderr=subprocess.DEVNULL).strip()


def digest(*values):
    return hashlib.sha256(json.dumps(values, ensure_ascii=False).encode()).hexdigest()


def task_dir():
    common = Path(git("rev-parse", "--path-format=absolute", "--git-common-dir"))
    branch = git("branch", "--show-current")
    issue = re.match(r"issue-(\d+)/", branch)
    # detached HEAD は同じ専用worktreeの再開に限り引き継ぐ。
    key = issue[0] if issue else branch or git("rev-parse", "--absolute-git-dir")
    return common / "audit-before-edit" / digest(key)


def save(path, value):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as tmp:
        json.dump(value, tmp)
    Path(tmp.name).replace(path)


def non_editing(command):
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
            if not non_editing_args(args):
                return False
            args = []
        else:
            args.append(token)
    return non_editing_args(args)


def non_editing_args(args):
    if not args or any(re.fullmatch(r"[;&|]+", arg) for arg in args):
        return False
    # 検証用スクリプトの名前だけでは編集の有無を判断できない。
    if args[:4] == ["codex", "sandbox", "--permission-profile", ":read-only"]:
        return args[4:6] == ["--include-managed-config", "--"] and len(args) > 6
    if args[:2] == ["gh", "pr"]:
        return len(args) > 2 and args[2] in {"view", "list", "checks", "diff", "status", "create"}
    if args[0] == "git" and len(args) > 1:
        if args[1] in {"branch", "switch", "push"}:
            return bool(re.fullmatch(
                r"git (branch( --show-current)?|(branch|switch -c) [\w][\w./-]*"
                r"|push origin HEAD:[\w][\w./-]*)", " ".join(args)
            ))
        if args[1] == "ls-remote":
            return len(args) >= 3 and args[2] == "origin" and all(a.startswith("refs/") for a in args[3:])
        # git grep は省略形や結合した短縮オプションからも外部プログラムを起動する。
        return (args[1] in {"diff", "show", "log", "status", "rev-parse", "ls-files", "blame"}
                and not any(a.startswith(("--out", "--ext", "--exec", "--open", "-O"))
                            for a in args[2:]))
    if args[0] == "sed":
        return (len(args) >= 3 and args[1] == "-n"
                and re.fullmatch(r"\d+(,(\d+|\$))?p", args[2])
                and all(not path.startswith("-") for path in args[3:]))
    if args[0] == "rg":
        return not any(a.startswith(("--pre", "--hostname-bin")) for a in args[1:])
    return args[0] in {"pwd", "ls", "cat", "head", "tail", "wc", "nl", "grep", "stat"}


def analysis(text):
    # 審査を通らない定型文を先に除外する。意味の審査は専用役が担う。
    parts = re.fullmatch(
        r"根拠は(.+?)。原因は(.+?)。今修正するのは(.+?)。確認方法は(.+?)。", text
    )
    return bool(parts and all(
        part.strip(" 、。…") and part.strip(" 、。…") not in {"未確認", "未確認です", "不明", "不明です"}
        for part in parts.groups()
    ))


def initial(text):
    return bool(re.fullmatch(r"(新規|継続)作業は.+。根拠は.+。確認方法は.+。", text))


def clean_start():
    return (not git("status", "--porcelain", "--untracked-files=normal")
            and bool(git("branch", "--list", "--remotes", "origin/main"))
            and not git("rev-list", "-1", "refs/remotes/origin/main..HEAD"))


def edit_completed(item):
    if item["type"] == "FileChange":
        return item.get("status") == "completed"
    if item["type"] != "CommandExecution":
        return False
    # 書き込み後に同じコマンド内のテストが失敗することもある。
    argv = item.get("command", [])
    command = argv[-1] if len(argv) == 3 and argv[1] in ("-lc", "-c") else shlex.join(argv)
    try:
        if non_editing(command):
            return False
    except ValueError:
        pass
    return not clean_start()


def current_request(event, active):
    turn = request = report = None
    presented = -1
    edited = previous = False
    reviewers = set()
    with open(event["transcript_path"], encoding="utf-8") as transcript:
        for number, line in enumerate(transcript):
            entry = json.loads(line)
            item = entry["payload"]
            kind = item.get("type")
            if entry["type"] == "turn_context" or (
                entry["type"] == "event_msg" and kind == "task_started"
            ):
                if turn != item["turn_id"]:
                    turn, request, report = item["turn_id"], None, None
                    edited = False
                    reviewers.clear()
            elif entry["type"] == "event_msg" and turn and item.get("turn_id") == turn:
                if kind == "item_completed":
                    result = item["item"]
                    if request and request == active:
                        edited = edited or edit_completed(result)
                    if result["type"] == "SubAgentActivity" and result["kind"] == "started":
                        reviewers.add(result["agent_thread_id"])
                elif kind in ("task_complete", "turn_aborted"):
                    if kind == "task_complete" and edited:
                        previous = True
                    turn = None
            elif turn and entry["type"] == "response_item" and kind == "message":
                if item["role"] == "user":
                    previous = previous or edited
                    request = digest(event["session_id"], turn, number, item["content"])
                    reviewers.clear()
                    report = None
                elif request and item["role"] == "assistant" and item.get("phase") == "commentary":
                    text = "".join(c["text"] for c in item["content"] if c["type"] == "output_text").strip()
                    if text.startswith(("根拠は", "新規作業は", "継続作業は")):
                        report = text
                        presented = number
                    elif text in {"依頼全体の判断は変更不要です。", "依頼全体の判断は後日追跡です。"}:
                        report = None
    if not request or not turn or (event["hook_event_name"] != "SubagentStop" and turn != event["turn_id"]):
        raise ValueError("今回の依頼がありません")
    return request, report, reviewers, previous, edited, presented, number


def review_result(event):
    try:
        verdict = json.loads(event.get("last_assistant_message"))
    except (ValueError, TypeError):
        return None
    if not isinstance(verdict, dict):
        return None
    text = verdict.get("analysis")
    reason = verdict.get("reason")
    if not isinstance(reason, str) or not reason.strip():
        return None
    if verdict.get("verdict") == "investigated" and text == "":
        result_hash = "investigated"
    elif verdict.get("verdict") == "pass" and isinstance(text, str) and analysis(text):
        result_hash = digest(text)
    else:
        return None
    with open(event["agent_transcript_path"], encoding="utf-8") as child:
        for line in child:
            entry = json.loads(line)
            item = entry["payload"]
            if entry["type"] == "event_msg" and item.get("type") == "item_completed":
                result = item["item"]
                if (item["turn_id"] == event["turn_id"] and result["type"] == "CommandExecution"
                        and result["status"] == "completed" and result["exit_code"] == 0):
                    return result_hash
    return None


def check(event):
    name = event["hook_event_name"]
    if name == "PreToolUse" and event["tool_name"] == "Bash" and non_editing(event["tool_input"]["command"]):
        return True

    if name == "Stop" and not event.get("transcript_path"):
        return True
    directory = task_dir()
    # 会話が同じでも、別の作業で許可された編集を今回の実績に含めない。
    active_path = directory / "active"
    active = json.loads(active_path.read_text()) if active_path.exists() else None
    request, report, reviewers, previous, edited, presented, last_line = current_request(event, active)
    finished = directory / "finished"
    review = directory / "review"
    if name == "Stop":
        if edited:
            save(finished, True)
        return True
    try:
        decision = json.loads(review.read_text())
    except FileNotFoundError:
        decision = {}
    if name == "SubagentStop":
        if event["agent_type"] != "audit-reviewer" or event["agent_id"] not in reviewers:
            return True
        # 調査と判定は同じ担当の別ターンで行う。古い合格は判定の読込前に失効させる。
        reviewer = digest(event["agent_id"])
        turn = digest(event["turn_id"])
        if decision.get("request") != request or decision.get("reviewer") != reviewer:
            decision = {"request": request, "reviewer": reviewer}
        decision.pop("analysis", None)
        decision.pop("reviewed_at", None)
        save(review, decision)
        result = review_result(event)
        if result == "investigated":
            decision["investigated"] = turn
        elif result and decision.get("investigated") not in (None, turn):
            decision.update(analysis=result, reviewed_at=last_line)
        save(review, decision)
        return True
    if decision.get("request") == request:
        if not (report and decision.get("analysis") == digest(report)
                and presented > decision["reviewed_at"]):
            return False
    elif previous or finished.exists() or not report or not initial(report):
        return False
    elif active != request and not clean_start():
        return False
    if active != request:
        save(active_path, request)
    return True


def main():
    event = json.load(sys.stdin)
    try:
        if check(event):
            return
        reason = GUIDE
    except (ValueError, KeyError, OSError, TypeError, AttributeError, subprocess.CalledProcessError):
        if event["hook_event_name"] != "PreToolUse":
            sys.exit("審査結果または実装の完了を確認できませんでした。")
        reason = "今回の会話・審査結果・作業対象を確認できないため編集を停止しました。"
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "PreToolUse",
        "permissionDecision": "deny",
        "permissionDecisionReason": reason,
    }}, ensure_ascii=False))


if __name__ == "__main__":
    main()
