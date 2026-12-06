package config

import (
	"path/filepath"
	"testing"
)

func TestImportProjectsAddAndMerge(t *testing.T) {
	tmpRoot := t.TempDir()
	existingDir := filepath.Join(tmpRoot, "app-existing")
	newDir := filepath.Join(tmpRoot, "app-new")

	cfg := &Config{
		filePath: filepath.Join(tmpRoot, "config.json"),
		ConfigData: ConfigData{
			SelectedAgent: "claude",
			Projects: []ProjectConfig{
				{
					ID:      "proj-1",
					Name:    "My Custom Name",
					WorkDir: existingDir,
					Agent:   "claude",
					DeployApps: []DeployAppConfig{
						{ID: "app-1", Name: "Prod Web", Type: "web"},
					},
				},
			},
			ActiveProjectID: "proj-1",
		},
	}

	added, merged, err := cfg.ImportProjects([]ProjectConfig{
		{Name: "app-existing", WorkDir: existingDir, Agent: "codex"},
		{Name: "", WorkDir: newDir, Agent: "gemini"},
	})
	if err != nil {
		t.Fatalf("ImportProjects failed: %v", err)
	}
	if added != 1 || merged != 1 {
		t.Fatalf("expected added=1 merged=1, got added=%d merged=%d", added, merged)
	}
	if len(cfg.Projects) != 2 {
		t.Fatalf("expected 2 projects, got %d", len(cfg.Projects))
	}

	// 验证已存在项目保留了原 Name 与 DeployApps，仅合并了 Agent
	p0 := cfg.Projects[0]
	if p0.Name != "My Custom Name" || len(p0.DeployApps) != 1 || p0.Agent != "codex" {
		t.Fatalf("existing project should preserve name and deploy apps on merge: %+v", p0)
	}
	// 验证新导入项目自动使用目录名
	p1 := cfg.Projects[1]
	if p1.Name != "app-new" || p1.Agent != "gemini" {
		t.Fatalf("unexpected imported project: %+v", p1)
	}
}

func TestDiscoverCLIProjectsLive(t *testing.T) {
	items := DiscoverCLIProjects(nil)
	t.Logf("Discovered %d valid local CLI projects", len(items))
	for i, it := range items {
		if i < 5 {
			t.Logf("  [%d] name=%s dir=%s sources=%v agent=%s", i, it.Name, it.WorkDir, it.Sources, it.RecommendedAgent)
		}
		if it.WorkDir == "" || it.Name == "" {
			t.Fatalf("invalid discovered project: %+v", it)
		}
	}
}
