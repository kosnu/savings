package core

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"os/exec"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"time"
)

const shipLookupTimeout = 30 * time.Second

// CheckChangesは差分に含まれる文書を検査し、適用規約を解決する。
func CheckChanges(root, baseRef string) error {
	if required(baseRef) != nil {
		return fmt.Errorf("base ref required")
	}
	b, e := git(root, "merge-base", "HEAD", baseRef)
	if e != nil {
		return e
	}
	s := &Checker{Root: root, Base: strings.TrimSpace(string(b))}
	before, e := s.snapshot(s.Base)
	if e != nil {
		return e
	}
	after, e := s.snapshot("work")
	if e != nil {
		return e
	}
	paths := changed(before, after)
	if e = s.checkDocuments(paths, before, after); e != nil {
		return e
	}
	_, e = ResolveRules(root, paths)
	return e
}

// 規約で使う相対リンクのファイル部分だけを扱う。見出しや参照形式はレビューで確認する。
var (
	docLink  = regexp.MustCompile(`\[[^\]]*\]\(<?([^<>\s()]+)>?(?:\s+"[^"]*")?\)`)
	codeSpan = regexp.MustCompile("`+[^`]*`+")
)

func missingDocuments(source string, data []byte, files Snapshot) []string {
	var missing []string
	var fence string
	for line := range strings.Lines(string(data)) {
		if strings.HasPrefix(line, "    ") || strings.HasPrefix(line, "\t") {
			continue
		}
		line = strings.TrimSpace(line)
		if fence != "" {
			if strings.HasPrefix(line, fence) && strings.Trim(line, fence[:1]) == "" {
				fence = ""
			}
			continue
		}
		if strings.HasPrefix(line, "```") || strings.HasPrefix(line, "~~~") {
			fence = line[:len(line)-len(strings.TrimLeft(line, line[:1]))]
			continue
		}
		for _, match := range docLink.FindAllStringSubmatch(codeSpan.ReplaceAllString(line, ""), -1) {
			u, err := url.Parse(match[1])
			if err != nil || u.IsAbs() || u.Host != "" || path.IsAbs(u.Path) || !strings.HasSuffix(u.Path, ".md") {
				continue
			}
			target := path.Join(path.Dir(source), u.Path)
			if _, ok := files[target]; !ok {
				missing = append(missing, target)
			}
		}
	}
	return missing
}

func guidanceDocument(p string, entry Entry) bool {
	return strings.HasSuffix(p, ".md") && (entry.adr || path.Base(p) == "AGENTS.md" ||
		strings.HasPrefix(p, ".agents/skills/") || strings.HasPrefix(p, ".github/skills/") ||
		strings.HasPrefix(p, ".github/instructions/") || strings.HasPrefix(p, ".github/agents/") ||
		strings.HasPrefix(p, "docs/ai-driven-development/") || p == "docs/harness/index.md" ||
		strings.HasPrefix(p, "docs/harness/policies/") || strings.HasPrefix(p, "apps/web/docs/policies/"))
}

// 未変更の文書は、明示された現行の入口と規約正本だけを検査する。
func guidanceEntrypoint(p string) bool {
	return path.Base(p) == "AGENTS.md" || p == "docs/harness/index.md" ||
		(path.Base(p) == "SKILL.md" && (strings.HasPrefix(p, ".agents/skills/") ||
			strings.HasPrefix(p, ".github/skills/"))) ||
		(strings.HasPrefix(p, ".github/instructions/") && strings.HasSuffix(p, ".instructions.md")) ||
		(strings.HasPrefix(p, ".github/agents/") && strings.HasSuffix(p, ".agent.md"))
}

func (s *Checker) checkDocuments(paths []string, before, after Snapshot) error {
	removed := map[string]bool{}
	for _, p := range paths {
		if _, present := after[p]; !present {
			if strings.HasSuffix(p, ".md") {
				removed[p] = true
			}
			continue
		}
		if path.Dir(p) == "docs" && strings.EqualFold(path.Ext(p), ".md") && p != "docs/README.md" && p != "docs/architecture.md" {
			return fmt.Errorf("%s: 文書の責務に合うディレクトリへ配置してください (docs/harness/policies/documentation-policy.md#配置先)", p)
		}
		if !guidanceDocument(p, after[p]) {
			continue
		}
		const copilot = ".github/instructions/code-review.instructions.md"
		if after[p].Mode == "120000" {
			if p == copilot {
				return fmt.Errorf("%s: store the review instructions in a regular file so the verified snapshot includes excludeAgent", p)
			}
			continue
		}
		data, err := os.ReadFile(filepath.Join(s.Root, p))
		if err != nil {
			return err
		}
		if p == copilot {
			header, closed := frontMatterWords(data)
			if !closed || !slices.Equal(header["applyTo"], []string{"**"}) || !slices.Equal(header["excludeAgent"], []string{"cloud-agent"}) {
				return fmt.Errorf("%s: set applyTo: \"**\" and excludeAgent: cloud-agent in the review instructions front matter", p)
			}
		}
		missing := missingDocuments(p, data, after)
		if len(missing) > 0 && before[p].adr {
			// 保護履歴に元からある欠落だけを除き、追記した同じ参照は検査する。
			old, err := git(s.Root, "show", s.Base+":"+p)
			if err != nil {
				return err
			}
			for _, prior := range missingDocuments(p, old, before) {
				if i := slices.Index(missing, prior); i >= 0 {
					missing = slices.Delete(missing, i, i+1)
				}
			}
		}
		if len(missing) > 0 {
			return fmt.Errorf("%s: リンク先 %s がありません。実在する文書への相対リンクに修正してください", p, missing[0])
		}
	}
	if len(removed) == 0 {
		return nil
	}

	rm, err := readRuleMap(s.Root)
	if err != nil {
		return err
	}
	owners := make(map[string]bool, len(rm.Rules))
	for _, rule := range rm.Rules {
		owners[rule.File] = true
	}
	var sources []string
	for p, entry := range after {
		if before[p] == entry && !entry.adr && entry.Mode != "120000" && (owners[p] || guidanceEntrypoint(p)) {
			sources = append(sources, p)
		}
	}
	slices.Sort(sources)
	for _, source := range sources {
		data, err := os.ReadFile(filepath.Join(s.Root, source))
		if err != nil {
			return err
		}
		for _, target := range missingDocuments(source, data, after) {
			if removed[target] {
				return fmt.Errorf("%s: リンク先 %s がありません。実在する文書への相対リンクに修正してください", source, target)
			}
		}
	}
	return nil
}

// VerificationContext は実差分に適用する規約とコマンドを返す。
type VerificationContext struct {
	Base        string       `json:"base"`
	Changed     []string     `json:"changed"`
	Rules       []RuleSource `json:"rules"`
	Commands    [][]string   `json:"commands"`
	fingerprint string
}

type RuleSource struct {
	ID   string `json:"id"`
	File string `json:"file"`
}

func (s *Checker) prepare(paths []string, legacy bool) (VerificationContext, error) {
	var v VerificationContext
	if required(s.Base) != nil || len(paths) == 0 {
		return v, fmt.Errorf("baseline and explicit scope paths required")
	}
	for _, p := range paths {
		if !validPath(p) {
			return v, fmt.Errorf("invalid scope path %q", p)
		}
	}
	baseline, err := git(s.Root, "rev-parse", "--verify", "--end-of-options", s.Base+"^{commit}")
	if err != nil {
		return v, err
	}
	v.Base = strings.TrimSpace(string(baseline))
	base, err := s.snapshot(v.Base)
	if err != nil {
		return v, err
	}
	work, fp, err := s.current()
	if err != nil {
		return v, err
	}
	v.fingerprint = fp
	v.Changed = changed(base, work)
	if err = checkScope(paths, v.Changed, work, legacy); err != nil {
		return v, err
	}
	if !legacy && len(v.Changed) == 0 {
		return v, fmt.Errorf("no changes against baseline")
	}
	pinned := Checker{Root: s.Root, Base: v.Base, BaseRef: s.BaseRef}
	if err = pinned.checkDocuments(v.Changed, base, work); err != nil {
		return v, err
	}
	rules, err := ResolveRules(s.Root, v.Changed)
	if err != nil {
		return v, err
	}
	v.Rules = make([]RuleSource, 0, len(rules))
	for _, r := range rules {
		v.Rules = append(v.Rules, RuleSource{ID: r.ID, File: r.File})
	}
	// 配信先はTaskの比較元SHAから推定できない。削除や種別変更では変更前も調べる。
	adrChanged := slices.ContainsFunc(v.Changed, func(p string) bool { return base[p].adr || work[p].adr })
	if (adrChanged || s.BaseRef != "") && !strings.HasPrefix(strings.TrimPrefix(s.BaseRef, "refs/remotes/"), "origin/") {
		return v, fmt.Errorf("for ADR history supply --base-ref origin/<delivery-branch> in addition to --base")
	}
	v.Commands = pinned.mandatoryCommands(v.Changed)
	if !legacy {
		// stage済み・commit済みの変更も比較元から検査する。
		v.Commands[0] = []string{"git", "diff", "--check", v.Base, "--"}
	}
	return v, nil
}

func (s *Checker) Plan(paths []string) (VerificationContext, error) {
	return s.prepare(paths, false)
}

// VerifyScope は表示済みの計画を信用せず、実行時の差分から再計算する。
func (s *Checker) VerifyScope(paths []string, diagnostics io.Writer) (Verification, error) {
	v, err := s.Plan(paths)
	if err != nil {
		return Verification{}, err
	}
	result, err := s.runChecks(v.Commands, v.fingerprint, diagnostics)
	result.Context = &v
	return result, err
}

// Verify は追加コマンドを指定する既存の計画入力も検査する。
func (s *Checker) Verify(plan VerificationPlan, diagnostics io.Writer) (Verification, error) {
	empty := Verification{Results: []Result{}}
	v, err := s.prepare(plan.Paths, true)
	if err != nil {
		return empty, err
	}
	for _, c := range plan.Commands {
		if len(c) == 0 || required(c...) != nil {
			return empty, fmt.Errorf("empty command")
		}
	}
	if err := requireCommandSet(v.Commands, plan.Commands); err != nil {
		return empty, err
	}
	if err := ensureRules(v.Rules, plan.Rules); err != nil {
		return empty, err
	}
	return s.runChecks(plan.Commands, v.fingerprint, diagnostics)
}

func (s *Checker) runChecks(commands [][]string, fp string, diagnostics io.Writer) (Verification, error) {
	result := Verification{Results: []Result{}}
	if diagnostics == nil {
		diagnostics = io.Discard
	}
	var failures []error
	for i, args := range commands {
		c := exec.Command(args[0], args[1:]...)
		c.Dir = s.Root
		c.Stdout = diagnostics
		c.Stderr = diagnostics
		// 親終了後の出力待ちだけを制限する。通常の検証実行時間には上限を設けない。
		err := runProcessGroup(c, "verification")
		exit := 0
		if err != nil {
			exit = -1
			var ee *exec.ExitError
			if errors.As(err, &ee) {
				exit = ee.ExitCode()
			}
			if exit == 0 {
				exit = -1
			}
			failures = append(failures, fmt.Errorf("verification command %d failed (exit %d)", i, exit))
		}
		result.Results = append(result.Results, Result{Index: i, Exit: exit})
	}
	_, after, e := s.current()
	if e != nil {
		return result, errors.Join(append(failures, e)...)
	}
	result.Stable = fp == after
	if !result.Stable {
		failures = append(failures, fmt.Errorf("verification changed worktree content or mode"))
	}
	return result, errors.Join(failures...)
}

// ShipCheckはstageの内容とmodeを検査する。検証・レビューの実施判断はworkflowが担う。
func (s *Checker) ShipCheck() error {
	work, _, e := s.current()
	if e != nil {
		return e
	}
	index, e := s.snapshot("index")
	if e != nil {
		return e
	}
	if digest(work) != digest(index) {
		return fmt.Errorf("staged content/mode differs from worktree")
	}
	_, e = git(s.Root, "diff", "--cached", "--check")
	return e
}

// Shipは配信済みのcommit・remote・PRを照合し、追加ファイルを作らない。
func (s *Checker) Ship(ship Ship) error {
	return s.ship(ship, shipLookupTimeout)
}

func (s *Checker) ship(ship Ship, timeout time.Duration) error {
	if e := required(ship.Commit, ship.Remote, ship.Branch, ship.PR, ship.Base); e != nil {
		return e
	}
	if e := s.ShipCheck(); e != nil {
		return e
	}
	head, e := git(s.Root, "rev-parse", "HEAD")
	if e != nil {
		return e
	}
	if strings.TrimSpace(string(head)) != ship.Commit {
		return fmt.Errorf("ship commit is not HEAD")
	}
	commit, e := s.snapshot(ship.Commit)
	if e != nil {
		return e
	}
	work, _, e := s.current()
	if e != nil {
		return e
	}
	if digest(commit) != digest(work) {
		return fmt.Errorf("commit differs from worktree")
	}
	remote, e := s.shipLookup(timeout, "remote SHA", "git", "ls-remote", ship.Remote, "refs/heads/"+ship.Branch)
	if e != nil {
		return e
	}
	fields := strings.Fields(string(remote))
	if len(fields) != 2 || fields[0] != ship.Commit || fields[1] != "refs/heads/"+ship.Branch {
		return fmt.Errorf("remote branch does not match ship commit")
	}
	b, e := s.shipLookup(timeout, "PR", "gh", "pr", "view", ship.PR, "--json", "headRefOid,headRefName,baseRefName,state")
	if e != nil {
		return e
	}
	var pr struct{ HeadRefOid, HeadRefName, BaseRefName, State string }
	if e = json.Unmarshal(b, &pr); e != nil {
		return e
	}
	if pr.HeadRefOid != ship.Commit || pr.HeadRefName != ship.Branch || pr.BaseRefName != ship.Base || pr.State != "OPEN" {
		return fmt.Errorf("PR head, base branch or state mismatch")
	}
	return nil
}

func (s *Checker) shipLookup(timeout time.Duration, target, name string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	c := exec.CommandContext(ctx, name, args...)
	c.Dir = s.Root
	var output bytes.Buffer
	c.Stdout = &output
	err := runProcessGroup(c, "ship lookup")
	if ctx.Err() != nil {
		return nil, fmt.Errorf("ship verification incomplete: %s lookup timed out after %s: %w", target, timeout, errors.Join(ctx.Err(), err))
	}
	if err != nil {
		return nil, fmt.Errorf("cannot verify %s: %w", target, err)
	}
	return output.Bytes(), nil
}
