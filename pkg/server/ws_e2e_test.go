package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/tim-today/tim-agent/pkg/config"
	"github.com/tim-today/tim-agent/pkg/session"
)

func TestWSTerminalIncrementalAndObserver(t *testing.T) {
	cfg := config.DefaultConfig()
	cfg.Password = "TEST1234"
	cfg.AuthToken = "tok-e2e"
	cfg.Shell = "/bin/sh"
	cfg.SelectedAgent = "shell"
	cfg.WorkDir = t.TempDir()
	cfg.Projects = []config.ProjectConfig{
		{
			ID:      "e2e-proj",
			Name:    "E2E Project",
			WorkDir: cfg.WorkDir,
			Agent:   "shell",
		},
	}
	cfg.ActiveProjectID = "e2e-proj"

	srv, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}

	ts := httptest.NewServer(http.HandlerFunc(srv.handleWSTerminal))
	defer ts.Close()
	defer session.GetManager().CloseSession("e2e-proj", cfg.WorkDir)

	wsURL := "ws" + strings.TrimPrefix(ts.URL, "http") + "/ws/terminal?session=e2e-proj&since=0"
	dialer := websocket.Dialer{EnableCompression: true}

	conn1, _, err := dialer.Dial(wsURL, nil)
	if err != nil {
		t.Fatalf("WS connect 1 failed: %v", err)
	}

	var ptySeq uint64
	gotInfo := false
	gotSnapshot := false
	gotEcho := false

	// 发送一条命令让 PTY 输出
	_ = conn1.WriteJSON(map[string]any{"type": "input", "data": "echo TIM_E2E_OK\r"})

	_ = conn1.SetReadDeadline(time.Now().Add(4 * time.Second))
	for !gotInfo || !gotSnapshot || !gotEcho {
		mt, payload, err := conn1.ReadMessage()
		if err != nil {
			t.Fatalf("read msg error (info=%v snap=%v echo=%v): %v", gotInfo, gotSnapshot, gotEcho, err)
		}
		if mt == websocket.TextMessage {
			var m map[string]any
			if json.Unmarshal(payload, &m) == nil {
				switch m["type"] {
				case "session_info":
					gotInfo = true
					if v, ok := m["pty_seq"].(float64); ok {
						ptySeq = uint64(v)
					}
				case "agent_snapshot":
					gotSnapshot = true
				}
			}
		} else if mt == websocket.BinaryMessage {
			ptySeq += uint64(len(payload))
			if strings.Contains(string(payload), "TIM_E2E_OK") {
				gotEcho = true
			}
		}
	}
	_ = conn1.Close()

	if ptySeq == 0 {
		t.Fatalf("expected ptySeq > 0 after output")
	}

	// 带着最新 ptySeq 重连，验证断线无新输出时不再重发历史字节
	wsURL2 := fmt.Sprintf("ws%s/ws/terminal?session=e2e-proj&since=%d", strings.TrimPrefix(ts.URL, "http"), ptySeq)
	conn2, _, err := dialer.Dial(wsURL2, nil)
	if err != nil {
		t.Fatalf("WS reconnect failed: %v", err)
	}
	defer conn2.Close()

	_ = conn2.SetReadDeadline(time.Now().Add(500 * time.Millisecond))
	for {
		mt, payload, err := conn2.ReadMessage()
		if err != nil {
			break // 超时说明没有多余历史二进制重发，符合预期
		}
		if mt == websocket.TextMessage {
			var m map[string]any
			if json.Unmarshal(payload, &m) == nil && m["type"] == "session_info" {
				if truncated, _ := m["truncated"].(bool); truncated {
					t.Fatalf("expected truncated=false when reconnecting with valid ptySeq=%d", ptySeq)
				}
			}
		} else if mt == websocket.BinaryMessage {
			// 允许重连瞬间极少新提示符，但不应重新收到旧的 TIM_E2E_OK 全量历史
			if strings.Contains(string(payload), "TIM_E2E_OK") {
				t.Fatalf("unexpectedly received old history during incremental reconnect: %q", string(payload))
			}
		}
	}
}
