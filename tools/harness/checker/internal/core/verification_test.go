package core

import (
	"os"
	"path/filepath"
	"testing"
)

func TestWorkspaceConfigurationRequiresWebChecks(t *testing.T) {
	s := fixture(t)
	want := [][]string{{"git", "diff", "--check"}, {"pnpm", "run", "web:lint"}, {"pnpm", "run", "web:format-check"}, {"pnpm", "run", "web:typecheck"}, {"pnpm", "run", "web:test:unit-integration"}}
	for _, path := range []string{"pnpm-workspace.yaml", "vite.config.ts", "tools/lint/feature-boundaries.mjs"} {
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

func TestSharedUIStoryGateUsesExistingChecker(t *testing.T) {
	s := fixture(t)
	lint := []string{"node", "tools/lint/shared-ui-stories.mjs", "--base", s.Base}
	tests := []string{"node", "--test", "tools/lint/shared-ui-stories.test.mjs"}

	for _, tc := range []struct {
		path      string
		wantLint  bool
		wantTests bool
	}{
		{"apps/web/src/components/inputs/NameField/index.ts", true, false},
		{"tools/lint/shared-ui-stories.mjs", true, true},
		{"tools/lint/shared-ui-stories.test.mjs", true, true},
		{"apps/web/src/features/payments/NameField/index.ts", false, false},
		{"apps/web/docs/policies/component-structure.md", false, false},
	} {
		t.Run(tc.path, func(t *testing.T) {
			got := s.mandatoryCommands([]string{tc.path})
			if hasLint := requireCommandSet([][]string{lint}, got) == nil; hasLint != tc.wantLint {
				t.Fatalf("Story checker selection = %t, want %t: %v", hasLint, tc.wantLint, got)
			}
			if hasTests := requireCommandSet([][]string{tests}, got) == nil; hasTests != tc.wantTests {
				t.Fatalf("Story checker self-tests selection = %t, want %t: %v", hasTests, tc.wantTests, got)
			}
		})
	}
}
