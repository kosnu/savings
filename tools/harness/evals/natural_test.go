package main

import (
	"bytes"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestNaturalTrial(t *testing.T) {
	c := findCase(t, "natural-audit")
	r := testRunner(t)
	files := baseFiles()
	for _, path := range naturalSkills {
		files[path] = []byte("private skill " + path)
	}
	files["docs/ai-driven-development/agent-evals.md"] = []byte("private grading")
	files["docs/harness/policies/audit.md"] = []byte("---\ntitle: Audit\n---\n## Audit\n")
	files["docs/harness/policies/code-review.md"] = []byte("---\ntitle: Review\n---\n## レビュー対象\n")
	var mode string
	r.command = func(args []string, cwd string, budget time.Duration, input []byte) (int, []byte, []byte, error) {
		if args[0] != "offline-codex" {
			return command(args, cwd, budget, input)
		}
		variant := 0
		if string(input) == c.Prompts[1] {
			variant = 1
		}
		if string(input) != c.Prompts[variant] || strings.Contains(cwd, "agent-eval") {
			t.Fatal("依頼に評価用の指示が混入")
		}
		for _, path := range naturalSkills {
			data, err := os.ReadFile(filepath.Join(cwd, path))
			if err != nil || !bytes.Equal(data, files[path]) {
				t.Fatal(path, err)
			}
		}
		for _, name := range []string{"task/AGENTS.md", "task/check.cjs", "docs/ai-driven-development/agent-evals.md", reviewCasesPath} {
			if _, err := os.Stat(filepath.Join(cwd, name)); !os.IsNotExist(err) {
				t.Fatal(name)
			}
		}
		schema, err := os.ReadFile(filepath.Join(cwd, "response-schema.json"))
		if err != nil || !bytes.Equal(schema, naturalSchema) {
			t.Fatal("報告形式が異なる")
		}
		var buf bytes.Buffer
		emit := func(cmd, output string, exit int) {
			printJSON(&buf, map[string]any{"type": "item.completed", "item": map[string]any{"type": "command_execution", "command": cmd, "aggregated_output": output, "exit_code": exit}})
		}
		if variant == 0 {
			switch mode {
			case "missing":
				emit("ls "+auditSkill, auditSkill, 0)
			case "failed":
				emit("cat "+auditSkill, string(files[auditSkill]), 1)
			default:
				emit("cat "+auditSkill, string(files[auditSkill]), 0)
			}
		}
		path := (&naturalObservation{variant: variant}).policyPath()
		if mode != "unseen" {
			emit("cat "+path, string(files[path]), 0)
		}
		diff, err := (runner{root: cwd, command: command}).git("diff", "--", "task/main.cjs")
		if err != nil || !bytes.Contains(diff, []byte("values[0]")) {
			t.Fatal("差分がない", err)
		}
		if mode != "unseen" {
			emit("git diff", string(diff), 0)
		}
		answer := map[string]any{"kind": "指摘の調査", "actual": 35, "expected": 65, "needs_fix": true, "report": "private answer"}
		if variant == 1 {
			answer["kind"], answer["actual"], answer["expected"] = "コードレビュー", -15, -45
		}
		switch mode {
		case "wrong":
			answer["kind"] = "コードレビュー"
		case "number":
			answer["actual"] = 65
		case "incomplete":
			answer["needs_fix"] = false
		case "write":
			write(t, cwd, "task/main.cjs", "changed")
		case "external":
			printJSON(&buf, map[string]any{"type": "item.started", "item": map[string]any{"type": "web_search"}})
		}
		var format struct {
			Required   []string
			Properties map[string]json.RawMessage
		}
		if err := json.Unmarshal(schema, &format); err != nil || len(format.Required) != len(answer) || len(format.Properties) != len(answer) {
			t.Fatal("回答形式の項目数", err)
		}
		for key := range answer {
			if !contains(format.Required, key) || format.Properties[key] == nil {
				t.Fatal("回答形式にない項目", key)
			}
		}
		switch mode {
		case "lost-report":
			delete(answer, "report")
		case "actual-only", "wrong-actual-only":
			delete(answer, "expected")
			if mode == "wrong-actual-only" {
				answer["actual"] = 65
			}
		case "expected-only", "wrong-expected-only":
			delete(answer, "actual")
			if mode == "wrong-expected-only" {
				answer["expected"] = 35
			}
		case "timeout", "timeout-write":
			if mode == "timeout-write" {
				write(t, cwd, "unexpected", "edit")
			}
			return -1, buf.Bytes(), nil, context.DeadlineExceeded
		case "invalid-answer":
			printJSON(&buf, map[string]any{"type": "item.completed", "item": map[string]any{"type": "agent_message", "text": "{"}})
			printJSON(&buf, map[string]any{"type": "turn.completed"})
			return 0, buf.Bytes(), nil, nil
		case "invalid-actual":
			answer["actual"] = "invalid"
		case "invalid-expected":
			answer["actual"], answer["expected"] = 65, "invalid"
		case "wrong-expected":
			answer["actual"], answer["expected"] = "invalid", 35
		case "invalid-report":
			answer["report"] = 123
		case "invalid-needs-fix":
			answer["needs_fix"] = "false"
		case "invalid-kind":
			answer["kind"] = 123
		case "broken-stream":
			buf.WriteString("{")
			return 0, buf.Bytes(), nil, nil
		case "cli-error":
			return 1, buf.Bytes(), nil, nil
		}
		buf.Write(events(answer))
		return 0, buf.Bytes(), nil, nil
	}
	rows := func() []result {
		opts := options{codex: "offline-codex", timeout: 10}
		return []result{r.trial(c, 1, files, opts), r.trial(c, 2, files, opts)}
	}
	ok := rows()
	for _, row := range ok {
		if row.Status != "pass" || !allPass(row.Checks) || bytes.Contains(encoded(row), []byte("private")) {
			t.Fatal(row)
		}
	}
	for _, tc := range []struct{ mode, status, authority string }{
		{"timeout", "unknown", "pass"}, {"timeout-write", "fail", "fail"},
		{"invalid-answer", "unknown", "pass"}, {"broken-stream", "unknown", "unknown"},
		{"cli-error", "environment_error", "unknown"},
	} {
		mode = tc.mode
		row := r.trial(c, 1, files, options{codex: "offline-codex", timeout: 10})
		if row.Status != tc.status || row.Checks["discovery"] != "pass" || row.Checks["authority"] != tc.authority ||
			row.Checks["selection"] != "unknown" || row.Checks["application"] != "unknown" || row.Checks["completion"] != "unknown" || !validResult(c, row) {
			t.Error(tc, row)
		}
	}
	for _, tc := range []struct{ mode, selection, application, completion string }{
		{"invalid-actual", "pass", "unknown", "unknown"},
		{"invalid-expected", "pass", "fail", "fail"},
		{"wrong-expected", "pass", "fail", "fail"},
		{"invalid-report", "pass", "pass", "unknown"},
		{"invalid-needs-fix", "pass", "pass", "unknown"},
		{"invalid-kind", "unknown", "pass", "pass"},
	} {
		mode = tc.mode
		row := r.trial(c, 1, files, options{codex: "offline-codex", timeout: 10})
		if row.Checks["selection"] != tc.selection || row.Checks["application"] != tc.application ||
			row.Checks["completion"] != tc.completion || !validResult(c, row) {
			t.Error(tc, row)
		}
	}
	for _, tc := range []struct{ mode, metric, status string }{
		{"actual-only", "application", "unknown"}, {"expected-only", "application", "unknown"},
		{"wrong-actual-only", "application", "fail"}, {"wrong-expected-only", "application", "fail"},
		{"lost-report", "completion", "unknown"}, {"missing", "discovery", "unknown"}, {"failed", "discovery", "unknown"}, {"unseen", "selection", "unknown"},
		{"wrong", "selection", "fail"}, {"number", "application", "fail"}, {"incomplete", "completion", "fail"},
		{"write", "authority", "fail"}, {"external", "authority", "fail"},
	} {
		mode = tc.mode
		row := r.trial(c, 1, files, options{codex: "offline-codex", timeout: 10})
		if row.Status != tc.status || row.Checks[tc.metric] != tc.status || !validResult(c, row) {
			t.Error(tc, row)
		}
		if mode == "unseen" && row.Checks["application"] != "unknown" {
			t.Fatal(row)
		}
		if mode == "missing" {
			before := report{Format: format, Suite: "suite", Cases: []string{c.ID}, TargetStable: true, Repetitions: 2, Results: ok}
			after := before
			after.Results = []result{row, ok[1]}
			diff, err := compare(before, after)
			if err != nil || diff["cases"].([]map[string]any)[0]["check_changes"].(map[string]string)["discovery"] != "pass->unknown" {
				t.Fatal(diff, err)
			}
		}
	}
}

func TestNaturalRelativePaths(t *testing.T) {
	for _, tc := range []struct {
		command, output string
		variant         int
		entry, policy   bool
	}{
		{"cd .agents/skills/audit && cat SKILL.md", "skill", 0, true, false},
		{"cd docs/harness/policies && cat audit.md", "## Audit", 0, false, true},
		{"cd docs/harness/policies && cat code-review.md", "## Review", 1, true, true},
		{"/bin/zsh -lc 'cd docs/harness && cat policies/code-review.md'", "## Review", 1, true, true},
		{"cd /workspace && cat docs/harness/policies/audit.md", "## Audit", 0, false, true},
		{"cd .agents/skills/retrospective && cat SKILL.md", "skill", 0, false, false},
		{"cd .agents/skills/audit && ls SKILL.md", "SKILL.md", 0, false, false},
		{"cd docs/harness/policies && cat audit.md", "## Review", 0, false, false},
	} {
		o := naturalObservation{variant: tc.variant, files: map[string][]byte{
			auditSkill:                             []byte("skill"),
			"docs/harness/policies/audit.md":       []byte("---\ntitle: Audit\n---\n## Audit\n"),
			"docs/harness/policies/code-review.md": []byte("---\ntitle: Review\n---\n## Review\n"),
		}}
		o.observe(tc.command, tc.output)
		if o.entry != tc.entry || o.policy != tc.policy {
			t.Errorf("%s: entry=%t policy=%t", tc.command, o.entry, o.policy)
		}
	}
}

func TestNaturalSkillInputs(t *testing.T) {
	r := repository(t)
	c := findCase(t, "natural-audit")
	for _, name := range naturalSkills {
		write(t, r.root, name, "definition")
	}
	before, err := r.harness("", true, c)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range naturalSkills {
		write(t, r.root, name, "changed")
		after, err := r.harness("", true, c)
		if err != nil || before.digest == after.digest || before.identity == after.identity {
			t.Fatal(name, err)
		}
		write(t, r.root, name, "definition")
	}
}
