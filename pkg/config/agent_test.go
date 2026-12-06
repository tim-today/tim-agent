package config

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

func TestDefaultAntigravityCommand(t *testing.T) {
	cfg := DefaultConfig()
	if got := cfg.GetAgentCommand("antigravity", false); got != "agy" {
		t.Fatalf("expected 'agy', got %q", got)
	}
	want := "agy --dangerously-skip-permissions"
	if got := cfg.GetAgentCommand("antigravity", true); got != want {
		t.Fatalf("expected %q, got %q", want, got)
	}
}

func TestLoadConfigMigratesAntigravityYesFlag(t *testing.T) {
	tmpHome := t.TempDir()
	t.Setenv("HOME", tmpHome)

	cfgDir := filepath.Join(tmpHome, ".tim-agent")
	if err := os.MkdirAll(cfgDir, 0755); err != nil {
		t.Fatalf("mkdir failed: %v", err)
	}

	legacy := DefaultConfig().ConfigData
	for i := range legacy.Agents {
		if legacy.Agents[i].ID == "antigravity" {
			legacy.Agents[i].AutoApproveFlag = "--yes"
		}
	}
	raw, err := json.Marshal(legacy)
	if err != nil {
		t.Fatalf("marshal failed: %v", err)
	}
	cfgPath := filepath.Join(cfgDir, "config.json")
	if err := os.WriteFile(cfgPath, raw, 0600); err != nil {
		t.Fatalf("write config failed: %v", err)
	}

	loaded, err := LoadConfig()
	if err != nil {
		t.Fatalf("LoadConfig failed: %v", err)
	}

	want := "agy --dangerously-skip-permissions"
	if got := loaded.GetAgentCommand("antigravity", true); got != want {
		t.Fatalf("expected migrated command %q, got %q", want, got)
	}

	// 验证已持久化到磁盘
	savedBytes, err := os.ReadFile(cfgPath)
	if err != nil {
		t.Fatalf("read saved config failed: %v", err)
	}
	var saved ConfigData
	if err := json.Unmarshal(savedBytes, &saved); err != nil {
		t.Fatalf("unmarshal saved config failed: %v", err)
	}
	var found bool
	for _, a := range saved.Agents {
		if a.ID == "antigravity" {
			found = true
			if a.AutoApproveFlag != "--dangerously-skip-permissions" {
				t.Fatalf("expected persisted flag '--dangerously-skip-permissions', got %q", a.AutoApproveFlag)
			}
		}
	}
	if !found {
		t.Fatalf("antigravity agent missing from persisted config")
	}
}
