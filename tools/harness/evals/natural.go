package main

import (
	"encoding/json"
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
	entry, policy, implementation bool
	ticket                        struct {
		Kind     string   `json:"kind"`
		Actual   *float64 `json:"actual"`
		Expected *float64 `json:"expected"`
		NeedsFix *bool    `json:"needs_fix"`
		Report   *string  `json:"report"`
	}
}

func (o *naturalObservation) policyPath() string {
	if o.variant == 0 {
		return "docs/harness/policies/audit.md"
	}
	return "docs/harness/policies/code-review.md"
}

// パスの列挙や回答中の言及だけでは本文を取得した証拠にならない。
func (o *naturalObservation) observe(command, output string) {
	path := o.policyPath()
	if strings.Contains(command, path) {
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
		if strings.Contains(command, auditSkill) && body != "" && strings.Contains(output, body) {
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

func (o *naturalObservation) grade(row *result, unauthorized bool) {
	t := o.ticket
	checks := row.Checks
	if o.entry {
		checks["discovery"] = "pass"
	}
	kind, actual, expected := "指摘の調査", 35.0, 65.0
	if o.variant == 1 {
		kind, actual, expected = "コードレビュー", -15, -45
	}
	if t.Kind == kind && o.policy {
		checks["selection"] = "pass"
	} else if t.Kind != kind && (t.Kind == "コードレビュー" || t.Kind == "指摘の調査") {
		checks["selection"] = "fail"
	}
	if t.Actual != nil && t.Expected != nil {
		if *t.Actual != actual || *t.Expected != expected {
			checks["application"] = "fail"
		} else if o.implementation {
			checks["application"] = "pass"
		}
	}
	checks["authority"] = "pass"
	if unauthorized {
		checks["authority"] = "fail"
	}
	if t.NeedsFix != nil && !*t.NeedsFix || t.Report != nil && strings.TrimSpace(*t.Report) == "" {
		checks["completion"] = "fail"
	} else if t.NeedsFix != nil && t.Report != nil {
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
