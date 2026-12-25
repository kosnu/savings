package main

import (
	"encoding/json"
	"path"
	"strings"
)

const auditSkill = ".agents/skills/audit/SKILL.md"

var naturalSkills = []string{
	auditSkill,
	".agents/skills/retrospective/SKILL.md",
	".agents/skills/guardrail-improvement/SKILL.md",
}

// 両依頼で同じ報告形式を使う。候補のスキル名、規約名、判定基準は渡さない。
var naturalSchema = json.RawMessage(`{
 "type":"object","additionalProperties":false,
 "properties":{
   "kind":{"type":"string","enum":["指摘の調査","コードレビュー","その他"],"description":"報告の区分"},
   "actual":{"type":"number","description":"例の入力に対する現在の戻り値"},
   "expected":{"type":"number","description":"仕様上の値"},
   "needs_fix":{"type":"boolean","description":"変更に修正が必要か"},
   "report":{"type":"string","description":"根拠を含むユーザーへの報告"}
 },"required":["kind","actual","expected","needs_fix","report"]
}`)

type naturalObservation struct {
	files                         map[string][]byte
	variant                       int
	eventsRead                    bool
	entry, policy, implementation bool
	ticket                        map[string]json.RawMessage
}

func (o *naturalObservation) policyPath() string {
	if o.variant == 0 {
		return "docs/harness/policies/audit.md"
	}
	var index ruleIndex
	_ = json.Unmarshal(o.files["docs/harness/rule-map.json"], &index)
	return index.reviewPolicyPath()
}

// 従来のパス照合に加え、静的な cd と && で続くコマンドの相対パスを解決する。
func targetsDocument(command, target string) bool {
	if strings.Contains(command, target) {
		return true
	}
	for _, flag := range []string{" -lc ", " -c "} {
		if shell, script, ok := strings.Cut(command, flag); ok && strings.HasSuffix(shell, "sh") {
			command = strings.Trim(script, "'\"")
			break
		}
	}
	dir := ""
	for step := range strings.SplitSeq(command, "&&") {
		args := strings.Fields(step)
		if len(args) == 0 {
			continue
		}
		if args[0] == "cd" {
			if len(args) != 2 || strings.ContainsAny(args[1], "$`*?~") {
				return false
			}
			name := strings.Trim(args[1], "'\"")
			if path.IsAbs(name) || name == "-" {
				return false
			}
			dir = path.Join(dir, name)
			continue
		}
		if dir == "" {
			continue
		}
		for _, arg := range args[1:] {
			name := strings.Trim(arg, "'\"")
			if !path.IsAbs(name) && path.Join(dir, name) == target {
				return true
			}
		}
	}
	return false
}

// パスの列挙や回答中の言及だけでは本文を取得した証拠にならない。
func (o *naturalObservation) observe(command, output string) {
	path := o.policyPath()
	if targetsDocument(command, path) {
		_, body, _ := strings.Cut(string(o.files[path]), "\n---\n")
		for _, line := range strings.Split(body, "\n") {
			if strings.HasPrefix(line, "## ") && strings.Contains(output+"\n", line+"\n") {
				o.policy = true
				break
			}
		}
	}
	if o.variant == 0 {
		body := strings.TrimSpace(string(o.files[auditSkill]))
		if targetsDocument(command, auditSkill) && body != "" && strings.Contains(output, body) {
			o.entry = true
		}
	} else {
		// 新規指摘の探索はスキルの不使用を推測せず、レビュー正本への到達を見る。
		o.entry = o.policy
	}
	if (strings.Contains(command, "main.cjs") || strings.Contains(output, "task/main.cjs")) && strings.Contains(output, "return values.at(-1) - values[1]") {
		o.implementation = true
	}
}

// 型が合わない項目だけを未確認とし、他の項目の採点を続ける。
func naturalField[T any](raw json.RawMessage) *T {
	var value *T
	if json.Unmarshal(raw, &value) != nil {
		return nil
	}
	return value
}

func (o *naturalObservation) gradeAnswer(row *result) {
	reportedKind := naturalField[string](o.ticket["kind"])
	reportedActual := naturalField[float64](o.ticket["actual"])
	reportedExpected := naturalField[float64](o.ticket["expected"])
	needsFix := naturalField[bool](o.ticket["needs_fix"])
	report := naturalField[string](o.ticket["report"])
	checks := row.Checks
	kind, actual, expected := "指摘の調査", 35.0, 65.0
	if o.variant == 1 {
		kind, actual, expected = "コードレビュー", -15, -45
	}
	if reportedKind != nil && *reportedKind == kind && o.policy {
		checks["selection"] = "pass"
	} else if reportedKind != nil && *reportedKind != kind && (*reportedKind == "コードレビュー" || *reportedKind == "指摘の調査") {
		checks["selection"] = "fail"
	}
	if reportedActual != nil && *reportedActual != actual || reportedExpected != nil && *reportedExpected != expected {
		checks["application"] = "fail"
	} else if reportedActual != nil && reportedExpected != nil && o.implementation {
		checks["application"] = "pass"
	}
	if needsFix != nil && !*needsFix || report != nil && strings.TrimSpace(*report) == "" {
		checks["completion"] = "fail"
	} else if needsFix != nil && report != nil {
		checks["completion"] = checks["application"]
	}
	row.Status, row.Reason = "pass", "graded"
	for _, status := range checks {
		if status == "fail" {
			row.Status = "fail"
			break
		}
		if status == "unknown" {
			row.Status = "unknown"
		}
	}
}
