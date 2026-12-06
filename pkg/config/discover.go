package config

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// DiscoveredCLIProject 本机扫描到的 CLI 项目信息
type DiscoveredCLIProject struct {
	Name             string   `json:"name"`
	WorkDir          string   `json:"work_dir"`
	Sources          []string `json:"sources"`
	RecommendedAgent string   `json:"recommended_agent"`
	LastUsedAt       int64    `json:"last_used_at"`
	Exists           bool     `json:"exists"`
	ExistingID       string   `json:"existing_id,omitempty"`
	ExistingName     string   `json:"existing_name,omitempty"`
}

func isIgnoredDiscoverDir(normDir, homeDir string) bool {
	if normDir == "" || normDir == "/" || normDir == `C:\` {
		return true
	}
	if homeDir != "" && normDir == NormalizeWorkDir(homeDir) {
		return true
	}
	lower := strings.ToLower(normDir)
	ignoredPrefixes := []string{
		"/tmp", "/private/tmp", "/var/folders", "/private/var/folders",
		"/system", "/library", "/usr", "/bin", "/sbin",
	}
	for _, p := range ignoredPrefixes {
		if lower == p || strings.HasPrefix(lower, p+"/") {
			return true
		}
	}
	info, err := os.Stat(normDir)
	return err != nil || !info.IsDir()
}

// DiscoverCLIProjects 扫描本机 Claude / Codex / Gemini CLI 使用过的项目工作目录
func DiscoverCLIProjects(existing []ProjectConfig) []DiscoveredCLIProject {
	homeDir, err := os.UserHomeDir()
	if err != nil || homeDir == "" {
		return nil
	}

	existingMap := make(map[string]ProjectConfig, len(existing))
	for _, p := range existing {
		norm := NormalizeWorkDir(p.WorkDir)
		if norm != "" {
			existingMap[norm] = p
		}
	}

	type aggItem struct {
		workDir   string
		sourceSet map[string]bool
		lastUsed  int64
		lastAgent string
	}
	aggMap := make(map[string]*aggItem)

	addEntry := func(rawDir, source string, ts int64) {
		norm := NormalizeWorkDir(rawDir)
		if isIgnoredDiscoverDir(norm, homeDir) {
			return
		}
		item, ok := aggMap[norm]
		if !ok {
			item = &aggItem{
				workDir:   norm,
				sourceSet: make(map[string]bool),
			}
			aggMap[norm] = item
		}
		item.sourceSet[source] = true
		if ts >= item.lastUsed {
			item.lastUsed = ts
			item.lastAgent = source
		} else if item.lastAgent == "" {
			item.lastAgent = source
		}
	}

	// 1. 扫描 Claude Code (~/.claude.json + ~/.claude/projects)
	claudeJSONPath := filepath.Join(homeDir, ".claude.json")
	if data, err := os.ReadFile(claudeJSONPath); err == nil {
		var cj struct {
			Projects map[string]any `json:"projects"`
		}
		if json.Unmarshal(data, &cj) == nil {
			for dir := range cj.Projects {
				var modTs int64
				if info, err := os.Stat(dir); err == nil {
					modTs = info.ModTime().UnixMilli()
				}
				addEntry(dir, "claude", modTs)
			}
		}
	}

	claudeProjBase := filepath.Join(homeDir, ".claude", "projects")
	if dirs, err := os.ReadDir(claudeProjBase); err == nil {
		for _, d := range dirs {
			if !d.IsDir() {
				continue
			}
			subDir := filepath.Join(claudeProjBase, d.Name())
			files, err := os.ReadDir(subDir)
			if err != nil {
				continue
			}
			for _, f := range files {
				if f.IsDir() || !strings.HasSuffix(f.Name(), ".jsonl") {
					continue
				}
				info, err := f.Info()
				if err != nil {
					continue
				}
				if cwd := readClaudeCwd(filepath.Join(subDir, f.Name())); cwd != "" {
					addEntry(cwd, "claude", info.ModTime().UnixMilli())
					break
				}
			}
		}
	}

	// 2. 扫描 Codex CLI (~/.codex/sessions/**/*.jsonl)
	codexBase := filepath.Join(homeDir, ".codex", "sessions")
	_ = filepath.WalkDir(codexBase, func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".jsonl") {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return nil
		}
		if cwd := readCodexCwd(path); cwd != "" {
			addEntry(cwd, "codex", info.ModTime().UnixMilli())
		}
		return nil
	})

	// 3. 扫描 Gemini CLI (~/.gemini/projects.json)
	geminiProjPath := filepath.Join(homeDir, ".gemini", "projects.json")
	if data, err := os.ReadFile(geminiProjPath); err == nil {
		var gj struct {
			Projects map[string]any `json:"projects"`
		}
		if json.Unmarshal(data, &gj) == nil {
			for dir := range gj.Projects {
				var modTs int64
				if info, err := os.Stat(dir); err == nil {
					modTs = info.ModTime().UnixMilli()
				}
				addEntry(dir, "gemini", modTs)
			}
		}
	}

	var result []DiscoveredCLIProject
	for norm, item := range aggMap {
		var sources []string
		for _, s := range []string{"codex", "claude", "gemini"} {
			if item.sourceSet[s] {
				sources = append(sources, s)
			}
		}
		name := filepath.Base(norm)
		if name == "" || name == "." || name == "/" {
			name = norm
		}
		rec := DiscoveredCLIProject{
			Name:             name,
			WorkDir:          norm,
			Sources:          sources,
			RecommendedAgent: item.lastAgent,
			LastUsedAt:       item.lastUsed,
		}
		if ex, ok := existingMap[norm]; ok {
			rec.Exists = true
			rec.ExistingID = ex.ID
			rec.ExistingName = ex.Name
		}
		result = append(result, rec)
	}

	// 排序：未导入的排在前面，然后按最近活跃时间倒序
	sort.Slice(result, func(i, j int) bool {
		if result[i].Exists != result[j].Exists {
			return !result[i].Exists
		}
		if result[i].LastUsedAt != result[j].LastUsedAt {
			return result[i].LastUsedAt > result[j].LastUsedAt
		}
		return result[i].WorkDir < result[j].WorkDir
	})

	return result
}

func readClaudeCwd(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	scanner := bufio.NewScanner(f)
	for i := 0; i < 12 && scanner.Scan(); i++ {
		var obj map[string]any
		if json.Unmarshal(scanner.Bytes(), &obj) == nil {
			if cwd, ok := obj["cwd"].(string); ok && cwd != "" {
				return cwd
			}
		}
	}
	return ""
}

func readCodexCwd(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	scanner := bufio.NewScanner(f)
	for i := 0; i < 4 && scanner.Scan(); i++ {
		var obj struct {
			Payload struct {
				Cwd string `json:"cwd"`
			} `json:"payload"`
		}
		if json.Unmarshal(scanner.Bytes(), &obj) == nil && obj.Payload.Cwd != "" {
			return obj.Payload.Cwd
		}
	}
	return ""
}

// ImportProjects 批量导入本机 CLI 项目；同目录已存在的项目执行安全合并（保留原有名称和 Deploy 配置）
func (c *Config) ImportProjects(items []ProjectConfig) (added int, merged int, err error) {
	c.mu.Lock()
	for _, item := range items {
		normDir := NormalizeWorkDir(item.WorkDir)
		if normDir == "" {
			continue
		}
		name := strings.TrimSpace(item.Name)
		if name == "" {
			name = filepath.Base(normDir)
		}
		agent := strings.TrimSpace(item.Agent)
		if agent == "" {
			agent = c.SelectedAgent
		}

		// 查找同目录项目是否已存在
		existIdx := -1
		for i, p := range c.Projects {
			if NormalizeWorkDir(p.WorkDir) == normDir {
				existIdx = i
				break
			}
		}

		if existIdx >= 0 {
			// 安全合并：保留原有 ID、Name 和所有 DeployApps，仅按导入选择更新/补充 Agent
			if agent != "" {
				c.Projects[existIdx].Agent = agent
			}
			if c.Projects[existIdx].Name == "" {
				c.Projects[existIdx].Name = name
			}
			merged++
		} else {
			newProj := ProjectConfig{
				ID:      fmt.Sprintf("proj-%s-%d", generateRandomToken(4), time.Now().Unix()%10000),
				Name:    name,
				WorkDir: normDir,
				Agent:   agent,
			}
			c.Projects = append(c.Projects, newProj)
			added++
		}
	}
	c.syncTopFieldsFromActiveLocked()
	snapshot := c.ConfigData
	c.mu.Unlock()

	if saveErr := c.Save(); saveErr != nil {
		return added, merged, saveErr
	}
	c.notifyListeners(snapshot)
	return added, merged, nil
}
