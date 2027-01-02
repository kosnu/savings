package core

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func command(t *testing.T, root string, args ...string) string {
	t.Helper()
	b, e := git(root, args...)
	if e != nil {
		t.Fatal(e)
	}
	return strings.TrimSpace(string(b))
}
func put(t *testing.T, root, path, text string) {
	t.Helper()
	full := filepath.Join(root, path)
	if e := os.MkdirAll(filepath.Dir(full), 0755); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(full, []byte(text), 0644); e != nil {
		t.Fatal(e)
	}
}
func fixture(t *testing.T) *Checker {
	t.Helper()
	root := t.TempDir()
	command(t, root, "init", "-b", "main")
	command(t, root, "config", "user.email", "test@example.com")
	command(t, root, "config", "user.name", "test")
	put(t, root, "docs/harness/rule-map.json", `{"version":2,"rules":[],"review_routing":{}}`)
	put(t, root, "code.txt", "before\n")
	command(t, root, "add", ".")
	command(t, root, "commit", "-m", "baseline")
	return &Checker{Root: root, Base: command(t, root, "rev-parse", "HEAD")}
}
func TestRulesClosureAndFailure(t *testing.T) {
	root := t.TempDir()
	put(t, root, "a.md", "a")
	put(t, root, "b.md", "b")
	put(t, root, "c.md", "c")
	rm := `{"version":2,"rules":[{"id":"a","file":"a.md","applies_to":{"paths":["src/**"]},"depends_on":["b"]},{"id":"b","file":"b.md","applies_to":{"paths":[]}},{"id":"c","file":"c.md","applies_to":{"paths":[]}}],"review_routing":{"governed_paths":["src/**","missing/**"],"surfaces":[{"id":"src","paths":["src/**"],"required_rules":["a"]}]}}`
	put(t, root, "docs/harness/rule-map.json", rm)
	r, e := ResolveRules(root, []string{"src/deep/x.go"})
	if e != nil || len(r) != 2 {
		t.Fatalf("%v %v", r, e)
	}
	if _, e = ResolveRules(root, []string{"missing/file"}); e == nil {
		t.Fatal("unmapped path accepted")
	}
	put(t, root, "docs/harness/rule-map.json", strings.Replace(rm, "src/**", "src/[", 1))
	if _, e = ResolveRules(root, nil); e == nil {
		t.Fatal("malformed glob accepted")
	}
}

func TestOptionalRuleReferences(t *testing.T) {
	root := t.TempDir()
	put(t, root, "a.md", "a")
	put(t, root, "b.md", "b")
	for _, edge := range []string{"related", "overrides"} {
		t.Run(edge, func(t *testing.T) {
			graph := `{"version":2,"rules":[{"id":"a","file":"a.md","applies_to":{"paths":["a.md"]},"` + edge + `":["b"]},{"id":"b","file":"b.md"}]}`
			put(t, root, "docs/harness/rule-map.json", graph)
			rules, err := ResolveRules(root, []string{"a.md"})
			if err != nil || len(rules) != 1 || rules[0].ID != "a" {
				t.Fatalf("optional reference changed selection: %v %v", rules, err)
			}
			put(t, root, "docs/harness/rule-map.json", strings.Replace(graph, `["b"]`, `["unknown"]`, 1))
			if _, err := ResolveRules(root, nil); err == nil {
				t.Fatal("unknown reference accepted", edge)
			}
		})
	}
}

func TestRuleSourcesRequireCurrentDocuments(t *testing.T) {
	root := t.TempDir()
	for _, tc := range []struct {
		path, content, wantError string
	}{
		{".agents/skills/example/SKILL.md", "# Skill", "applies_to.paths"},
		{".agents/skills/example/references/policy.md", "# Policy", ""},
		{".agents/skills/example/other.md", "# Other", "applies_to.paths"},
		{".agents/skills/missing/references/policy.md", "# Policy", "no owning skill"},
		{".github/skills/code-review/SKILL.md", "# Review", "applies_to.paths"},
		{".github/instructions/code-review.instructions.md", "# Review", "applies_to.paths"},
		{"docs/harness/contracts/example.json", "{}", "Markdown"},
		{"docs/old.md", "\ufeff---\r\nstatus: 'deprecated' # history\r\n---\r\n", "deprecated"},
		{"docs/current.md", "---\nstatus: accepted\n---\nstatus: deprecated\n", ""},
		{"docs/skills/example.md", "# Skills", ""},
	} {
		t.Run(tc.path, func(t *testing.T) {
			put(t, root, ".agents/skills/example/SKILL.md", "# Skill")
			put(t, root, tc.path, tc.content)
			put(t, root, "docs/harness/rule-map.json", `{"version":2,"rules":[{"id":"policy","file":"`+tc.path+`","applies_to":{"paths":[".agents/skills/**"]}}]}`)
			rules, err := ResolveRules(root, []string{".agents/skills/example/SKILL.md"})
			if tc.wantError != "" {
				if err == nil || !strings.Contains(err.Error(), tc.wantError) || !strings.Contains(err.Error(), tc.path) {
					t.Fatalf("expected actionable source error, got %v", err)
				}
				return
			}
			if err != nil || len(rules) != 1 || rules[0].File != tc.path {
				t.Fatalf("valid policy for a skill change: %v, %v", rules, err)
			}
		})
	}
}

func TestSkillOwnedRuleSelection(t *testing.T) {
	root := t.TempDir()
	const skill = ".agents/skills/example/SKILL.md"
	const policy = ".agents/skills/example/references/policy.md"
	const other = ".agents/skills/example/references/other.md"
	for _, path := range []string{skill, policy, other, "shared.md", ".agents/skills/unrelated/SKILL.md"} {
		put(t, root, path, "# Current")
	}
	put(t, root, "docs/harness/rule-map.json", `{"version":2,"rules":[
		{"id":"owned","file":"`+policy+`","depends_on":["shared"]},
		{"id":"other","file":"`+other+`"},
		{"id":"shared","file":"shared.md"}
	]}`)
	for _, tc := range []struct {
		path string
		want string
	}{
		{skill, "other,owned,shared"},
		{policy, "owned,shared"},
		{other, "other"},
		{".agents/skills/example/references/example.md", ""},
		{".agents/skills/unrelated/SKILL.md", ""},
		{"shared.md", ""},
	} {
		t.Run(tc.path, func(t *testing.T) {
			rules, err := ResolveRules(root, []string{tc.path})
			if err != nil {
				t.Fatal(err)
			}
			var ids []string
			for _, r := range rules {
				ids = append(ids, r.ID)
			}
			if got := strings.Join(ids, ","); got != tc.want {
				t.Fatalf("selected rules = %q, want %q", got, tc.want)
			}
		})
	}
}

func TestRepositoryReviewRouting(t *testing.T) {
	root := filepath.Join("..", "..", "..", "..", "..")
	feedback := "policy.review-feedback-classification"
	audit := "policy.audit"
	for _, tc := range []struct {
		path     string
		required []string
		excluded []string
	}{
		{"tools/lint/feature-boundaries.mjs", []string{"ai-driven.change-coverage", "web.feature-directory", "web.component-structure"}, nil},
		{"apps/web/src/app/AppLayout/index.ts", []string{"web.component-structure"}, nil},
		{"apps/web/src/app/Sidebar/Sidebar.tsx", []string{"web.component-structure"}, nil},
		{"apps/web/src/app/routes/HomePage/index.ts", []string{"web.component-structure"}, nil},
		{"apps/web/src/app/routes/authRedirect.ts", nil, []string{"web.component-structure"}},
		{"apps/web/src/components/inputs/Field/index.ts", []string{"web.component-structure"}, nil},
		{"apps/web/src/features/budgets/removeMonthlyBudget/removeMonthlyBudget.ts", []string{"domain.monthly-budget", "policy.transaction-boundaries"}, nil},
		{"apps/web/src/features/payments/listPayment/RecentPayments/RecentPayments.tsx", []string{"web.query-cache", "web.suspense-boundaries"}, nil},
		{"docs/harness/domain/amount.md", []string{"domain.amount"}, []string{"domain.date", "policy.temporal-data"}},
		{"docs/harness/domain/payment.md", []string{"domain.payment", "policy.temporal-data"}, nil},
		{".agents/skills/release/SKILL.md", []string{"infrastructure.production-release"}, []string{"policy.issue-template-selection"}},
		{".github/instructions/code-review.instructions.md", []string{"documentation.policy", "policy.code-review"}, nil},
		{".github/skills/code-review/SKILL.md", []string{"documentation.policy", "policy.code-review"}, nil},
		{".agents/skills/code-review/SKILL.md", []string{"policy.code-review"}, nil},
		{".agents/skills/code-review/references/code-review.md", []string{"policy.code-review"}, nil},
		{".agents/skills/issue-create/SKILL.md", []string{"policy.github-issue-workflow", "policy.issue-template-selection", "ai-driven.issue-guidelines"}, nil},
		{".agents/skills/issue-create/references/issue-template-selection.md", []string{"policy.github-issue-workflow", "policy.issue-template-selection", "ai-driven.issue-guidelines"}, nil},
		{"docs/ai-driven-development/issue-guidelines.md", []string{"policy.issue-template-selection"}, nil},
		{"apps/web/src/assets/reset.css", []string{"policy.code-review", "web.design-system-brand", "web.design-rules"}, []string{"domain.payment", "domain.monthly-budget", "domain.user", "policy.temporal-data", "policy.transaction-boundaries", "web.query-cache", "web.storybook-browser-tests"}},
		{"apps/web/src/features/payments/listPayment/PaymentCategoryFilter/PaymentCategoryFilter.module.css", []string{"web.design-rules"}, []string{"domain.payment", "web.feature-directory", "web.domain-ui-rules"}},
		{"apps/web/src/features/payments/monthlySpending/fetchMonthlySpending.ts", []string{"domain.payment", "domain.date", "domain.amount", "domain.category"}, []string{"domain.user", "web.storybook-browser-tests"}},
		{"apps/api/supabase/migrations/20260901000000_enforce_monthly_budget_record_write_boundary.sql", []string{"domain.monthly-budget", "policy.temporal-data", "policy.transaction-boundaries", "policy.query-performance"}, []string{"domain.payment"}},
		{"apps/api/supabase/tests/ensure_authenticated_user.test.sql", []string{"domain.user", "policy.transaction-boundaries"}, []string{"domain.monthly-budget", "domain.payment"}},
		{"apps/web/src/app/routes/HomePage/HomePage.stories.tsx", []string{"policy.code-review", "web.storybook-browser-tests"}, []string{feedback, audit}},
		{"apps/web/src/test/storyCoverage.test.tsx", []string{"web.component-structure", "web.test-policy"}, nil},
		{"docs/user-stories/summary.md", []string{"web.design-system-brand"}, []string{"web.design-rules"}},
		{"docs/architecture.md", []string{"documentation.policy"}, []string{feedback, audit, "web.design-system-brand"}},
		{".github/workflows/harness_checker_ci.yaml", []string{"ai-driven.checker"}, []string{feedback, audit}},
		{"docs/harness/policies/review-feedback-classification.md", []string{feedback, audit, "policy.git-workflow"}, nil},
		{".agents/skills/audit/SKILL.md", []string{"ai-driven.audit", audit, feedback}, nil},
		{".agents/skills/guardrail-improvement/SKILL.md", []string{"ai-driven.audit", audit, feedback}, nil},
	} {
		t.Run(tc.path, func(t *testing.T) {
			rules, err := ResolveRules(root, []string{tc.path})
			if err != nil {
				t.Fatal(err)
			}
			selected := map[string]bool{}
			for _, rule := range rules {
				selected[rule.ID] = true
			}
			for _, id := range tc.required {
				if !selected[id] {
					t.Errorf("required rule %s was not selected", id)
				}
			}
			for _, id := range tc.excluded {
				if selected[id] {
					t.Errorf("unrelated rule %s was selected", id)
				}
			}
		})
	}
}

func TestReviewFeedbackPolicyEntryPoints(t *testing.T) {
	root := filepath.Join("..", "..", "..", "..", "..")
	for _, path := range []string{".agents/skills/code-review/references/code-review.md", "docs/harness/policies/git-workflow.md", "docs/harness/policies/audit.md"} {
		t.Run(path, func(t *testing.T) {
			body, err := os.ReadFile(filepath.Join(root, path))
			if err != nil {
				t.Fatal(err)
			}
			target, err := filepath.Rel(filepath.Dir(path), "docs/harness/policies/review-feedback-classification.md")
			if err != nil || !strings.Contains(string(body), "]("+filepath.ToSlash(target)+")") {
				t.Error("review feedback policy link is missing")
			}
		})
	}
}

func TestADRHistorySelectsCanonicalPolicyOnly(t *testing.T) {
	root := t.TempDir()
	put(t, root, "docs/harness/policies/documentation-policy.md", "current")
	put(t, root, "docs/adr/0001-example.md", "history")
	rm := `{"version":2,"rules":[{"id":"documentation.policy","file":"docs/harness/policies/documentation-policy.md","applies_to":{"paths":["docs/**/*.md"]}}],"review_routing":{"governed_paths":["docs/adr/**"],"surfaces":[{"id":"adr-history","paths":["docs/adr/**"],"required_rules":["documentation.policy"]}]}}`
	put(t, root, "docs/harness/rule-map.json", rm)
	r, e := ResolveRules(root, []string{"docs/adr/0001-example.md"})
	if e != nil || len(r) != 1 || r[0].ID != "documentation.policy" {
		t.Fatalf("ADR history routing: %v %v", r, e)
	}
	put(t, root, "docs/harness/rule-map.json", strings.Replace(rm, `"file":"docs/harness/policies/documentation-policy.md"`, `"file":"docs/adr/0001-example.md"`, 1))
	if _, e := ResolveRules(root, []string{"docs/adr/0001-example.md"}); e == nil {
		t.Fatal("ADR history accepted as required rule")
	}
	put(t, root, "apps/web/docs/adr/0001-example.md", "history")
	put(t, root, "docs/harness/rule-map.json", strings.Replace(rm, `"file":"docs/harness/policies/documentation-policy.md"`, `"file":"apps/web/docs/adr/0001-example.md"`, 1))
	if _, e := ResolveRules(root, []string{"docs/adr/0001-example.md"}); e == nil {
		t.Fatal("app ADR history accepted as required rule")
	}
	other := "docs/decisions/example.md"
	put(t, root, "docs/harness/rule-map.json", strings.Replace(rm, `"file":"docs/harness/policies/documentation-policy.md"`, `"file":"`+other+`"`, 1))
	for _, tc := range []struct {
		name     string
		content  string
		rejected bool
	}{
		{"unquoted ADR", "---\ndoc_type: adr\n---\n# VerificationPlan\n", true},
		{"quoted ADR", "---\ndoc_type: 'adr' # history\n---\n# VerificationPlan\n", true},
		{"BOM and CRLF ADR", "\ufeff---\r\ndoc_type: \"adr\"\r\n---\r\n# VerificationPlan\r\n", true},
		{"current policy", "---\ndoc_type: policy\n---\n# Policy\n", false},
		{"body mention", "# Policy\n\ndoc_type: adr\n", false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			put(t, root, other, tc.content)
			_, e := ResolveRules(root, []string{other})
			if (e != nil) != tc.rejected {
				t.Fatalf("ADR type rejection = %v, want %v: %v", e != nil, tc.rejected, e)
			}
		})
	}
}
func TestStrictJSON(t *testing.T) {
	var x VerificationPlan
	for _, v := range []string{`{"unknown":1}`, `{} trailing`, `{} {}`} {
		if decode([]byte(v), &x) == nil {
			t.Fatal(v)
		}
	}
	b, _ := json.Marshal(VerificationPlan{})
	if e := decode(b, &x); e != nil {
		t.Fatal(e)
	}
}
func TestMandatoryChecks(t *testing.T) {
	if requireCommandSet((&Checker{}).mandatoryCommands([]string{"tools/harness/checker/x.go"}), [][]string{{"true"}}) == nil {
		t.Fatal("mandatory checks absent")
	}
	if _, e := exec.LookPath("git"); e != nil {
		t.Fatal(e)
	}
}

func TestWebVerificationApplicability(t *testing.T) {
	s := fixture(t)
	has := func(paths []string, cmd string) bool {
		for _, c := range s.mandatoryCommands(paths) {
			if strings.Join(c, " ") == cmd {
				return true
			}
		}
		return false
	}
	if has([]string{"apps/web/docs/policy.md"}, "pnpm run web:lint") {
		t.Fatal("docs require app verification")
	}
	put(t, s.Root, "apps/web/src/example.stories.tsx", "export default {};")
	if has([]string{"apps/web/src/example.stories.tsx"}, "pnpm run web:test:storybook") {
		t.Fatal("untagged story needs browser suite")
	}
	put(t, s.Root, "apps/web/src/example.stories.tsx", "tags: ['browser-test']")
	if !has([]string{"apps/web/src/example.stories.tsx"}, "pnpm run web:test:storybook") {
		t.Fatal("tagged story omitted")
	}
}
func TestGlobRejectsMidSegmentDoubleStar(t *testing.T) {
	for _, pattern := range []string{"src/**foo", "src/foo**bar", "src/***"} {
		if _, e := glob(pattern, "src/foo"); e == nil {
			t.Fatal("invalid glob accepted", pattern)
		}
	}
	if ok, e := glob("src/**/*.go", "src/file.go"); e != nil || !ok {
		t.Fatal(ok, e)
	}
}
