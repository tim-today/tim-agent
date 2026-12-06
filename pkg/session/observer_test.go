package session

import (
	"testing"
)

func TestRingBufferReadSince(t *testing.T) {
	rb := NewRingBuffer(16)
	_, _ = rb.Write([]byte("hello "))
	_, _ = rb.Write([]byte("world"))

	// 首次连接 since=0，返回当前全部 11 字节
	data, seq, truncated := rb.ReadSince(0, 1024)
	if !truncated || seq != 11 || string(data) != "hello world" {
		t.Fatalf("unexpected initial ReadSince: data=%q seq=%d truncated=%v", string(data), seq, truncated)
	}

	// 写入新增量
	_, _ = rb.Write([]byte("!"))
	data, seq2, truncated2 := rb.ReadSince(seq, 1024)
	if truncated2 || seq2 != 12 || string(data) != "!" {
		t.Fatalf("unexpected delta ReadSince: data=%q seq=%d truncated=%v", string(data), seq2, truncated2)
	}

	// 无新数据时返回空
	data, seq3, truncated3 := rb.ReadSince(seq2, 1024)
	if truncated3 || seq3 != 12 || len(data) != 0 {
		t.Fatalf("expected empty delta, got data=%q seq=%d", string(data), seq3)
	}

	// 覆盖超过容量时触发 truncated
	_, _ = rb.Write([]byte("0123456789abcdef0123456789"))
	data, seq4, truncated4 := rb.ReadSince(seq2, 8)
	if !truncated4 || len(data) != 8 || seq4 <= seq2 {
		t.Fatalf("expected truncated tail of len 8, got len=%d truncated=%v", len(data), truncated4)
	}
}

func TestParseCodexAndClaudeJSONL(t *testing.T) {
	codexUser := `{"type":"response_item","payload":{"id":"m1","type":"message","role":"user","content":[{"type":"input_text","text":"<environment_context>skip</environment_context>"},{"type":"input_text","text":"fix bug"}]}}`
	evs, st := parseCodexJSONLLine(codexUser)
	if len(evs) != 1 || evs[0].Role != "user" || evs[0].Content != "fix bug" || st == nil || st.Status != "thinking" {
		t.Fatalf("unexpected codex user parse: evs=%+v st=%+v", evs, st)
	}

	codexTool := `{"type":"response_item","payload":{"type":"function_call","name":"exec_command","call_id":"c1","arguments":"{\"cmd\":\"ls\"}"}}`
	evs, st = parseCodexJSONLLine(codexTool)
	if len(evs) != 1 || evs[0].Kind != "tool_call" || evs[0].Title != "exec_command" || st == nil || st.Status != "tool_running" {
		t.Fatalf("unexpected codex tool parse: evs=%+v st=%+v", evs, st)
	}

	claudeAssist := `{"type":"assistant","uuid":"a1","message":{"role":"assistant","content":[{"type":"tool_use","id":"t1","name":"Bash","input":{"command":"go test"}}]}}`
	evs, st = parseClaudeJSONLLine(claudeAssist)
	if len(evs) != 1 || evs[0].Kind != "tool_call" || evs[0].Title != "Bash" || st == nil || st.Status != "tool_running" {
		t.Fatalf("unexpected claude tool parse: evs=%+v st=%+v", evs, st)
	}
}

func TestStripANSIAndApprovalDetection(t *testing.T) {
	raw := "\x1b[>4;0m\x1b[>7u\x1b[32m⠋ Thinking...\x1b[0m\r\x1b[2K\x1b[<1uAllow Bash execution? (y/n)"
	clean := stripANSIForObserver(raw)
	if clean != "Allow Bash execution? (y/n)" {
		t.Fatalf("unexpected stripped output: %q", clean)
	}
	if !isApprovalPrompt("allow bash execution? (y/n)") {
		t.Fatalf("expected approval prompt to be detected")
	}
}

func TestRecordUserInputIgnoresMouseAndQuerySequences(t *testing.T) {
	s := &Session{ID: "t", WorkDir: t.TempDir(), ActiveAgent: "shell", stopCh: make(chan struct{})}
	obs := NewSessionObserver(s)
	obs.RecordUserInput("\x1b[<35;39;14M")
	obs.RecordUserInput("\x1b[?1;2c\x1b]10;rgb:c9c9/d1d1/d9d9\x1b\\")
	obs.RecordUserInput("\r\n")
	evs, _ := obs.Snapshot(20)
	if len(evs) != 0 {
		t.Fatalf("expected no user events for mouse/query sequences, got %+v", evs)
	}
}
