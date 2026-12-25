package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestIndexedSkillReferenceTrialFiles(t *testing.T) {
	const ref = ".agents/skills/example/references/policy.md"
	var index ruleIndex
	if err := json.Unmarshal([]byte(`{"rules":[{"id":"policy.code-review","file":"`+ref+`"}]}`), &index); err != nil {
		t.Fatal(err)
	}
	if !allowTrialFile(ref, "", false, index) || index.reviewPolicyPath() != ref || (ruleIndex{}).reviewPolicyPath() != "docs/harness/policies/code-review.md" {
		t.Fatal("indexed reference did not reach trial")
	}
	excluded := []string{".agents/skills/other/SKILL.md", ".agents/skills/example/references/unrelated.md"}
	for _, other := range excluded {
		if allowTrialFile(other, "", false, index) {
			t.Fatalf("unrelated file reached trial: %s", other)
		}
	}

	files := map[string][]byte{}
	for _, name := range append(excluded, ref) {
		if allowTrialFile(name, "", false, index) {
			files[name] = []byte("reference")
		}
	}
	work := t.TempDir()
	r := runner{command: func([]string, string, time.Duration, []byte) (int, []byte, []byte, error) {
		return 0, nil, nil, nil
	}}
	if err := r.setup(work, files, false); err != nil {
		t.Fatal(err)
	}
	if b, err := os.ReadFile(filepath.Join(work, ref)); err != nil || string(b) != "reference" {
		t.Fatalf("workspace reference: %s, %v", b, err)
	}
	for _, name := range excluded {
		if _, err := os.Stat(filepath.Join(work, name)); !os.IsNotExist(err) {
			t.Fatalf("unrelated file exists in workspace: %s, %v", name, err)
		}
	}
}
