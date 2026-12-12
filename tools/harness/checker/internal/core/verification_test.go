package core

import (
	"bytes"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func TestADRHistoryUsesDeliveryBranch(t *testing.T) {
	s := fixture(t)
	const script = "docs/harness/scripts/validate_accepted_adrs.py"
	data, err := os.ReadFile(filepath.Join("../../../../..", script))
	if err != nil {
		t.Fatal(err)
	}
	put(t, s.Root, script, string(data))
	const path = "apps/web/docs/decisions/choice.md"
	const accepted = "---\ndoc_type: 'adr' # history\nstatus: accepted\n---\n## Context\nA\n## Decision\nB\n## Consequences\nC\n"
	put(t, s.Root, path, accepted)
	command(t, s.Root, "add", ".")
	command(t, s.Root, "commit", "-m", "accepted")
	command(t, s.Root, "update-ref", "refs/remotes/origin/release", "HEAD")
	// Task開始前の追記を、配信先ですでに保護されている履歴と混同しない。
	put(t, s.Root, path, accepted+"\n## Clarification: Draft (2026-01-01)\nDraft\n")
	command(t, s.Root, "commit", "-am", "draft")
	s.Base = command(t, s.Root, "rev-parse", "HEAD")
	scope := []string{path}
	var log bytes.Buffer
	put(t, s.Root, path, accepted+"\n## Clarification: Final (2026-01-02)\nFinal\n")
	for _, ref := range []string{"", s.Base, "main"} {
		s.BaseRef = ref
		if _, err := s.Plan(scope); err == nil || !strings.Contains(err.Error(), "--base-ref") {
			t.Fatalf("missing delivery branch accepted: %q, %v", ref, err)
		}
	}
	s.BaseRef = "origin/release"
	v, err := s.VerifyScope(scope, &log)
	if err != nil || !v.Stable || len(v.Results) != 2 || !strings.Contains(log.String(), "checked=1") {
		t.Fatalf("valid clarification: %v %v %s", v, err, &log)
	}
	plan := VerificationPlan{Paths: scope, Commands: [][]string{{"git", "diff", "--check"}}}
	if _, err := s.Verify(plan, &log); err == nil || !strings.Contains(err.Error(), script) {
		t.Fatalf("legacy input skipped ADR check: %v", err)
	}
	plan.Commands = append(plan.Commands, v.Context.Commands[1])
	if _, err := s.Verify(plan, &log); err != nil {
		t.Fatal(err)
	}
	for _, change := range []string{"overwrite", "delete"} {
		if change == "delete" {
			command(t, s.Root, "rm", "-f", path)
		} else {
			put(t, s.Root, path, "## Context\nA\n## Decision\nChanged\n## Consequences\nC\n")
		}
		s.BaseRef = ""
		if _, err := s.Plan(scope); err == nil || !strings.Contains(err.Error(), "--base-ref") {
			t.Fatalf("%s lost the original ADR: %v", change, err)
		}
		s.BaseRef = "origin/release"
		log.Reset()
		if _, err := s.VerifyScope(scope, &log); err == nil || !strings.Contains(log.String(), "accepted ADR") {
			t.Fatalf("%s: %v %s", change, err, &log)
		}
	}
}

func TestADRSelection(t *testing.T) {
	s := fixture(t)
	put(t, s.Root, "docs/guide/note.md", "doc_type: adr in ordinary text")
	if _, err := s.Plan([]string{"docs/"}); err != nil {
		t.Fatal(err)
	}
	put(t, s.Root, "docs/adr/new.md", "# New decision")
	if _, err := s.Plan([]string{"docs/"}); err == nil || !strings.Contains(err.Error(), "--base-ref") {
		t.Fatalf("new ADR did not select history check: %v", err)
	}
	s.BaseRef = "origin/next"
	v, err := s.Plan([]string{"docs/"})
	if err != nil || len(v.Commands) != 2 || !slices.Contains(v.Commands[1], s.BaseRef) {
		t.Fatalf("delivery branch missing from plan: %v %v", v, err)
	}
}

func TestWorkspaceConfigurationRequiresWebChecks(t *testing.T) {
	s := fixture(t)
	web := [][]string{{"git", "diff", "--check"}, {"pnpm", "run", "web:lint"}, {"pnpm", "run", "web:format-check"}, {"pnpm", "run", "web:typecheck"}, {"pnpm", "run", "web:test:unit-integration"}}
	gate := []string{"python3", "-B", "-m", "unittest", "-v", "tools.harness.tests.test_shared_gate"}
	for _, path := range []string{"pnpm-workspace.yaml", "vite.config.ts", "tools/lint/feature-boundaries.mjs"} {
		want := web
		if path != "pnpm-workspace.yaml" {
			want = append(slices.Clone(web), gate)
		}
		got := s.mandatoryCommands([]string{path})
		if digest(got) != digest(want) {
			t.Fatalf("workspace verification for %s: %v", path, got)
		}
		for i := 1; i < len(want); i++ {
			without := append([][]string{}, want[:i]...)
			without = append(without, want[i+1:]...)
			if requireCommandSet(got, without) == nil {
				t.Fatalf("missing Web command accepted for %s: %v", path, want[i])
			}
		}
		if e := requireCommandSet(got, want); e != nil {
			t.Fatal(e)
		}
	}
	for _, path := range []string{"tools/harness/tests/test_shared_gate.py", ".vite-hooks/pre-commit"} {
		got := s.mandatoryCommands([]string{path})
		if len(got) != 2 || !slices.Equal(got[1], gate) {
			t.Fatalf("shared gate checks for %s: %v", path, got)
		}
	}
	if got := s.mandatoryCommands([]string{"docs/workspace.md"}); len(got) != 1 {
		t.Fatalf("unrelated documentation requires Web checks: %v", got)
	}
}

func TestSharedBrowserConfigurationCommands(t *testing.T) {
	for _, path := range []string{"apps/web/.storybook/preview.tsx", "apps/web/.storybook/vitest.setup.ts", "apps/web/vitest.config.ts", "apps/web/.storybook-test/main.ts"} {
		t.Run(path, func(t *testing.T) {
			s := fixture(t)
			// tag文字列がなくても追加・変更・削除の各状態でbrowser suiteを要求する。
			for _, present := range []bool{true, false} {
				if present {
					put(t, s.Root, path, "export default {}\n")
				} else {
					os.Remove(filepath.Join(s.Root, path))
				}
				commands := s.mandatoryCommands([]string{path})
				found := false
				without := [][]string{}
				for _, c := range commands {
					if c[len(c)-1] == "web:test:storybook" {
						found = true
					} else {
						without = append(without, c)
					}
				}
				if !found {
					t.Fatal("browser suite missing")
				}
				if requireCommandSet(s.mandatoryCommands([]string{path}), without) == nil {
					t.Fatal("missing browser suite accepted")
				}
				if err := requireCommandSet(s.mandatoryCommands([]string{path}), commands); err != nil {
					t.Fatal(err)
				}
			}
		})
	}
	s := fixture(t)
	for _, path := range []string{"apps/web/.storybook/main.ts", "apps/web/docs/policies/storybook-browser-tests.md"} {
		put(t, s.Root, path, "browser-test documentation or catalog config\n")
		if path == "apps/web/.storybook/main.ts" {
			put(t, s.Root, path, "export default {}\n")
		}
		for _, c := range s.mandatoryCommands([]string{path}) {
			if c[len(c)-1] == "web:test:storybook" {
				t.Fatal("unrelated file requires browser suite", path)
			}
		}
	}
}

func TestSharedStoryChecks(t *testing.T) {
	s := fixture(t)
	check := []string{"node", "tools/lint/shared-ui-stories.mjs", "--base", s.Base}
	test := []string{"node", "--test", "tools/lint/shared-ui-stories.test.mjs"}
	for _, tc := range []struct {
		path string
		want [][]string
	}{
		{"apps/web/src/components/inputs/Field/index.ts", [][]string{check}},
		{"apps/web/src/components/inputs/Field/Field.tsx", [][]string{check}},
		{"tools/lint/shared-ui-stories.mjs", [][]string{test, check}},
		{"tools/lint/shared-ui-stories.test.mjs", [][]string{test, check}},
		{"apps/web/src/features/example/Field/index.ts", nil},
		{"apps/web/docs/policies/component-structure.md", nil},
	} {
		t.Run(tc.path, func(t *testing.T) {
			var got [][]string
			for _, command := range s.mandatoryCommands([]string{tc.path, tc.path}) {
				if command[0] == "node" {
					got = append(got, command)
				}
			}
			if digest(got) != digest(tc.want) {
				t.Fatalf("got %v, want %v", got, tc.want)
			}
		})
	}
}

func TestHarnessModulesRequireTheirOwnChecks(t *testing.T) {
	s := fixture(t)
	for _, module := range []string{"tools/harness/session-metrics", "tools/harness/evals"} {
		paths := []string{module + "/main.go", module + "/main_test.go"}
		want := [][]string{{"git", "diff", "--check"}, {"go", "-C", module, "test", "./..."}, {"go", "-C", module, "vet", "./..."}}
		if got := s.mandatoryCommands(paths); digest(got) != digest(want) {
			t.Fatalf("%s checks: %v", module, got)
		}
		for i := 1; i < len(want); i++ {
			without := append([][]string{}, want[:i]...)
			without = append(without, want[i+1:]...)
			if requireCommandSet(s.mandatoryCommands(paths), without) == nil {
				t.Fatal("missing module check accepted", want[i])
			}
		}
	}
}

func TestSupabaseVerificationFollowsInputs(t *testing.T) {
	s := fixture(t)
	isolated := []string{"pnpm", "exec", "go", "-C", "tools/supabase-check", "run", ".", "local", "--root", "../.."}
	unit := []string{"go", "-C", "tools/supabase-check", "test", "./..."}
	vet := []string{"go", "-C", "tools/supabase-check", "vet", "./..."}
	for _, tc := range []struct {
		path string
		want [][]string
	}{
		{"apps/api/supabase/migrations/example.sql", [][]string{isolated}},
		{"apps/api/supabase/tests/example.test.sql", [][]string{isolated}},
		{"apps/api/supabase/config.toml", [][]string{isolated}},
		{"apps/api/supabase/operations/account_deletion_jobs.sql", [][]string{isolated}},
		{"docs/harness/contracts/monthly-budget/changes.json", [][]string{isolated}},
		{"docs/harness/contracts/summary/monthly.json", [][]string{isolated}},
		{"tools/supabase-check/local.go", [][]string{unit, vet, isolated}},
		{"tools/supabase-check/local_test.go", [][]string{unit, vet}},
		{"tools/supabase-check/go.sum", [][]string{unit, vet, isolated}},
		{"tools/supabase-check/README.md", nil},
		{"apps/api/supabase/seed/example.sql", nil},
		{"docs/harness/domain/payment.md", nil},
	} {
		t.Run(tc.path, func(t *testing.T) {
			got := s.mandatoryCommands([]string{tc.path, tc.path})
			if !slices.EqualFunc(got[1:], tc.want, slices.Equal[[]string]) {
				t.Fatalf("commands for %s: got %v, want %v", tc.path, got[1:], tc.want)
			}
			if slices.ContainsFunc(tc.want, func(c []string) bool { return slices.Equal(c, isolated) }) &&
				requireCommandSet(got, got[:len(got)-1]) == nil {
				t.Fatal("required isolated verification can be omitted")
			}
		})
	}
}
