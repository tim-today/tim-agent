package session

import (
	"bufio"
	"encoding/json"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// AgentEvent 统一的结构化旁路事件模型（适配 Claude / Codex / Pi / Gemini / Antigravity / 任意 CLI）
type AgentEvent struct {
	ID        string `json:"id"`
	CallID    string `json:"call_id,omitempty"` // 工具调用配对ID
	Kind      string `json:"kind"`              // user, assistant, thinking, tool_call, tool_result, status, approval
	Role      string `json:"role,omitempty"`    // user, assistant, system
	Title     string `json:"title,omitempty"`   // 工具名/状态标题
	Content   string `json:"content,omitempty"` // 文本正文或工具摘要
	Status    string `json:"status,omitempty"`  // running, done, error, waiting_approval, idle
	Source    string `json:"source,omitempty"`  // claude_log, codex_log, pty
	Timestamp int64  `json:"ts"`                // 毫秒时间戳
}

// AgentState 实时任务状态快照（用于顶部/键盘上方轻量状态胶囊与审批浮层）
type AgentState struct {
	Status       string `json:"status"`                  // idle, thinking, tool_running, waiting_approval
	Detail       string `json:"detail,omitempty"`        // 当前正在做的事情摘要
	ApprovalText string `json:"approval_text,omitempty"` // 待审批提示内容
	UpdatedAt    int64  `json:"updated_at"`
}

// SessionObserver 旁路会话感知器：不干扰原生 PTY 交互，同时提供极低流量的结构化状态与对话流
type SessionObserver struct {
	mu           sync.Mutex
	sess         *Session
	agentID      string
	workDir      string
	startedAt    time.Time
	events       []AgentEvent
	maxEvents    int
	state        AgentState
	seqCounter   int64
	activeLog      string
	logOffset      int64
	earliestOffset int64
	hasLogStream   bool // 是否已命中结构化 JSONL 日志（Claude/Codex）

	// 通用 PTY 文本聚合状态（用于 Pi / Gemini / Antigravity / Shell 等无 JSONL 日志的 CLI）
	ptyStreamID      string
	ptyStreamBuf     strings.Builder
	ptyLastOutputAt  time.Time
	ptySilenceTimer  *time.Timer
	pendingUserInput strings.Builder
	seenEventKeys    map[string]bool
}

var (
	ansiOSCRe = regexp.MustCompile(`\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)`)
	ansiDCSRe = regexp.MustCompile(`\x1b[P_X^][^\x07\x1b]*(?:\x07|\x1b\\)`)
	ansiCSIRe = regexp.MustCompile(`\x1b\[[0-9;?<>!=]*[ -/]*[@-~]`)
	ansiEscRe = regexp.MustCompile(`\x1b[@-Z\\-_]`)
	// 清理分帧截断或终端查询残留的无ESC前缀私有序列 (如 [>4;0m, [>7u, [<1u, [<35;39;14M)
	strayCSIRe = regexp.MustCompile(`\[[<>?][0-9;]*[a-zA-Z]`)
	spinnerRe  = regexp.MustCompile(`[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏⣾⣽⣻⢿⡿⣟⣯⣷◐◓◑◒]`)
)

func NewSessionObserver(s *Session) *SessionObserver {
	return &SessionObserver{
		sess:          s,
		agentID:       strings.ToLower(strings.TrimSpace(s.ActiveAgent)),
		workDir:       cleanNormPath(s.WorkDir),
		startedAt:     time.Now().Add(-5 * time.Second),
		maxEvents:     600,
		state:         AgentState{Status: "idle", UpdatedAt: time.Now().UnixMilli()},
		seenEventKeys: make(map[string]bool),
	}
}

func cleanNormPath(p string) string {
	p = strings.TrimSpace(p)
	if p == "" {
		return ""
	}
	c := filepath.Clean(p)
	if r, err := filepath.EvalSymlinks(c); err == nil {
		return r
	}
	return c
}

// Start 启动旁路监听协程（随 Session 生命周期自动退出）
func (o *SessionObserver) Start() {
	go o.watchLoop()
}

// Snapshot 返回最近的结构化事件与当前状态快照（仅几 KB，秒开 Chat 视图）
func (o *SessionObserver) Snapshot(limit int) ([]AgentEvent, AgentState) {
	o.mu.Lock()
	defer o.mu.Unlock()
	if limit <= 0 || limit > len(o.events) {
		limit = len(o.events)
	}
	start := len(o.events) - limit
	out := make([]AgentEvent, limit)
	copy(out, o.events[start:])
	return out, o.state
}

// HasMoreHistory 是否还有更早的历史对话尚未加载
func (o *SessionObserver) HasMoreHistory() bool {
	o.mu.Lock()
	defer o.mu.Unlock()
	return o.hasLogStream && o.earliestOffset > 0
}

// LoadEarlierHistory 从 earliestOffset 往前按需分页加载更早的多轮对话
func (o *SessionObserver) LoadEarlierHistory() ([]AgentEvent, bool) {
	o.mu.Lock()
	activePath := o.activeLog
	agent := o.agentID
	endOff := o.earliestOffset
	o.mu.Unlock()

	if activePath == "" || endOff <= 0 {
		return nil, false
	}

	evs, _, newStart, _ := readJSONLWindow(activePath, agent, endOff, 14, 8*1024*1024)
	o.mu.Lock()
	defer o.mu.Unlock()
	if newStart < o.earliestOffset {
		o.earliestOffset = newStart
	}
	var prepended []AgentEvent
	for _, ev := range evs {
		if ev.ID != "" {
			if o.seenEventKeys[ev.ID] {
				continue
			}
			o.seenEventKeys[ev.ID] = true
		} else {
			ev.ID = o.nextID("ev")
		}
		prepended = append(prepended, ev)
	}
	if len(prepended) > 0 {
		o.events = append(prepended, o.events...)
		if len(o.events) > 1500 {
			o.events = o.events[len(o.events)-1500:]
		}
	}
	return prepended, o.earliestOffset > 0
}

func isStructuredAgent(agentID string) bool {
	return agentID == "claude" || agentID == "codex"
}

// RecordUserInput 记录用户在终端/输入框发送的整行指令（用于通用 CLI 的对话气泡配对）
func (o *SessionObserver) RecordUserInput(raw string) {
	if raw == "" {
		return
	}
	o.mu.Lock()
	defer o.mu.Unlock()

	// 先过滤所有转义序列（鼠标移动 \x1b[<35;39;14M、方向键 \x1b[A、终端查询响应 \x1b[1;2c / \x1b]10;rgb:... 等）
	if raw == "\x03" || raw == "\x1b" {
		o.pendingUserInput.Reset()
		if o.state.Status != "idle" {
			o.setStateLocked(AgentState{
				Status:    "idle",
				UpdatedAt: time.Now().UnixMilli(),
			})
		}
		return
	}

	cleaned := ansiOSCRe.ReplaceAllString(raw, "")
	cleaned = ansiDCSRe.ReplaceAllString(cleaned, "")
	cleaned = ansiCSIRe.ReplaceAllString(cleaned, "")
	cleaned = ansiEscRe.ReplaceAllString(cleaned, "")
	if cleaned == "" {
		return
	}

	for _, r := range cleaned {
		switch r {
		case '\r', '\n':
			line := strings.TrimSpace(o.pendingUserInput.String())
			o.pendingUserInput.Reset()
			if line != "" && !strings.HasPrefix(line, "\x1b") {
				// Claude/Codex 使用原生结构化 JSONL 日志，绝不从 PTY 按键抢先记录半截指令（如 /resu）
				if !o.hasLogStream && !isStructuredAgent(o.agentID) && len(line) > 1 && line != "y" && line != "n" {
					ev := AgentEvent{
						ID:        o.nextID("u"),
						Kind:      "user",
						Role:      "user",
						Content:   line,
						Status:    "done",
						Source:    "pty",
						Timestamp: time.Now().UnixMilli(),
					}
					o.appendAndBroadcastLocked([]AgentEvent{ev}, &AgentState{
						Status:    "thinking",
						Detail:    "Processing request...",
						UpdatedAt: time.Now().UnixMilli(),
					})
					// 新一轮回答重新开启流式气泡 ID
					o.ptyStreamID = ""
					o.ptyStreamBuf.Reset()
				} else if o.state.Status == "waiting_approval" {
					// 用户敲了确认/取消，立即解除审批等待态
					o.setStateLocked(AgentState{
						Status:    "thinking",
						Detail:    "Resuming...",
						UpdatedAt: time.Now().UnixMilli(),
					})
				}
			}
		case 0x7f, '\b': // Backspace
			s := o.pendingUserInput.String()
			if len(s) > 0 {
				_, size := utf8.DecodeLastRuneInString(s)
				o.pendingUserInput.Reset()
				o.pendingUserInput.WriteString(s[:len(s)-size])
			}
		case 0x03, 0x1b: // Ctrl+C / ESC
			o.pendingUserInput.Reset()
			if o.state.Status != "idle" {
				o.setStateLocked(AgentState{
					Status:    "idle",
					UpdatedAt: time.Now().UnixMilli(),
				})
			}
		default:
			if r >= 32 {
				o.pendingUserInput.WriteRune(r)
			}
		}
	}
}

// FeedPTY 接收合帧后的 PTY 增量字节，执行极轻量级状态与审批检测（覆盖 Pi / Gemini / Antigravity 等所有 CLI）
func (o *SessionObserver) FeedPTY(raw []byte) {
	if len(raw) == 0 {
		return
	}
	clean := stripANSIForObserver(string(raw))
	if strings.TrimSpace(clean) == "" {
		return
	}

	o.mu.Lock()
	defer o.mu.Unlock()

	now := time.Now()
	o.ptyLastOutputAt = now

	// 重置 1.8s 静默定时器，输出停止后自动归位为 idle（除非正在等待审批）
	if o.ptySilenceTimer == nil {
		o.ptySilenceTimer = time.AfterFunc(1800*time.Millisecond, func() {
			o.onSilenceTimeout()
		})
	} else {
		o.ptySilenceTimer.Reset(1800 * time.Millisecond)
	}

	lines := splitNonEmptyLines(clean)
	if len(lines) == 0 {
		return
	}

	lastLine := lines[len(lines)-1]
	lowerTail := strings.ToLower(strings.Join(tailSlice(lines, 4), "\n"))

	// 1. 优先检测交互式权限审批提示（覆盖 Claude / Codex / Gemini / Pi / Antigravity）
	if isApprovalPrompt(lowerTail) {
		o.setStateLocked(AgentState{
			Status:       "waiting_approval",
			Detail:       "Waiting for confirmation",
			ApprovalText: truncateText(strings.Join(tailSlice(lines, 3), "\n"), 220),
			UpdatedAt:    now.UnixMilli(),
		})
		return
	}

	// 2. 仅对无结构化日志的流式 CLI（如 Pi/Gemini/Antigravity/Shell）聚合 PTY 输出为气泡；
	//    Claude/Codex TUI 画面包含大量光标定位菜单重绘，绝不写入 Chat 气泡
	if !o.hasLogStream && !isStructuredAgent(o.agentID) {
		// 过滤纯 spinner/UI 框线噪声行
		var meaningful []string
		for _, l := range lines {
			if isNoiseTerminalLine(l) {
				continue
			}
			meaningful = append(meaningful, l)
		}
		if len(meaningful) > 0 {
			joined := strings.Join(meaningful, "\n")
			if o.ptyStreamID == "" {
				o.ptyStreamID = o.nextID("pty")
			}
			if o.ptyStreamBuf.Len() > 0 {
				o.ptyStreamBuf.WriteString("\n")
			}
			// 控制单条气泡最大缓冲 16KB，避免无限膨胀
			if o.ptyStreamBuf.Len() < 16*1024 {
				o.ptyStreamBuf.WriteString(joined)
			}
			ev := AgentEvent{
				ID:        o.ptyStreamID,
				Kind:      "assistant",
				Role:      "assistant",
				Content:   o.ptyStreamBuf.String(),
				Status:    "running",
				Source:    "pty",
				Timestamp: now.UnixMilli(),
			}
			o.upsertAndBroadcastLocked(ev)
		}
	}

	// 3. 实时更新轻量状态胶囊
	if !o.hasLogStream || o.state.Status == "idle" {
		status, detail := detectPTYActivity(lastLine, clean)
		if status != "" {
			o.setStateLocked(AgentState{
				Status:    status,
				Detail:    detail,
				UpdatedAt: now.UnixMilli(),
			})
		}
	}
}

func (o *SessionObserver) onSilenceTimeout() {
	o.mu.Lock()
	defer o.mu.Unlock()
	if time.Since(o.ptyLastOutputAt) < 1500*time.Millisecond {
		return
	}
	if o.state.Status == "waiting_approval" {
		return
	}
	if !o.hasLogStream && o.ptyStreamID != "" && o.ptyStreamBuf.Len() > 0 {
		ev := AgentEvent{
			ID:        o.ptyStreamID,
			Kind:      "assistant",
			Role:      "assistant",
			Content:   o.ptyStreamBuf.String(),
			Status:    "done",
			Source:    "pty",
			Timestamp: time.Now().UnixMilli(),
		}
		o.upsertAndBroadcastLocked(ev)
		o.ptyStreamID = ""
		o.ptyStreamBuf.Reset()
	}
	if o.state.Status != "idle" {
		o.setStateLocked(AgentState{
			Status:    "idle",
			UpdatedAt: time.Now().UnixMilli(),
		})
	}
}

// watchLoop 定时扫描并增量解析 Claude / Codex 等原生 JSONL 会话日志
func (o *SessionObserver) watchLoop() {
	defer func() {
		if r := recover(); r != nil {
		}
	}()

	ticker := time.NewTicker(600 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-o.sess.stopCh:
			o.mu.Lock()
			if o.ptySilenceTimer != nil {
				o.ptySilenceTimer.Stop()
			}
			o.mu.Unlock()
			return
		case <-ticker.C:
			o.pollStructuredLogs()
		}
	}
}

func (o *SessionObserver) pollStructuredLogs() {
	o.mu.Lock()
	agent := o.agentID
	workDir := o.workDir
	activePath := o.activeLog
	offset := o.logOffset
	startedAt := o.startedAt
	o.mu.Unlock()

	if agent != "claude" && agent != "codex" {
		return
	}

	// 1. 优先通过当前 Session 子进程打开的文件句柄精准锁定活跃会话文件（毫秒级感知 /resume 切换）
	candPath := findOpenSessionLogByProcess(o.sess.Pid, agent)
	if candPath == "" {
		candPath = findLatestSessionLog(agent, workDir, startedAt)
	}
	switchedLog := false
	if candPath != "" && candPath != activePath {
		activePath = candPath
		offset = 0
		switchedLog = true
		o.mu.Lock()
		o.activeLog = activePath
		o.logOffset = 0
		o.hasLogStream = true
		o.events = nil
		o.seenEventKeys = make(map[string]bool)
		o.mu.Unlock()
	}

	if activePath == "" {
		return
	}

	f, err := os.Open(activePath)
	if err != nil {
		return
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil || info.Size() <= offset {
		return
	}

	if offset == 0 {
		// 首次打开或切换日志：从末尾按 2MB 步进向上回溯，直到至少凑够 16 条真实对话消息 (约 8 轮问答)
		evs, st, startOff, endOff := readJSONLWindow(activePath, agent, info.Size(), 16, 12*1024*1024)
		o.mu.Lock()
		o.logOffset = endOff
		o.earliestOffset = startOff
		for _, ev := range evs {
			if ev.ID != "" {
				if o.seenEventKeys[ev.ID] {
					continue
				}
				o.seenEventKeys[ev.ID] = true
			} else {
				ev.ID = o.nextID("ev")
			}
			o.events = append(o.events, ev)
		}
		if len(o.events) > o.maxEvents {
			o.events = o.events[len(o.events)-o.maxEvents:]
		}
		if st != nil {
			o.state = *st
		}
		evsCopy := make([]AgentEvent, len(o.events))
		copy(evsCopy, o.events)
		stCopy := o.state
		hasMore := o.earliestOffset > 0
		o.mu.Unlock()
		o.sess.BroadcastJSON(map[string]any{
			"type":     "agent_snapshot",
			"events":   evsCopy,
			"state":    stCopy,
			"has_more": hasMore,
		})
		return
	}

	if err := func() error {
		_, err := f.Seek(offset, io.SeekStart)
		return err
	}(); err != nil {
		return
	}

	scanner := bufio.NewScanner(f)
	scanner.Buffer(make([]byte, 64*1024), 4*1024*1024)

	var newEvents []AgentEvent
	var nextState *AgentState
	bytesRead := int64(0)

	for scanner.Scan() {
		rawLine := scanner.Bytes()
		bytesRead += int64(len(rawLine)) + 1
		lineStr := strings.TrimSpace(string(rawLine))
		if lineStr == "" {
			continue
		}
		var evs []AgentEvent
		var st *AgentState
		if agent == "claude" {
			evs, st = parseClaudeJSONLLine(lineStr)
		} else {
			evs, st = parseCodexJSONLLine(lineStr)
		}
		if len(evs) > 0 {
			newEvents = append(newEvents, evs...)
		}
		if st != nil {
			nextState = st
		}
	}

	if bytesRead > 0 {
		o.mu.Lock()
		o.logOffset = offset + bytesRead
		if switchedLog {
			for _, ev := range newEvents {
				if ev.ID != "" {
					o.seenEventKeys[ev.ID] = true
				} else {
					ev.ID = o.nextID("ev")
				}
				o.events = append(o.events, ev)
			}
			if len(o.events) > o.maxEvents {
				o.events = o.events[len(o.events)-o.maxEvents:]
			}
			if nextState != nil {
				o.state = *nextState
			}
			evsCopy := make([]AgentEvent, len(o.events))
			copy(evsCopy, o.events)
			stCopy := o.state
			hasMore := o.earliestOffset > 0
			o.mu.Unlock()
			o.sess.BroadcastJSON(map[string]any{
				"type":     "agent_snapshot",
				"events":   evsCopy,
				"state":    stCopy,
				"has_more": hasMore,
			})
			return
		}
		if len(newEvents) > 0 || nextState != nil {
			o.appendAndBroadcastLocked(newEvents, nextState)
		}
		o.mu.Unlock()
	}
}

// readJSONLWindow 从 endOffset 往前分块读取 JSONL，直到凑够 targetChatMsgs 条 user/assistant 对话或达到 maxBackBytes
func readJSONLWindow(path, agent string, endOffset int64, targetChatMsgs int, maxBackBytes int64) (events []AgentEvent, lastState *AgentState, startOffset int64, actualEnd int64) {
	f, err := os.Open(path)
	if err != nil {
		return nil, nil, endOffset, endOffset
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil {
		return nil, nil, endOffset, endOffset
	}
	if endOffset <= 0 || endOffset > info.Size() {
		endOffset = info.Size()
	}
	actualEnd = endOffset

	const chunkStep = int64(2 * 1024 * 1024)
	var windowBytes int64
	startOffset = endOffset

	for {
		windowBytes += chunkStep
		if windowBytes > maxBackBytes {
			windowBytes = maxBackBytes
		}
		seekPos := endOffset - windowBytes
		if seekPos < 0 {
			seekPos = 0
		}

		if _, err := f.Seek(seekPos, io.SeekStart); err != nil {
			break
		}

		realStart := seekPos
		if seekPos > 0 {
			// 跳过可能截断的首行，确保从完整 JSON 行开始解析
			r := bufio.NewReader(f)
			firstLine, _ := r.ReadBytes('\n')
			realStart += int64(len(firstLine))
			if _, err := f.Seek(realStart, io.SeekStart); err != nil {
				break
			}
		}

		limitLen := endOffset - realStart
		if limitLen <= 0 {
			startOffset = realStart
			break
		}

		lr := io.LimitReader(f, limitLen)
		scanner := bufio.NewScanner(lr)
		scanner.Buffer(make([]byte, 64*1024), 4*1024*1024)

		var parsed []AgentEvent
		var stLast *AgentState
		chatCount := 0

		for scanner.Scan() {
			lineStr := strings.TrimSpace(scanner.Text())
			if lineStr == "" {
				continue
			}
			var evs []AgentEvent
			var st *AgentState
			if agent == "claude" {
				evs, st = parseClaudeJSONLLine(lineStr)
			} else {
				evs, st = parseCodexJSONLLine(lineStr)
			}
			for _, ev := range evs {
				if ev.Role == "user" || ev.Kind == "assistant" {
					chatCount++
				}
			}
			if len(evs) > 0 {
				parsed = append(parsed, evs...)
			}
			if st != nil {
				stLast = st
			}
		}

		events = parsed
		lastState = stLast
		startOffset = realStart

		if chatCount >= targetChatMsgs || seekPos == 0 || windowBytes >= maxBackBytes {
			break
		}
	}
	return events, lastState, startOffset, actualEnd
}

func (o *SessionObserver) nextID(prefix string) string {
	o.seqCounter++
	return prefix + "_" + time.Now().Format("150405") + "_" + itoa64(o.seqCounter)
}

func itoa64(v int64) string {
	if v == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for v > 0 {
		i--
		buf[i] = byte('0' + v%10)
		v /= 10
	}
	return string(buf[i:])
}

func (o *SessionObserver) setStateLocked(st AgentState) {
	if o.state.Status == st.Status && o.state.Detail == st.Detail && o.state.ApprovalText == st.ApprovalText {
		return
	}
	o.state = st
	o.sess.BroadcastJSON(map[string]any{
		"type":  "agent_state",
		"state": st,
	})
}

func (o *SessionObserver) upsertAndBroadcastLocked(ev AgentEvent) {
	replaced := false
	for i := len(o.events) - 1; i >= 0; i-- {
		if o.events[i].ID == ev.ID {
			o.events[i] = ev
			replaced = true
			break
		}
	}
	if !replaced {
		o.events = append(o.events, ev)
		if len(o.events) > o.maxEvents {
			o.events = o.events[len(o.events)-o.maxEvents:]
		}
	}
	o.sess.BroadcastJSON(map[string]any{
		"type":   "agent_events",
		"events": []AgentEvent{ev},
	})
}

func (o *SessionObserver) appendAndBroadcastLocked(evs []AgentEvent, st *AgentState) {
	var unique []AgentEvent
	for _, ev := range evs {
		if ev.ID != "" {
			if o.seenEventKeys[ev.ID] {
				continue
			}
			o.seenEventKeys[ev.ID] = true
		} else {
			ev.ID = o.nextID("ev")
		}
		o.events = append(o.events, ev)
		unique = append(unique, ev)
	}
	if len(o.events) > o.maxEvents {
		o.events = o.events[len(o.events)-o.maxEvents:]
	}
	if st != nil {
		o.state = *st
	}
	if len(unique) == 0 && st == nil {
		return
	}
	payload := map[string]any{
		"type": "agent_events",
	}
	if len(unique) > 0 {
		payload["events"] = unique
	}
	if st != nil {
		payload["state"] = *st
	}
	o.sess.BroadcastJSON(payload)
}

// findOpenSessionLogByProcess 通过检查当前 Session Shell 的子孙进程打开的文件句柄，精准定位 /resume 选中的 .jsonl 会话文件
func findOpenSessionLogByProcess(rootPid int, agent string) string {
	if rootPid <= 0 || runtime.GOOS == "windows" {
		return ""
	}
	psOut, err := exec.Command("ps", "-eo", "pid=,ppid=").Output()
	if err != nil {
		return ""
	}
	childrenMap := make(map[int][]int)
	for _, line := range strings.Split(string(psOut), "\n") {
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		pid, err1 := strconv.Atoi(fields[0])
		ppid, err2 := strconv.Atoi(fields[1])
		if err1 == nil && err2 == nil {
			childrenMap[ppid] = append(childrenMap[ppid], pid)
		}
	}

	// BFS 收集当前 Shell 下所有子孙进程 PID
	var pidArgs []string
	queue := []int{rootPid}
	visited := map[int]bool{rootPid: true}
	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]
		for _, ch := range childrenMap[curr] {
			if !visited[ch] {
				visited[ch] = true
				pidArgs = append(pidArgs, strconv.Itoa(ch))
				queue = append(queue, ch)
			}
		}
	}
	if len(pidArgs) == 0 {
		return ""
	}

	lsofOut, err := exec.Command("lsof", "-Fn", "-p", strings.Join(pidArgs, ",")).Output()
	if err != nil && len(lsofOut) == 0 {
		return ""
	}

	var bestPath string
	var bestMod time.Time
	for _, line := range strings.Split(string(lsofOut), "\n") {
		if !strings.HasPrefix(line, "n/") || !strings.HasSuffix(line, ".jsonl") {
			continue
		}
		p := strings.TrimPrefix(line, "n")
		if agent == "codex" && !strings.Contains(p, "/.codex/sessions/") {
			continue
		}
		if agent == "claude" && !strings.Contains(p, "/.claude/projects/") {
			continue
		}
		if info, err := os.Stat(p); err == nil && !info.IsDir() {
			if info.ModTime().After(bestMod) {
				bestMod = info.ModTime()
				bestPath = p
			}
		}
	}
	return bestPath
}

// findLatestSessionLog 定位当前项目目录对应的最新 Claude / Codex 会话文件
func findLatestSessionLog(agent, workDir string, minTime time.Time) string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return ""
	}

	var bestPath string
	var bestMod time.Time

	if agent == "claude" {
		base := filepath.Join(home, ".claude", "projects")
		dirs, err := os.ReadDir(base)
		if err != nil {
			return ""
		}
		for _, d := range dirs {
			if !d.IsDir() {
				continue
			}
			subDir := filepath.Join(base, d.Name())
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
				full := filepath.Join(subDir, f.Name())
				if info.ModTime().After(bestMod) && claudeLogMatchesDir(full, workDir) {
					bestMod = info.ModTime()
					bestPath = full
				}
			}
		}
		return bestPath
	}

	if agent == "codex" {
		// 递归扫描 ~/.codex/sessions，支持 /resume 恢复的任意历史日期会话（按实际 ModTime 匹配）
		codexRoot := filepath.Join(home, ".codex", "sessions")
		_ = filepath.WalkDir(codexRoot, func(path string, d os.DirEntry, err error) error {
			if err != nil || d.IsDir() || !strings.HasSuffix(d.Name(), ".jsonl") {
				return nil
			}
			info, err := d.Info()
			if err != nil {
				return nil
			}
			if info.ModTime().After(bestMod) && codexLogMatchesDir(path, workDir) {
				bestMod = info.ModTime()
				bestPath = path
			}
			return nil
		})
	}
	return bestPath
}

func claudeLogMatchesDir(path, workDir string) bool {
	if workDir == "" {
		return true
	}
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	scanner := bufio.NewScanner(f)
	for i := 0; i < 15 && scanner.Scan(); i++ {
		var obj map[string]any
		if json.Unmarshal(scanner.Bytes(), &obj) == nil {
			if cwd, ok := obj["cwd"].(string); ok && cwd != "" {
				return cleanNormPath(cwd) == workDir
			}
		}
	}
	return false
}

func codexLogMatchesDir(path, workDir string) bool {
	if workDir == "" {
		return true
	}
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	scanner := bufio.NewScanner(f)
	for i := 0; i < 5 && scanner.Scan(); i++ {
		var obj struct {
			Type    string `json:"type"`
			Payload struct {
				Cwd string `json:"cwd"`
			} `json:"payload"`
		}
		if json.Unmarshal(scanner.Bytes(), &obj) == nil && obj.Payload.Cwd != "" {
			return cleanNormPath(obj.Payload.Cwd) == workDir
		}
	}
	return false
}

// parseClaudeJSONLLine 解析单行 Claude Code JSONL
func parseClaudeJSONLLine(line string) ([]AgentEvent, *AgentState) {
	var raw struct {
		Type    string `json:"type"`
		UUID    string `json:"uuid"`
		Message struct {
			Role    string `json:"role"`
			Content any    `json:"content"`
		} `json:"message"`
	}
	if err := json.Unmarshal([]byte(line), &raw); err != nil {
		return nil, nil
	}

	now := time.Now().UnixMilli()
	var out []AgentEvent
	var st *AgentState

	switch raw.Type {
	case "user":
		switch c := raw.Message.Content.(type) {
		case string:
			txt := strings.TrimSpace(c)
			if txt != "" && !strings.HasPrefix(txt, "<command-") && !strings.HasPrefix(txt, "<local-command") {
				out = append(out, AgentEvent{
					ID:        raw.UUID,
					Kind:      "user",
					Role:      "user",
					Content:   txt,
					Status:    "done",
					Source:    "claude_log",
					Timestamp: now,
				})
				st = &AgentState{Status: "thinking", Detail: "Thinking...", UpdatedAt: now}
			}
		case []any:
			for idx, item := range c {
				m, ok := item.(map[string]any)
				if !ok {
					continue
				}
				itype, _ := m["type"].(string)
				if itype == "text" {
					if txt, _ := m["text"].(string); strings.TrimSpace(txt) != "" {
						out = append(out, AgentEvent{
							ID:        raw.UUID + "_" + itoa64(int64(idx)),
							Kind:      "user",
							Role:      "user",
							Content:   strings.TrimSpace(txt),
							Status:    "done",
							Source:    "claude_log",
							Timestamp: now,
						})
						st = &AgentState{Status: "thinking", Detail: "Thinking...", UpdatedAt: now}
					}
				} else if itype == "tool_result" {
					toolID, _ := m["tool_use_id"].(string)
					resTxt := formatToolOutputSummary(extractAnyText(m["content"]))
					out = append(out, AgentEvent{
						ID:        "tr_" + toolID,
						CallID:    toolID,
						Kind:      "tool_result",
						Role:      "system",
						Title:     "Output",
						Content:   truncateText(resTxt, 800),
						Status:    "done",
						Source:    "claude_log",
						Timestamp: now,
					})
					st = &AgentState{Status: "thinking", Detail: "Analyzing result...", UpdatedAt: now}
				}
			}
		}

	case "assistant":
		items, ok := raw.Message.Content.([]any)
		if !ok {
			return nil, nil
		}
		for idx, item := range items {
			m, ok := item.(map[string]any)
			if !ok {
				continue
			}
			itype, _ := m["type"].(string)
			switch itype {
			case "thinking":
				st = &AgentState{Status: "thinking", Detail: "Reasoning...", UpdatedAt: now}
			case "text":
				if txt, _ := m["text"].(string); strings.TrimSpace(txt) != "" {
					out = append(out, AgentEvent{
						ID:        raw.UUID + "_" + itoa64(int64(idx)),
						Kind:      "assistant",
						Role:      "assistant",
						Content:   strings.TrimSpace(txt),
						Status:    "done",
						Source:    "claude_log",
						Timestamp: now,
					})
					st = &AgentState{Status: "idle", UpdatedAt: now}
				}
			case "tool_use":
				name, _ := m["name"].(string)
				tid, _ := m["id"].(string)
				inputBytes, _ := json.Marshal(m["input"])
				out = append(out, AgentEvent{
					ID:        "tu_" + tid,
					CallID:    tid,
					Kind:      "tool_call",
					Role:      "assistant",
					Title:     name,
					Content:   truncateText(formatToolInputSummary(string(inputBytes)), 300),
					Status:    "running",
					Source:    "claude_log",
					Timestamp: now,
				})
				st = &AgentState{Status: "tool_running", Detail: "Running: " + name, UpdatedAt: now}
			}
		}
	}

	return out, st
}

// parseCodexJSONLLine 解析单行 Codex CLI JSONL
func parseCodexJSONLLine(line string) ([]AgentEvent, *AgentState) {
	var raw struct {
		Type    string          `json:"type"`
		Payload json.RawMessage `json:"payload"`
	}
	if err := json.Unmarshal([]byte(line), &raw); err != nil {
		return nil, nil
	}

	now := time.Now().UnixMilli()
	var out []AgentEvent
	var st *AgentState

	switch raw.Type {
	case "event_msg":
		var ev struct {
			Type string `json:"type"`
		}
		if json.Unmarshal(raw.Payload, &ev) == nil {
			if ev.Type == "task_started" {
				st = &AgentState{Status: "thinking", Detail: "Task started...", UpdatedAt: now}
			} else if ev.Type == "task_complete" {
				st = &AgentState{Status: "idle", UpdatedAt: now}
			}
		}

	case "response_item":
		var item struct {
			ID        string `json:"id"`
			Type      string `json:"type"`
			Role      string `json:"role"`
			Name      string `json:"name"`
			CallID    string `json:"call_id"`
			Arguments string `json:"arguments"`
			Input     string `json:"input"`
			Output    string `json:"output"`
			Content   []struct {
				Type string `json:"type"`
				Text string `json:"text"`
			} `json:"content"`
		}
		if err := json.Unmarshal(raw.Payload, &item); err != nil {
			return nil, nil
		}

		switch item.Type {
		case "message":
			if item.Role != "user" && item.Role != "assistant" {
				return nil, nil
			}
			var parts []string
			for _, c := range item.Content {
				t := strings.TrimSpace(c.Text)
				if t == "" {
					continue
				}
				// 跳过 Codex 注入的 XML 环境上下文与权限指令块
				if item.Role == "user" && (strings.HasPrefix(t, "<environment_context>") ||
					strings.HasPrefix(t, "<permissions") ||
					strings.HasPrefix(t, "<AGENTS.md") ||
					strings.HasPrefix(t, "# AGENTS.md") ||
					strings.HasPrefix(t, "<INSTRUCTIONS>")) {
					continue
				}
				parts = append(parts, t)
			}
			if len(parts) > 0 {
				kind := item.Role
				status := "done"
				if item.Role == "user" {
					st = &AgentState{Status: "thinking", Detail: "Thinking...", UpdatedAt: now}
				} else {
					st = &AgentState{Status: "idle", UpdatedAt: now}
				}
				out = append(out, AgentEvent{
					ID:        item.ID,
					Kind:      kind,
					Role:      item.Role,
					Content:   strings.Join(parts, "\n\n"),
					Status:    status,
					Source:    "codex_log",
					Timestamp: now,
				})
			}

		case "reasoning":
			st = &AgentState{Status: "thinking", Detail: "Reasoning...", UpdatedAt: now}

		case "function_call", "custom_tool_call":
			arg := item.Arguments
			if arg == "" {
				arg = item.Input
			}
			out = append(out, AgentEvent{
				ID:        "fc_" + item.CallID,
				CallID:    item.CallID,
				Kind:      "tool_call",
				Role:      "assistant",
				Title:     item.Name,
				Content:   truncateText(formatToolInputSummary(arg), 300),
				Status:    "running",
				Source:    "codex_log",
				Timestamp: now,
			})
			st = &AgentState{Status: "tool_running", Detail: "Running: " + item.Name, UpdatedAt: now}

		case "function_call_output", "custom_tool_call_output":
			out = append(out, AgentEvent{
				ID:        "fo_" + item.CallID,
				CallID:    item.CallID,
				Kind:      "tool_result",
				Role:      "system",
				Title:     "Output",
				Content:   truncateText(formatToolOutputSummary(item.Output), 800),
				Status:    "done",
				Source:    "codex_log",
				Timestamp: now,
			})
			st = &AgentState{Status: "thinking", Detail: "Analyzing result...", UpdatedAt: now}
		}
	}

	return out, st
}

// 通用 PTY 辅助解析函数

func stripANSIForObserver(s string) string {
	s = ansiOSCRe.ReplaceAllString(s, "")
	s = ansiDCSRe.ReplaceAllString(s, "")
	s = ansiCSIRe.ReplaceAllString(s, "")
	s = ansiEscRe.ReplaceAllString(s, "")
	s = strayCSIRe.ReplaceAllString(s, "")
	s = strings.ReplaceAll(s, "\r\n", "\n")
	// 仅处理行内 \r 覆写
	lines := strings.Split(s, "\n")
	for i, l := range lines {
		if idx := strings.LastIndex(l, "\r"); idx >= 0 {
			lines[i] = l[idx+1:]
		}
	}
	return strings.Join(lines, "\n")
}

func splitNonEmptyLines(s string) []string {
	var res []string
	for _, l := range strings.Split(s, "\n") {
		t := strings.TrimSpace(l)
		if t != "" {
			res = append(res, t)
		}
	}
	return res
}

func tailSlice(s []string, n int) []string {
	if len(s) <= n {
		return s
	}
	return s[len(s)-n:]
}

func isApprovalPrompt(lowerText string) bool {
	patterns := []string{
		"(y/n)", "[y/n]", "[y/N]", "[Y/n]",
		"do you want to", "would you like to proceed",
		"allow this", "approve this", "confirm execution",
		"press enter to continue", "yes, allow", "allow once",
	}
	for _, p := range patterns {
		if strings.Contains(lowerText, strings.ToLower(p)) {
			return true
		}
	}
	return false
}

func isNoiseTerminalLine(line string) bool {
	trimmed := strings.TrimSpace(line)
	if len(trimmed) == 0 {
		return true
	}
	if spinnerRe.MatchString(trimmed) && len([]rune(trimmed)) < 24 {
		return true
	}
	// 纯框线字符
	onlyBorder := true
	for _, r := range trimmed {
		if !strings.ContainsRune("─│┌┐└┘├┤┬┴┼═║╔╗╚╝━┃┏┓┗┛ ", r) {
			onlyBorder = false
			break
		}
	}
	return onlyBorder
}

func detectPTYActivity(lastLine, fullClean string) (string, string) {
	lower := strings.ToLower(lastLine)
	if spinnerRe.MatchString(fullClean) || strings.Contains(lower, "thinking") || strings.Contains(lower, "reasoning") {
		return "thinking", truncateText(lastLine, 60)
	}
	if strings.Contains(lower, "running") || strings.Contains(lower, "executing") ||
		strings.Contains(lower, "reading") || strings.Contains(lower, "editing") ||
		strings.Contains(lower, "writing") || strings.Contains(lower, "searching") {
		return "tool_running", truncateText(lastLine, 60)
	}
	if strings.HasSuffix(lastLine, ">") || strings.HasSuffix(lastLine, "❯") || strings.HasSuffix(lastLine, "$") {
		return "idle", ""
	}
	return "thinking", truncateText(lastLine, 60)
}

func extractAnyText(v any) string {
	switch val := v.(type) {
	case string:
		return val
	case []any:
		var parts []string
		for _, item := range val {
			if m, ok := item.(map[string]any); ok {
				if txt, ok := m["text"].(string); ok {
					parts = append(parts, txt)
				}
			}
		}
		return strings.Join(parts, "\n")
	}
	return ""
}

func truncateText(s string, maxLen int) string {
	r := []rune(strings.TrimSpace(s))
	if len(r) <= maxLen {
		return string(r)
	}
	return string(r[:maxLen]) + "..."
}

var (
	execCmdRe   = regexp.MustCompile(`cmd:\s*['"\x60]([^'"\x60\n]+)`)
	patchFileRe = regexp.MustCompile(`\*\*\*\s+(?:Update|Add|Delete)\s+File:\s+([^\r\n]+)`)
)

// formatToolInputSummary 从工具参数中提取最关键的命令/文件路径，消除冗余 JSON 与协议代码噪声
func formatToolInputSummary(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	var m map[string]any
	if json.Unmarshal([]byte(trimmed), &m) == nil {
		for _, key := range []string{"cmd", "command", "CommandLine", "file_path", "path", "Path", "TargetFile", "query", "pattern"} {
			if val, ok := m[key].(string); ok && strings.TrimSpace(val) != "" {
				return strings.TrimSpace(val)
			}
		}
	}
	if matches := patchFileRe.FindAllStringSubmatch(trimmed, 3); len(matches) > 0 {
		var files []string
		for _, mm := range matches {
			if len(mm) > 1 {
				files = append(files, strings.TrimSpace(mm[1]))
			}
		}
		if len(files) > 0 {
			return "Patch: " + strings.Join(files, ", ")
		}
	}
	if m2 := execCmdRe.FindStringSubmatch(trimmed); len(m2) > 1 {
		return strings.TrimSpace(m2[1])
	}
	return trimmed
}

// formatToolOutputSummary 提取工具输出正文（兼容 Codex JSON 包装 {"output": "..."}）
func formatToolOutputSummary(raw string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return ""
	}
	if strings.HasPrefix(trimmed, "{") {
		var m map[string]any
		if json.Unmarshal([]byte(trimmed), &m) == nil {
			if out, ok := m["output"].(string); ok && strings.TrimSpace(out) != "" {
				return strings.TrimSpace(out)
			}
		}
	}
	return trimmed
}
