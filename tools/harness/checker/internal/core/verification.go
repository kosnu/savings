package core

import (
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

func (s *Checker) mandatoryCommands(paths []string) [][]string {
	out := [][]string{{"git", "diff", "--check"}}
	if s.BaseRef != "" {
		out = append(out, []string{"python3", "-B", "docs/harness/scripts/validate_accepted_adrs.py", "--repo-root", ".", "--base-ref", s.BaseRef})
	}
	for _, module := range []string{"tools/harness/checker", "tools/harness/session-metrics", "tools/harness/evals"} {
		if slices.ContainsFunc(paths, func(p string) bool { return strings.HasPrefix(p, module+"/") }) {
			out = append(out, []string{"go", "-C", module, "test", "./..."}, []string{"go", "-C", module, "vet", "./..."})
		}
	}
	verifierTests, isolatedDB := false, false
	for _, p := range paths {
		if strings.HasPrefix(p, "tools/supabase-check/") &&
			(strings.HasSuffix(p, ".go") || p == "tools/supabase-check/go.mod" || p == "tools/supabase-check/go.sum") {
			verifierTests = true
			isolatedDB = isolatedDB || !strings.HasSuffix(p, "_test.go")
		}
		switch p {
		case "apps/api/supabase/config.toml", "apps/api/supabase/operations/account_deletion_jobs.sql",
			"docs/harness/contracts/monthly-budget/changes.json", "docs/harness/contracts/summary/monthly.json":
			isolatedDB = true
		}
		if strings.HasSuffix(p, ".sql") && (strings.HasPrefix(p, "apps/api/supabase/migrations/") ||
			strings.HasPrefix(p, "apps/api/supabase/tests/")) {
			isolatedDB = true
		}
	}
	if verifierTests {
		out = append(out, []string{"go", "-C", "tools/supabase-check", "test", "./..."}, []string{"go", "-C", "tools/supabase-check", "vet", "./..."})
	}
	if isolatedDB {
		// pnpmのPATHでrepo指定のSupabase CLIを使い、HostedではなくCIと同じ隔離検証を実行する。
		out = append(out, []string{"pnpm", "exec", "go", "-C", "tools/supabase-check", "run", ".", "local", "--root", "../.."})
	}
	web, story := false, false
	for _, p := range paths {
		appRuntime := strings.HasPrefix(p, "apps/web/") && !strings.HasPrefix(p, "apps/web/docs/") && !strings.HasSuffix(p, ".md")
		if appRuntime || p == "package.json" || p == "pnpm-lock.yaml" || p == "pnpm-workspace.yaml" || p == "vite.config.ts" || p == "tools/lint/feature-boundaries.mjs" || strings.HasPrefix(p, "tsconfig") {
			web = true
		}
		if strings.HasPrefix(p, "apps/web/.storybook-test/") || p == "apps/web/.storybook/preview.tsx" || p == "apps/web/.storybook/vitest.setup.ts" || p == "apps/web/vitest.config.ts" {
			story = true
		}
		if appRuntime && (strings.Contains(p, ".stories.") || strings.Contains(p, "storybook")) {
			now, _ := os.ReadFile(filepath.Join(s.Root, p))
			before, _ := git(s.Root, "show", s.Base+":"+p)
			if strings.Contains(string(now), "browser-test") || strings.Contains(string(before), "browser-test") {
				story = true
			}
		}
	}
	if web {
		for _, name := range []string{"web:lint", "web:format-check", "web:typecheck", "web:test:unit-integration"} {
			out = append(out, []string{"pnpm", "run", name})
		}
	}
	if story {
		out = append(out, []string{"pnpm", "run", "web:test:storybook"})
	}
	if slices.Contains(paths, "tools/harness/tests/test_shared_gate.py") || slices.Contains(paths, "tools/lint/feature-boundaries.mjs") || slices.Contains(paths, "vite.config.ts") || slices.Contains(paths, ".vite-hooks/pre-commit") {
		out = append(out, []string{"python3", "-B", "-m", "unittest", "-v", "tools.harness.tests.test_shared_gate"})
	}
	sharedStoryTool := slices.Contains(paths, "tools/lint/shared-ui-stories.mjs") || slices.Contains(paths, "tools/lint/shared-ui-stories.test.mjs")
	if sharedStoryTool {
		out = append(out, []string{"node", "--test", "tools/lint/shared-ui-stories.test.mjs"})
	}
	if sharedStoryTool || slices.ContainsFunc(paths, func(p string) bool {
		return strings.HasPrefix(p, "apps/web/src/components/") && (strings.HasSuffix(p, "/index.ts") || strings.HasSuffix(p, ".tsx"))
	}) {
		out = append(out, []string{"node", "tools/lint/shared-ui-stories.mjs", "--base", s.Base})
	}
	return out
}
func requireCommandSet(required, commands [][]string) error {
	for _, want := range required {
		found := false
		for _, got := range commands {
			normalized := []string{}
			for _, arg := range got {
				if arg != "-count=1" || len(got) < 4 || got[0] != "go" || got[3] != "test" {
					normalized = append(normalized, arg)
				}
			}
			if digest(want) == digest(normalized) {
				found = true
			}
		}
		if !found {
			return fmt.Errorf("required verification command absent: %v", want)
		}
	}
	return nil
}
