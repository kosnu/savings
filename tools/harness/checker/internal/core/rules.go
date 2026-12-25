package core

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"sort"
	"strings"
)

type Rule struct {
	ID      string `json:"id"`
	File    string `json:"file"`
	Applies struct {
		Paths []string `json:"paths"`
	} `json:"applies_to"`
	Depends []string `json:"depends_on"`
}
type RuleMap struct {
	Version int `json:"version"`
	Rules   []struct {
		Rule
		Related   []string `json:"related"`
		Overrides []string `json:"overrides"`
	} `json:"rules"`
	Routing struct {
		Governed []string `json:"governed_paths"`
		Surfaces []struct {
			ID       string   `json:"id"`
			Paths    []string `json:"paths"`
			Required []string `json:"required_rules"`
		} `json:"surfaces"`
	} `json:"review_routing"`
}

// このリポジトリで検査する最上位の単語値と、ヘッダーが閉じているかを返す。
func frontMatterWords(data []byte) (map[string][]string, bool) {
	lines := strings.Split(strings.TrimPrefix(string(data), "\ufeff"), "\n")
	if strings.TrimSuffix(lines[0], "\r") != "---" {
		return nil, false
	}
	values := map[string][]string{}
	for _, line := range lines[1:] {
		line = strings.TrimSuffix(line, "\r")
		if line == "---" {
			return values, true
		}
		key, raw, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		key = strings.TrimRight(key, " \t")
		if len(key) >= 2 && (key[0] == '\'' || key[0] == '"') && key[len(key)-1] == key[0] {
			key = key[1 : len(key)-1]
		}
		raw = strings.TrimSpace(raw)
		// 読み取れない値も1件に数え、同じキーの別の値だけで検査を通さない。
		word := ""
		if strings.HasPrefix(raw, "'") || strings.HasPrefix(raw, `"`) {
			value, rest, found := strings.Cut(raw[1:], string(raw[0]))
			if found && (strings.TrimSpace(rest) == "" || strings.HasPrefix(strings.TrimSpace(rest), "#")) {
				word = value
			}
		} else if !strings.HasPrefix(raw, "*") {
			fields := strings.Fields(raw)
			if len(fields) == 1 || len(fields) > 1 && strings.HasPrefix(fields[1], "#") {
				word = fields[0]
			}
		}
		values[key] = append(values[key], word)
	}
	return values, false
}

func isADR(path string, header map[string][]string) bool {
	return strings.Contains("/"+path, "/adr/") || slices.Contains(header["doc_type"], "adr")
}

func glob(pattern, value string) (bool, error) {
	for _, segment := range strings.Split(pattern, "/") {
		if strings.Contains(segment, "**") && segment != "**" {
			return false, fmt.Errorf("** must occupy an entire path segment: %s", pattern)
		}
	}
	if strings.ContainsAny(pattern, "[]{}\\") {
		return false, fmt.Errorf("unsupported glob %s", pattern)
	}
	var b strings.Builder
	b.WriteByte('^')
	for i := 0; i < len(pattern); i++ {
		switch pattern[i] {
		case '*':
			if i+1 < len(pattern) && pattern[i+1] == '*' {
				i++
				if i+1 < len(pattern) && pattern[i+1] == '/' {
					i++
					b.WriteString("(?:.*/)?")
				} else {
					b.WriteString(".*")
				}
			} else {
				b.WriteString("[^/]*")
			}
		case '?':
			b.WriteString("[^/]")
		default:
			b.WriteString(regexp.QuoteMeta(pattern[i : i+1]))
		}
	}
	b.WriteByte('$')
	re, e := regexp.Compile(b.String())
	if e != nil {
		return false, e
	}
	return re.MatchString(value), nil
}
func matches(patterns []string, path string) (bool, error) {
	yes := false
	for _, p := range patterns {
		m, e := glob(p, path)
		if e != nil {
			return false, e
		}
		yes = yes || m
	}
	return yes, nil
}
func ResolveRules(root string, paths []string) ([]Rule, error) {
	b, e := os.ReadFile(filepath.Join(root, "docs/harness/rule-map.json"))
	if e != nil {
		return nil, e
	}
	var rm RuleMap
	if e = json.Unmarshal(b, &rm); e != nil {
		return nil, e
	}
	if rm.Version != 2 {
		return nil, fmt.Errorf("unsupported rule-map version")
	}
	byID := map[string]Rule{}
	for _, r := range rm.Rules {
		if r.ID == "" || !validPath(r.File) {
			return nil, fmt.Errorf("invalid rule")
		}
		if !strings.HasSuffix(r.File, ".md") {
			return nil, fmt.Errorf("rule %s: use the owning Markdown document instead of %s", r.ID, r.File)
		}
		if strings.HasPrefix(r.File, ".agents/skills/") && !skillReferencePath(r.File) ||
			strings.HasPrefix(r.File, ".github/skills/") ||
			(strings.HasPrefix(r.File, ".github/instructions/") && strings.HasSuffix(r.File, ".instructions.md")) {
			return nil, fmt.Errorf("rule %s: use the owning document as file and put the instruction path in applies_to.paths: %s", r.ID, r.File)
		}
		if skill := skillReferenceOwner(r.File); skill != "" {
			if info, err := os.Stat(filepath.Join(root, skill)); err != nil || !info.Mode().IsRegular() {
				return nil, fmt.Errorf("rule %s: skill reference has no owning skill: %s", r.ID, r.File)
			}
		}
		data, e := os.ReadFile(filepath.Join(root, r.File))
		if e != nil {
			return nil, e
		}
		header, _ := frontMatterWords(data)
		if isADR(r.File, header) {
			return nil, fmt.Errorf("ADR history cannot be a required rule: %s", r.ID)
		}
		if slices.Contains(header["status"], "deprecated") {
			return nil, fmt.Errorf("rule %s: replace deprecated source with the current policy: %s", r.ID, r.File)
		}
		if _, ok := byID[r.ID]; ok {
			return nil, fmt.Errorf("duplicate rule %s", r.ID)
		}
		byID[r.ID] = r.Rule
		if _, e = matches(r.Applies.Paths, ""); e != nil {
			return nil, e
		}
	}
	for _, r := range rm.Rules {
		for _, ids := range [][]string{r.Related, r.Overrides} {
			for _, id := range ids {
				if _, ok := byID[id]; !ok {
					return nil, fmt.Errorf("rule %s references unknown rule %s", r.ID, id)
				}
			}
		}
	}
	if _, e = matches(rm.Routing.Governed, ""); e != nil {
		return nil, e
	}
	for _, surface := range rm.Routing.Surfaces {
		if _, e = matches(surface.Paths, ""); e != nil {
			return nil, e
		}
		for _, id := range surface.Required {
			if _, ok := byID[id]; !ok {
				return nil, fmt.Errorf("unknown surface rule %s", id)
			}
		}
	}
	selected := map[string]bool{}
	for _, p := range paths {
		governed, e := matches(rm.Routing.Governed, p)
		if e != nil {
			return nil, e
		}
		surface := false
		for _, s := range rm.Routing.Surfaces {
			m, e := matches(s.Paths, p)
			if e != nil {
				return nil, e
			}
			if m {
				surface = true
				for _, id := range s.Required {
					selected[id] = true
				}
			}
		}
		if governed && !surface {
			return nil, fmt.Errorf("governed path has no surface: %s", p)
		}
		for _, r := range rm.Rules {
			m, e := matches(r.Applies.Paths, p)
			if e != nil {
				return nil, e
			}
			if owner := skillReferenceOwner(r.File); m || owner != "" && (p == r.File || p == owner) {
				selected[r.ID] = true
			}
		}
	}
	visiting := map[string]bool{}
	done := map[string]bool{}
	var walk func(string) error
	walk = func(id string) error {
		if visiting[id] {
			return fmt.Errorf("rule dependency cycle: %s", id)
		}
		if done[id] {
			return nil
		}
		r, ok := byID[id]
		if !ok {
			return fmt.Errorf("unknown rule %s", id)
		}
		visiting[id] = true
		for _, dep := range r.Depends {
			if e := walk(dep); e != nil {
				return e
			}
		}
		delete(visiting, id)
		done[id] = true
		return nil
	}
	for id := range byID {
		if e = walk(id); e != nil {
			return nil, e
		}
	}
	for id := range selected {
		if _, ok := byID[id]; !ok {
			return nil, fmt.Errorf("unknown required rule %s", id)
		}
	}
	var include func(string)
	include = func(id string) {
		for _, dep := range byID[id].Depends {
			if !selected[dep] {
				selected[dep] = true
				include(dep)
			}
		}
	}
	for id := range selected {
		include(id)
	}
	out := []Rule{}
	for id := range selected {
		out = append(out, byID[id])
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out, nil
}
func ensureRules(required []RuleSource, provided []string) error {
	set := map[string]bool{}
	for _, r := range provided {
		set[r] = true
	}
	for _, r := range required {
		if !set[r.ID] {
			return fmt.Errorf("required rule not acknowledged: %s", r.ID)
		}
	}
	return nil
}

func skillReferencePath(name string) bool {
	parts := strings.Split(name, "/")
	return len(parts) == 5 && parts[0] == ".agents" && parts[1] == "skills" &&
		parts[2] != "" && parts[3] == "references" && parts[4] != "SKILL.md" && strings.HasSuffix(parts[4], ".md")
}

// 登録済みのスキル正本から入口を導出し、適用pathの重複登録を不要にする。
func skillReferenceOwner(name string) string {
	if !skillReferencePath(name) {
		return ""
	}
	return strings.Join(strings.Split(name, "/")[:3], "/") + "/SKILL.md"
}
