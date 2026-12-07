package updater

import (
	"archive/tar"
	"archive/zip"
	"bufio"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/tim-today/tim-agent/pkg/config"
)

// RuntimeMode 标识当前服务端的运行形态，用于精准匹配对应的 CLI / GUI 安装包
type RuntimeMode string

const (
	ModeCLI      RuntimeMode = "cli"
	ModeMacApp   RuntimeMode = "mac_app"
	ModeWinGUI   RuntimeMode = "win_gui"
	ModeLinuxGUI RuntimeMode = "linux_gui"
)

// RuntimeInfo 描述当前运行实例的系统、架构、形态与可执行文件路径
type RuntimeInfo struct {
	OS            string      `json:"runtime_os"`
	Arch          string      `json:"runtime_arch"`
	Mode          RuntimeMode `json:"runtime_mode"`
	ModeLabel     string      `json:"runtime_mode_label"`
	Executable    string      `json:"-"`
	AppBundlePath string      `json:"-"` // macOS .app 目录路径（仅 ModeMacApp 非空）
	LinuxAppDir   string      `json:"-"` // Linux GUI 目录路径（仅 ModeLinuxGUI 非空）
}

// ReleaseAsset 对应 GitHub Release 中的单个可下载资产
type ReleaseAsset struct {
	Name               string `json:"name"`
	Size               int64  `json:"size"`
	BrowserDownloadURL string `json:"browser_download_url"`
}

// ReleaseInfo 描述检测到的最新版本信息及匹配到的安装包
type ReleaseInfo struct {
	OK                   bool        `json:"ok"`
	CurrentVersion       string      `json:"current_version"`
	LatestVersion        string      `json:"latest_version"`
	HasUpdate            bool        `json:"has_update"`
	HTMLURL              string      `json:"html_url"`
	ReleaseNotes         string      `json:"release_notes"`
	RuntimeOS            string      `json:"runtime_os"`
	RuntimeArch          string      `json:"runtime_arch"`
	RuntimeMode          RuntimeMode `json:"runtime_mode"`
	RuntimeModeLabel     string      `json:"runtime_mode_label"`
	CanSelfUpdate        bool        `json:"can_self_update"`
	AssetName            string      `json:"asset_name"`
	AssetSize            int64       `json:"asset_size"`
	HasChecksum          bool        `json:"has_checksum"`
	UpdateDisabledReason string      `json:"update_disabled_reason,omitempty"`
	Error                string      `json:"error,omitempty"`

	assetURL    string
	checksumURL string
}

// UpdatePhase 表示热更新异步状态机的当前阶段
type UpdatePhase string

const (
	PhaseIdle        UpdatePhase = "idle"
	PhaseChecking    UpdatePhase = "checking"
	PhaseDownloading UpdatePhase = "downloading"
	PhaseVerifying   UpdatePhase = "verifying"
	PhaseInstalling  UpdatePhase = "installing"
	PhaseRestarting  UpdatePhase = "restarting"
	PhaseFailed      UpdatePhase = "failed"
)

// UpdateStatus 为前端轮询展示的实时升级进度快照
type UpdateStatus struct {
	State           UpdatePhase `json:"state"`
	CurrentVersion  string      `json:"current_version"`
	TargetVersion   string      `json:"target_version,omitempty"`
	AssetName       string      `json:"asset_name,omitempty"`
	Progress        int         `json:"progress"` // 0 - 100
	DownloadedBytes int64       `json:"downloaded_bytes"`
	TotalBytes      int64       `json:"total_bytes"`
	Message         string      `json:"message,omitempty"`
	Error           string      `json:"error,omitempty"`
	UpdatedAt       string      `json:"updated_at,omitempty"`
}

// Manager 负责版本检测、安全下载、完整性/可启动性多级校验、原子替换与重启触发
type Manager struct {
	mu             sync.RWMutex
	status         UpdateStatus
	running        bool
	apiURL         string
	currentVersion string
	runtimeInfo    *RuntimeInfo // 可选覆盖（用于测试）
	httpClient     *http.Client
	downloadClient *http.Client
	onRestart      func(targetExe string)

	cacheMu       sync.RWMutex
	cachedRelease *ReleaseInfo
	cachedAt      time.Time
}

func NewManager(onRestart func(targetExe string)) *Manager {
	return &Manager{
		apiURL:         config.GitHubAPIURL,
		currentVersion: config.AppVersion,
		status: UpdateStatus{
			State:          PhaseIdle,
			CurrentVersion: config.AppVersion,
		},
		httpClient: &http.Client{
			Timeout: 10 * time.Second,
		},
		downloadClient: &http.Client{
			Timeout: 8 * time.Minute,
		},
		onRestart: onRestart,
	}
}

func (m *Manager) SetRestartHandler(fn func(targetExe string)) {
	m.mu.Lock()
	m.onRestart = fn
	m.mu.Unlock()
}

func (m *Manager) GetStatus() UpdateStatus {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return m.status
}

func (m *Manager) setStatus(fn func(*UpdateStatus)) {
	m.mu.Lock()
	fn(&m.status)
	m.status.CurrentVersion = m.currentVersion
	m.status.UpdatedAt = time.Now().Format(time.RFC3339)
	m.mu.Unlock()
}

// DetectRuntime 自动探测当前进程的操作系统、CPU 架构与运行形态（macOS .app / Windows GUI / Linux GUI / CLI）
func DetectRuntime() RuntimeInfo {
	exePath, _ := os.Executable()
	if resolved, err := filepath.EvalSymlinks(exePath); err == nil && resolved != "" {
		exePath = resolved
	}
	return detectRuntimeFromPath(runtime.GOOS, runtime.GOARCH, exePath)
}

func detectRuntimeFromPath(goos, goarch, exePath string) RuntimeInfo {
	info := RuntimeInfo{
		OS:         goos,
		Arch:       goarch,
		Mode:       ModeCLI,
		Executable: exePath,
	}

	switch goos {
	case "darwin":
		if appDir := findMacAppBundleDir(exePath); appDir != "" {
			info.Mode = ModeMacApp
			info.AppBundlePath = appDir
			info.ModeLabel = fmt.Sprintf("macOS GUI App (%s)", goarch)
		} else {
			info.Mode = ModeCLI
			info.ModeLabel = fmt.Sprintf("macOS CLI (%s)", goarch)
		}
	case "windows":
		if isWindowsGUIBinary(exePath) {
			info.Mode = ModeWinGUI
			info.ModeLabel = fmt.Sprintf("Windows GUI (%s)", goarch)
		} else {
			info.Mode = ModeCLI
			info.ModeLabel = fmt.Sprintf("Windows CLI (%s)", goarch)
		}
	default: // linux and other unix
		if dir := detectLinuxGUIDir(exePath); dir != "" {
			info.Mode = ModeLinuxGUI
			info.LinuxAppDir = dir
			info.ModeLabel = fmt.Sprintf("Linux GUI (%s)", goarch)
		} else {
			info.Mode = ModeCLI
			info.ModeLabel = fmt.Sprintf("%s CLI (%s)", strings.ToUpper(goos[:1])+goos[1:], goarch)
		}
	}
	return info
}

func (m *Manager) getRuntimeInfo() RuntimeInfo {
	if m.runtimeInfo != nil {
		return *m.runtimeInfo
	}
	return DetectRuntime()
}

// findMacAppBundleDir 检测路径是否位于 *.app/Contents/MacOS/<bin> 结构中
func findMacAppBundleDir(exePath string) string {
	clean := filepath.Clean(exePath)
	macOSDir := filepath.Dir(clean)
	if !strings.EqualFold(filepath.Base(macOSDir), "MacOS") {
		return ""
	}
	contentsDir := filepath.Dir(macOSDir)
	if !strings.EqualFold(filepath.Base(contentsDir), "Contents") {
		return ""
	}
	appDir := filepath.Dir(contentsDir)
	if strings.HasSuffix(strings.ToLower(appDir), ".app") {
		return appDir
	}
	return ""
}

// detectLinuxGUIDir 判断当前二进制是否位于 Linux GUI 打包目录内
func detectLinuxGUIDir(exePath string) string {
	if exePath == "" {
		return ""
	}
	dir := filepath.Dir(exePath)
	if _, err := os.Stat(filepath.Join(dir, "Start-TimAgent-GUI.sh")); err == nil {
		return dir
	}
	if _, err := os.Stat(filepath.Join(dir, "TimAgent.desktop")); err == nil {
		return dir
	}
	return ""
}

// isWindowsGUIBinary 通过读取 PE 头 Subsystem 字段精准判断 Windows 可执行文件是 GUI(2) 还是 CLI(3)
func isWindowsGUIBinary(exePath string) bool {
	if exePath != "" {
		if sub, ok := readPESubsystem(exePath); ok {
			return sub == 2 // IMAGE_SUBSYSTEM_WINDOWS_GUI
		}
		base := strings.ToLower(filepath.Base(exePath))
		if strings.Contains(base, "-gui") || base == "timagent.exe" {
			return true
		}
	}
	return false
}

func readPESubsystem(path string) (uint16, bool) {
	f, err := os.Open(path)
	if err != nil {
		return 0, false
	}
	defer f.Close()

	var dosHdr [64]byte
	if _, err := io.ReadFull(f, dosHdr[:]); err != nil {
		return 0, false
	}
	if dosHdr[0] != 'M' || dosHdr[1] != 'Z' {
		return 0, false
	}
	peOffset := int64(binary.LittleEndian.Uint32(dosHdr[60:64]))
	if peOffset <= 0 || peOffset > 1<<20 {
		return 0, false
	}

	var peSig [4]byte
	if _, err := f.ReadAt(peSig[:], peOffset); err != nil {
		return 0, false
	}
	if string(peSig[:]) != "PE\x00\x00" {
		return 0, false
	}

	// Optional header starts at peOffset + 4 (sig) + 20 (COFF header) = peOffset + 24
	optOffset := peOffset + 24
	var magicBytes [2]byte
	if _, err := f.ReadAt(magicBytes[:], optOffset); err != nil {
		return 0, false
	}
	magic := binary.LittleEndian.Uint16(magicBytes[:])
	if magic != 0x10b && magic != 0x20b { // PE32 or PE32+
		return 0, false
	}
	// Subsystem is at offset 68 in both PE32 and PE32+ optional headers
	var subBytes [2]byte
	if _, err := f.ReadAt(subBytes[:], optOffset+68); err != nil {
		return 0, false
	}
	return binary.LittleEndian.Uint16(subBytes[:]), true
}

// IsNewerVersion 按语义化版本号比较 latest 是否严格大于 current（如 v2.2.5 > v2.2.4）
func IsNewerVersion(latest, current string) bool {
	lParts, lOK := parseSemver(latest)
	cParts, cOK := parseSemver(current)
	if !lOK || !cOK {
		lt := strings.TrimSpace(latest)
		ct := strings.TrimSpace(current)
		return lt != "" && lt != ct
	}
	for i := 0; i < 3; i++ {
		if lParts[i] != cParts[i] {
			return lParts[i] > cParts[i]
		}
	}
	return false
}

func parseSemver(v string) ([3]int, bool) {
	var out [3]int
	s := strings.TrimSpace(v)
	s = strings.TrimPrefix(s, "v")
	s = strings.TrimPrefix(s, "V")
	if idx := strings.IndexAny(s, "-+"); idx >= 0 {
		s = s[:idx]
	}
	parts := strings.Split(s, ".")
	if len(parts) < 2 {
		return out, false
	}
	for i := 0; i < 3 && i < len(parts); i++ {
		n, err := strconv.Atoi(parts[i])
		if err != nil || n < 0 {
			return out, false
		}
		out[i] = n
	}
	return out, true
}

// MatchAssetForRuntime 根据当前系统、架构与运行形态，从 GitHub Release 资产列表中选出最匹配的安装包与校验文件
func MatchAssetForRuntime(rt RuntimeInfo, assets []ReleaseAsset) (matched *ReleaseAsset, checksum *ReleaseAsset) {
	byName := make(map[string]ReleaseAsset, len(assets))
	for _, a := range assets {
		byName[a.Name] = a
		lower := strings.ToLower(a.Name)
		if lower == "checksums.txt" || lower == "sha256sums.txt" || lower == "sha256sums" {
			cp := a
			checksum = &cp
		}
	}

	var candidates []string
	switch rt.OS {
	case "darwin":
		if rt.Mode == ModeMacApp {
			candidates = []string{
				"TimAgent-macos-universal.app.zip",
				fmt.Sprintf("TimAgent-macos-%s.app.zip", rt.Arch),
				fmt.Sprintf("tim-agent-darwin-%s", rt.Arch),
			}
		} else {
			candidates = []string{
				fmt.Sprintf("tim-agent-darwin-%s", rt.Arch),
				"tim-agent-darwin-universal",
			}
		}
	case "windows":
		if rt.Mode == ModeWinGUI {
			candidates = []string{
				fmt.Sprintf("TimAgent-windows-%s-gui.exe", rt.Arch),
				"TimAgent-windows-amd64-gui.exe",
			}
		} else {
			candidates = []string{
				fmt.Sprintf("tim-agent-windows-%s.exe", rt.Arch),
				"tim-agent-windows-amd64.exe",
			}
		}
	default: // linux
		if rt.Mode == ModeLinuxGUI {
			candidates = []string{
				fmt.Sprintf("TimAgent-linux-%s-gui.tar.gz", rt.Arch),
				fmt.Sprintf("tim-agent-linux-%s", rt.Arch),
			}
		} else {
			candidates = []string{
				fmt.Sprintf("tim-agent-linux-%s", rt.Arch),
			}
		}
	}

	for _, name := range candidates {
		if a, ok := byName[name]; ok {
			cp := a
			return &cp, checksum
		}
	}
	return nil, checksum
}

// CheckUpdate 检查 GitHub 最新 Release 并匹配当前运行环境的升级包（带 30 秒缓存防止触发限流）
func (m *Manager) CheckUpdate(force bool) ReleaseInfo {
	rt := m.getRuntimeInfo()

	if !force {
		m.cacheMu.RLock()
		if m.cachedRelease != nil && time.Since(m.cachedAt) < 30*time.Second {
			cp := *m.cachedRelease
			m.cacheMu.RUnlock()
			return cp
		}
		m.cacheMu.RUnlock()
	}

	res := ReleaseInfo{
		CurrentVersion:   m.currentVersion,
		RuntimeOS:        rt.OS,
		RuntimeArch:      rt.Arch,
		RuntimeMode:      rt.Mode,
		RuntimeModeLabel: rt.ModeLabel,
	}

	req, err := http.NewRequest("GET", m.apiURL, nil)
	if err != nil {
		res.Error = "构造更新检测请求失败: " + err.Error()
		return res
	}
	req.Header.Set("User-Agent", "Tim-Agent-App/"+m.currentVersion)
	req.Header.Set("Accept", "application/vnd.github.v3+json")

	resp, err := m.httpClient.Do(req)
	if err != nil {
		res.Error = "无法连接至 GitHub 检测版本: " + err.Error()
		return res
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		res.Error = fmt.Sprintf("GitHub 返回状态码: %d", resp.StatusCode)
		return res
	}

	var ghRelease struct {
		TagName string         `json:"tag_name"`
		Name    string         `json:"name"`
		HTMLURL string         `json:"html_url"`
		Body    string         `json:"body"`
		Assets  []ReleaseAsset `json:"assets"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&ghRelease); err != nil {
		res.Error = "解析 GitHub Release 响应失败: " + err.Error()
		return res
	}

	res.OK = true
	res.LatestVersion = ghRelease.TagName
	res.HTMLURL = ghRelease.HTMLURL
	res.ReleaseNotes = ghRelease.Body
	res.HasUpdate = IsNewerVersion(ghRelease.TagName, m.currentVersion)

	asset, checksumAsset := MatchAssetForRuntime(rt, ghRelease.Assets)
	if asset != nil {
		res.AssetName = asset.Name
		res.AssetSize = asset.Size
		res.assetURL = asset.BrowserDownloadURL
		if checksumAsset != nil {
			res.HasChecksum = true
			res.checksumURL = checksumAsset.BrowserDownloadURL
		}
		if reason := checkTargetWritable(rt); reason != "" {
			res.CanSelfUpdate = false
			res.UpdateDisabledReason = reason
		} else {
			res.CanSelfUpdate = true
		}
	} else {
		res.CanSelfUpdate = false
		res.UpdateDisabledReason = fmt.Sprintf("未在 Release 中找到适配当前环境 (%s) 的安装包", rt.ModeLabel)
	}

	m.cacheMu.Lock()
	cp := res
	m.cachedRelease = &cp
	m.cachedAt = time.Now()
	m.cacheMu.Unlock()

	return res
}

func checkTargetWritable(rt RuntimeInfo) string {
	targetDir := ""
	if rt.Mode == ModeMacApp && rt.AppBundlePath != "" {
		targetDir = filepath.Dir(rt.AppBundlePath)
	} else if rt.Executable != "" {
		targetDir = filepath.Dir(rt.Executable)
	}
	if targetDir == "" {
		return "无法定位当前程序所在目录"
	}
	// 检查目录写权限：创建并立即删除探针文件
	probe, err := os.CreateTemp(targetDir, ".tim-agent-write-probe-*")
	if err != nil {
		return fmt.Sprintf("当前程序目录 (%s) 无写入权限，无法自动替换: %v", targetDir, err)
	}
	probeName := probe.Name()
	_ = probe.Close()
	_ = os.Remove(probeName)
	return ""
}

// StartAsyncUpdate 异步启动热更新任务（幂等：若已在升级中则直接返回当前状态）
func (m *Manager) StartAsyncUpdate() (UpdateStatus, error) {
	m.mu.Lock()
	if m.running {
		st := m.status
		m.mu.Unlock()
		return st, nil
	}
	m.running = true
	m.status = UpdateStatus{
		State:          PhaseChecking,
		CurrentVersion: m.currentVersion,
		Progress:       0,
		Message:        "Checking latest release...",
		UpdatedAt:      time.Now().Format(time.RFC3339),
	}
	st := m.status
	m.mu.Unlock()

	go m.runUpdatePipeline()
	return st, nil
}

func (m *Manager) failUpdate(msg string) {
	log.Printf("[TimAgent 热更新] 升级中止: %s", msg)
	m.mu.Lock()
	m.running = false
	m.status.State = PhaseFailed
	m.status.Error = msg
	m.status.Message = msg
	m.status.UpdatedAt = time.Now().Format(time.RFC3339)
	m.mu.Unlock()
}

func (m *Manager) runUpdatePipeline() {
	defer func() {
		if r := recover(); r != nil {
			m.failUpdate(fmt.Sprintf("升级过程发生异常: %v", r))
		}
	}()

	rt := m.getRuntimeInfo()
	info := m.CheckUpdate(true)
	if !info.OK {
		m.failUpdate(info.Error)
		return
	}
	if !info.HasUpdate {
		m.mu.Lock()
		m.running = false
		m.status.State = PhaseIdle
		m.status.TargetVersion = info.LatestVersion
		m.status.Message = "Already up to date (" + m.currentVersion + ")"
		m.status.UpdatedAt = time.Now().Format(time.RFC3339)
		m.mu.Unlock()
		return
	}
	if !info.CanSelfUpdate || info.assetURL == "" {
		reason := info.UpdateDisabledReason
		if reason == "" {
			reason = "当前环境不支持自动热更新"
		}
		m.failUpdate(reason)
		return
	}

	m.setStatus(func(s *UpdateStatus) {
		s.State = PhaseDownloading
		s.TargetVersion = info.LatestVersion
		s.AssetName = info.AssetName
		s.TotalBytes = info.AssetSize
		s.DownloadedBytes = 0
		s.Progress = 0
		s.Error = ""
		s.Message = fmt.Sprintf("Downloading %s (%s)...", info.AssetName, info.LatestVersion)
	})

	stagingRoot, err := os.MkdirTemp("", "tim-agent-update-*")
	if err != nil {
		m.failUpdate("创建升级临时目录失败: " + err.Error())
		return
	}
	defer os.RemoveAll(stagingRoot)

	// 1. 下载安装包并实时上报进度，严格校验下载字节数与 Content-Length / Release Asset Size
	downloadPath := filepath.Join(stagingRoot, info.AssetName)
	actualSHA, err := m.downloadWithIntegrity(info.assetURL, downloadPath, info.AssetSize)
	if err != nil {
		m.failUpdate("下载安装包失败: " + err.Error())
		return
	}

	// 2. 多级完整性与可运行性校验
	m.setStatus(func(s *UpdateStatus) {
		s.State = PhaseVerifying
		s.Progress = 100
		s.Message = "Verifying package integrity & compatibility..."
	})

	// 2.1 若 Release 提供了 checksums.txt，强制校验 SHA256
	if info.checksumURL != "" {
		expectedSHA, err := m.fetchExpectedSHA256(info.checksumURL, info.AssetName)
		if err != nil {
			m.failUpdate("校验 SHA256 清单失败: " + err.Error())
			return
		}
		if expectedSHA != "" && !strings.EqualFold(actualSHA, expectedSHA) {
			m.failUpdate(fmt.Sprintf("SHA256 校验失败，文件可能下载不完整 (期望 %s, 实际 %s)", expectedSHA, actualSHA))
			return
		}
		log.Printf("[TimAgent 热更新] SHA256 校验通过: %s", actualSHA)
	}

	// 2.2 提取待安装目标（.app bundle 或 单二进制或 Linux GUI 目录），校验魔数、解除 macOS Gatekeeper 限制、启动自检
	prepared, err := m.prepareAndVerifyStagedArtifact(rt, downloadPath, info.AssetName, info.LatestVersion, stagingRoot)
	if err != nil {
		m.failUpdate("新版本完整性或启动自检失败（已安全取消，当前服务未受影响）: " + err.Error())
		return
	}

	// 3. 原子替换（失败自动回滚）
	m.setStatus(func(s *UpdateStatus) {
		s.State = PhaseInstalling
		s.Message = fmt.Sprintf("Installing %s...", info.LatestVersion)
	})

	targetExe, err := m.installPreparedArtifact(rt, prepared)
	if err != nil {
		m.failUpdate("替换安装新版本失败（已保留原版本）: " + err.Error())
		return
	}

	// 4. 通知前端正在重启，并延迟一小段时间让轮询响应送达后再重启
	m.setStatus(func(s *UpdateStatus) {
		s.State = PhaseRestarting
		s.Progress = 100
		s.Message = fmt.Sprintf("Installed %s, restarting server...", info.LatestVersion)
	})
	log.Printf("[TimAgent 热更新] 新版本 %s 已安装至 %s，准备平滑重启...", info.LatestVersion, targetExe)

	m.mu.RLock()
	restartFn := m.onRestart
	m.mu.RUnlock()

	if restartFn != nil {
		go func() {
			time.Sleep(800 * time.Millisecond)
			restartFn(targetExe)
		}()
	} else {
		m.mu.Lock()
		m.running = false
		m.mu.Unlock()
	}
}

// downloadWithIntegrity 流式下载文件并计算 SHA256，同时核对 Content-Length 与 Release Asset Size
func (m *Manager) downloadWithIntegrity(url, dstPath string, expectedSize int64) (string, error) {
	req, err := http.NewRequest("GET", url, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "Tim-Agent-App/"+m.currentVersion)

	resp, err := m.downloadClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("HTTP %d", resp.StatusCode)
	}

	total := expectedSize
	if resp.ContentLength > 0 {
		if expectedSize > 0 && resp.ContentLength != expectedSize {
			return "", fmt.Errorf("响应大小与发布清单不一致 (Content-Length=%d, 预期=%d)", resp.ContentLength, expectedSize)
		}
		total = resp.ContentLength
	}

	out, err := os.OpenFile(dstPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0600)
	if err != nil {
		return "", err
	}
	defer out.Close()

	hasher := sha256.New()
	buf := make([]byte, 64*1024)
	var downloaded int64
	lastReport := time.Time{}

	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, err := out.Write(buf[:n]); err != nil {
				return "", err
			}
			_, _ = hasher.Write(buf[:n])
			downloaded += int64(n)

			if time.Since(lastReport) >= 150*time.Millisecond || readErr == io.EOF {
				lastReport = time.Now()
				pct := 0
				if total > 0 {
					pct = int(downloaded * 100 / total)
					if pct > 100 {
						pct = 100
					}
				}
				m.setStatus(func(s *UpdateStatus) {
					s.DownloadedBytes = downloaded
					if total > 0 {
						s.TotalBytes = total
					}
					s.Progress = pct
				})
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return "", readErr
		}
	}

	if err := out.Sync(); err != nil {
		return "", err
	}

	if downloaded < 512*1024 {
		// 正常 Go 二进制 / 压缩包至少数 MB，防止下载到错误页面或空响应
		if expectedSize == 0 || downloaded != expectedSize {
			return "", fmt.Errorf("下载文件体积过小 (%d bytes)，可能下载不完整", downloaded)
		}
	}
	if resp.ContentLength > 0 && downloaded != resp.ContentLength {
		return "", fmt.Errorf("下载字节数不完整 (已下载 %d / 预期 %d)", downloaded, resp.ContentLength)
	}
	if expectedSize > 0 && downloaded != expectedSize {
		return "", fmt.Errorf("下载字节数与 Release 清单不符 (已下载 %d / 预期 %d)", downloaded, expectedSize)
	}

	return hex.EncodeToString(hasher.Sum(nil)), nil
}

// fetchExpectedSHA256 下载并解析 checksums.txt 中对应文件的 SHA256 值
func (m *Manager) fetchExpectedSHA256(checksumURL, assetName string) (string, error) {
	req, err := http.NewRequest("GET", checksumURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("User-Agent", "Tim-Agent-App/"+m.currentVersion)

	resp, err := m.httpClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("下载 checksums.txt 返回 HTTP %d", resp.StatusCode)
	}
	return ParseChecksumForAsset(resp.Body, assetName), nil
}

// ParseChecksumForAsset 解析 sha256sum 输出格式: "<hex>  <filename>" 或 "<hex> *<filename>"
func ParseChecksumForAsset(r io.Reader, assetName string) string {
	scanner := bufio.NewScanner(r)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) < 2 {
			continue
		}
		hash := strings.TrimSpace(fields[0])
		name := strings.TrimPrefix(strings.TrimSpace(fields[1]), "*")
		name = filepath.Base(name)
		if name == assetName && len(hash) == 64 {
			return strings.ToLower(hash)
		}
	}
	return ""
}

type stagedArtifact struct {
	macAppDir    string // 解压后的 .app 目录
	linuxGUIDir  string // 解压后的 Linux GUI 目录
	binaryPath   string // 解压后或直接下载的可执行二进制路径
}

func (m *Manager) prepareAndVerifyStagedArtifact(rt RuntimeInfo, downloadPath, assetName, targetVersion, stagingRoot string) (*stagedArtifact, error) {
	art := &stagedArtifact{}
	lowerName := strings.ToLower(assetName)

	switch {
	case strings.HasSuffix(lowerName, ".zip"):
		extractDir := filepath.Join(stagingRoot, "unzipped")
		if err := extractZipSafe(downloadPath, extractDir); err != nil {
			return nil, fmt.Errorf("解压 zip 安装包失败: %w", err)
		}
		appDir, binPath, err := findExtractedMacApp(extractDir)
		if err != nil {
			return nil, err
		}
		art.macAppDir = appDir
		art.binaryPath = binPath

	case strings.HasSuffix(lowerName, ".tar.gz") || strings.HasSuffix(lowerName, ".tgz"):
		extractDir := filepath.Join(stagingRoot, "untarred")
		if err := extractTarGzSafe(downloadPath, extractDir); err != nil {
			return nil, fmt.Errorf("解压 tar.gz 安装包失败: %w", err)
		}
		guiDir, binPath, err := findExtractedLinuxApp(extractDir)
		if err != nil {
			return nil, err
		}
		art.linuxGUIDir = guiDir
		art.binaryPath = binPath

	default:
		art.binaryPath = downloadPath
	}

	// 1. 可执行文件格式魔数校验（Mach-O / ELF / PE）
	if err := VerifyExecutableMagic(art.binaryPath, rt.OS); err != nil {
		return nil, err
	}

	// 2. 赋予可执行权限
	if rt.OS != "windows" {
		if err := os.Chmod(art.binaryPath, 0755); err != nil {
			return nil, fmt.Errorf("设置可执行权限失败: %w", err)
		}
	}

	// 3. macOS 专属安全处理：先执行 xattr -cr 清除隔离标记 + ad-hoc 签名，避免 Gatekeeper 拦截或 SIGKILL
	if rt.OS == "darwin" {
		if art.macAppDir != "" {
			if err := PrepareMacSecurity(art.macAppDir, true); err != nil {
				return nil, err
			}
		} else {
			if err := PrepareMacSecurity(art.binaryPath, false); err != nil {
				return nil, err
			}
		}
	}

	// 4. 真实启动自检（Smoke Test）：运行 `<newBin> -version` 确认可正常启动且版本号匹配
	if err := VerifyBinaryExecutable(art.binaryPath, targetVersion); err != nil {
		return nil, err
	}

	return art, nil
}

// VerifyExecutableMagic 根据目标操作系统校验二进制文件头魔数，防止损坏/截断或非可执行文件
func VerifyExecutableMagic(binPath, goos string) error {
	f, err := os.Open(binPath)
	if err != nil {
		return fmt.Errorf("读取新版本二进制失败: %w", err)
	}
	defer f.Close()

	var hdr [4]byte
	if _, err := io.ReadFull(f, hdr[:]); err != nil {
		return fmt.Errorf("新版本文件头不完整: %w", err)
	}

	switch goos {
	case "darwin":
		magic := binary.BigEndian.Uint32(hdr[:])
		switch magic {
		case 0xfeedface, 0xcefaedfe, 0xfeedfacf, 0xcffaedfe, 0xcafebabe, 0xbebafeca, 0xcafebabf, 0xbfbafeca:
			return nil
		default:
			return fmt.Errorf("非有效 macOS Mach-O 可执行文件 (header=%x)", hdr)
		}
	case "linux":
		if hdr[0] == 0x7f && hdr[1] == 'E' && hdr[2] == 'L' && hdr[3] == 'F' {
			return nil
		}
		return fmt.Errorf("非有效 Linux ELF 可执行文件 (header=%x)", hdr)
	case "windows":
		if hdr[0] == 'M' && hdr[1] == 'Z' {
			return nil
		}
		return fmt.Errorf("非有效 Windows PE 可执行文件 (header=%x)", hdr)
	}
	return nil
}

// PrepareMacSecurity 在 macOS 上递归清除 Quarantine 扩展属性 (xattr -cr) 并进行 ad-hoc 签名，
// 彻底避免下载升级后触发 macOS 安全拦截提示或无法启动的问题
func PrepareMacSecurity(targetPath string, isAppBundle bool) error {
	if runtime.GOOS != "darwin" {
		return nil
	}
	if _, err := exec.LookPath("xattr"); err == nil {
		if out, err := exec.Command("xattr", "-cr", targetPath).CombinedOutput(); err != nil {
			// xattr 在某些只读或无属性场景下可能返回非零，再精准尝试删除 com.apple.quarantine
			_ = exec.Command("xattr", "-dr", "com.apple.quarantine", targetPath).Run()
			log.Printf("[TimAgent 热更新] xattr -cr 提示: %v (%s)", err, strings.TrimSpace(string(out)))
		}
	}
	if _, err := exec.LookPath("codesign"); err == nil {
		args := []string{"--force", "--sign", "-"}
		if isAppBundle {
			args = []string{"--force", "--deep", "--sign", "-"}
		}
		args = append(args, targetPath)
		if out, err := exec.Command("codesign", args...).CombinedOutput(); err != nil {
			log.Printf("[TimAgent 热更新] codesign 提示: %v (%s)", err, strings.TrimSpace(string(out)))
		}
	}
	if isAppBundle {
		lsreg := "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
		if _, err := os.Stat(lsreg); err == nil {
			_ = exec.Command(lsreg, "-f", targetPath).Run()
		}
	}
	return nil
}

// VerifyBinaryExecutable 执行 `<bin> -version` 启动自检，确保新版本可正常拉起且版本号吻合
func VerifyBinaryExecutable(binPath, expectedVersion string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, binPath, "-version")
	out, err := cmd.CombinedOutput()
	outStr := strings.TrimSpace(string(out))
	if err != nil {
		return fmt.Errorf("新版本启动自检失败 (-version): %v (%s)", err, outStr)
	}
	if !strings.Contains(strings.ToLower(outStr), "tim-agent") {
		return fmt.Errorf("新版本输出异常，非 Tim-Agent 可执行文件: %q", outStr)
	}
	cleanExp := strings.TrimPrefix(strings.TrimSpace(expectedVersion), "v")
	if cleanExp != "" && !strings.Contains(outStr, cleanExp) {
		return fmt.Errorf("新版本自检版本号不匹配 (期望包含 %s, 实际输出 %q)", cleanExp, outStr)
	}
	return nil
}

// installPreparedArtifact 将校验通过的新版本原子替换到当前运行位置，失败自动回滚
func (m *Manager) installPreparedArtifact(rt RuntimeInfo, art *stagedArtifact) (string, error) {
	// 场景 1: macOS .app 整体原子替换
	if rt.Mode == ModeMacApp && rt.AppBundlePath != "" && art.macAppDir != "" {
		if err := replaceMacAppBundleAtomic(rt.AppBundlePath, art.macAppDir); err != nil {
			return "", err
		}
		_ = PrepareMacSecurity(rt.AppBundlePath, true)
		return filepath.Join(rt.AppBundlePath, "Contents", "MacOS", "tim-agent"), nil
	}

	// 场景 2: Linux GUI 目录更新（替换主二进制 + 辅助启动脚本）
	if rt.Mode == ModeLinuxGUI && rt.LinuxAppDir != "" && art.linuxGUIDir != "" {
		if err := replaceSingleBinaryAtomic(rt.Executable, art.binaryPath, rt.OS); err != nil {
			return "", err
		}
		for _, extra := range []string{"Start-TimAgent-GUI.sh", "TimAgent.desktop", "tim-agent.png"} {
			src := filepath.Join(art.linuxGUIDir, extra)
			if info, err := os.Stat(src); err == nil && !info.IsDir() {
				_ = copyFileAtomic(src, filepath.Join(rt.LinuxAppDir, extra), info.Mode().Perm())
			}
		}
		return rt.Executable, nil
	}

	// 场景 3: 通用单二进制替换（CLI / Windows GUI EXE / .app 回退单二进制）
	if err := replaceSingleBinaryAtomic(rt.Executable, art.binaryPath, rt.OS); err != nil {
		return "", err
	}
	if rt.OS == "darwin" {
		if rt.Mode == ModeMacApp && rt.AppBundlePath != "" {
			_ = PrepareMacSecurity(rt.AppBundlePath, true)
		} else {
			_ = PrepareMacSecurity(rt.Executable, false)
		}
	}
	return rt.Executable, nil
}

func replaceMacAppBundleAtomic(targetAppDir, stagedAppDir string) error {
	parentDir := filepath.Dir(targetAppDir)
	baseName := filepath.Base(targetAppDir)
	ts := time.Now().UnixNano()
	newStageInParent := filepath.Join(parentDir, fmt.Sprintf(".%s.new.%d", baseName, ts))
	backupDir := filepath.Join(parentDir, fmt.Sprintf(".%s.old.%d", baseName, ts))

	// 先复制到同级父目录，保证后续 Rename 为同文件系统原子操作
	if err := copyDirRecursive(stagedAppDir, newStageInParent); err != nil {
		_ = os.RemoveAll(newStageInParent)
		return fmt.Errorf("准备新 .app 暂存目录失败: %w", err)
	}
	_ = PrepareMacSecurity(newStageInParent, true)

	// 原子切换：current -> backup，new -> current
	if err := os.Rename(targetAppDir, backupDir); err != nil {
		_ = os.RemoveAll(newStageInParent)
		return fmt.Errorf("备份当前 .app 失败: %w", err)
	}
	if err := os.Rename(newStageInParent, targetAppDir); err != nil {
		// 立即回滚！
		_ = os.Rename(backupDir, targetAppDir)
		_ = os.RemoveAll(newStageInParent)
		return fmt.Errorf("切换新 .app 失败（已回滚）: %w", err)
	}

	_ = os.RemoveAll(backupDir)
	return nil
}

func replaceSingleBinaryAtomic(targetExe, stagedBin, goos string) error {
	if targetExe == "" {
		return errors.New("当前可执行文件路径为空")
	}
	targetDir := filepath.Dir(targetExe)
	baseName := filepath.Base(targetExe)
	ts := time.Now().UnixNano()
	tmpInTarget := filepath.Join(targetDir, fmt.Sprintf(".%s.new.%d", baseName, ts))

	perm := os.FileMode(0755)
	if st, err := os.Stat(targetExe); err == nil {
		perm = st.Mode().Perm()
		if goos != "windows" {
			perm |= 0111
		}
	}

	if err := copyFileSimple(stagedBin, tmpInTarget, perm); err != nil {
		_ = os.Remove(tmpInTarget)
		return fmt.Errorf("写入新二进制暂存文件失败: %w", err)
	}
	if goos == "darwin" {
		_ = PrepareMacSecurity(tmpInTarget, false)
	}

	if goos == "windows" {
		// Windows 不允许覆盖正在运行的 exe，但允许重命名正在运行的 exe
		oldExe := targetExe + ".old"
		_ = os.Remove(oldExe)
		if err := os.Rename(targetExe, oldExe); err != nil {
			_ = os.Remove(tmpInTarget)
			return fmt.Errorf("重命名旧版 Windows 程序失败: %w", err)
		}
		if err := os.Rename(tmpInTarget, targetExe); err != nil {
			_ = os.Rename(oldExe, targetExe) // 回滚
			_ = os.Remove(tmpInTarget)
			return fmt.Errorf("替换新版 Windows 程序失败（已回滚）: %w", err)
		}
		return nil
	}

	// Unix 原子替换
	if err := os.Rename(tmpInTarget, targetExe); err != nil {
		_ = os.Remove(tmpInTarget)
		return fmt.Errorf("原子替换二进制失败: %w", err)
	}
	return nil
}

// CleanupOldBinary 启动时清理 Windows 热更新残留的 <exe>.old 文件
func CleanupOldBinary() {
	exePath, err := os.Executable()
	if err != nil || exePath == "" {
		return
	}
	oldPath := exePath + ".old"
	if _, err := os.Stat(oldPath); err == nil {
		_ = os.Remove(oldPath)
	}
}

func extractZipSafe(zipPath, dstDir string) error {
	r, err := zip.OpenReader(zipPath)
	if err != nil {
		return err
	}
	defer r.Close()

	if err := os.MkdirAll(dstDir, 0755); err != nil {
		return err
	}
	cleanDst := filepath.Clean(dstDir) + string(os.PathSeparator)

	for _, f := range r.File {
		targetPath := filepath.Join(dstDir, f.Name)
		cleanTarget := filepath.Clean(targetPath)
		if !strings.HasPrefix(cleanTarget, cleanDst) && cleanTarget != filepath.Clean(dstDir) {
			return fmt.Errorf("非法压缩包路径: %s", f.Name)
		}
		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(cleanTarget, 0755); err != nil {
				return err
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(cleanTarget), 0755); err != nil {
			return err
		}
		if f.Mode()&os.ModeSymlink != 0 {
			rc, err := f.Open()
			if err != nil {
				return err
			}
			linkBytes, err := io.ReadAll(rc)
			_ = rc.Close()
			if err != nil {
				return err
			}
			_ = os.Remove(cleanTarget)
			if err := os.Symlink(string(linkBytes), cleanTarget); err != nil {
				return err
			}
			continue
		}

		rc, err := f.Open()
		if err != nil {
			return err
		}
		mode := f.Mode().Perm()
		if mode == 0 {
			mode = 0644
		}
		out, err := os.OpenFile(cleanTarget, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
		if err != nil {
			_ = rc.Close()
			return err
		}
		if _, err := io.Copy(out, rc); err != nil {
			_ = out.Close()
			_ = rc.Close()
			return err
		}
		_ = out.Close()
		_ = rc.Close()
	}
	return nil
}

func extractTarGzSafe(tgzPath, dstDir string) error {
	f, err := os.Open(tgzPath)
	if err != nil {
		return err
	}
	defer f.Close()

	gzr, err := gzip.NewReader(f)
	if err != nil {
		return err
	}
	defer gzr.Close()

	tr := tar.NewReader(gzr)
	if err := os.MkdirAll(dstDir, 0755); err != nil {
		return err
	}
	cleanDst := filepath.Clean(dstDir) + string(os.PathSeparator)

	for {
		hdr, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		targetPath := filepath.Join(dstDir, hdr.Name)
		cleanTarget := filepath.Clean(targetPath)
		if !strings.HasPrefix(cleanTarget, cleanDst) && cleanTarget != filepath.Clean(dstDir) {
			return fmt.Errorf("非法 tar.gz 路径: %s", hdr.Name)
		}

		switch hdr.Typeflag {
		case tar.TypeDir:
			if err := os.MkdirAll(cleanTarget, 0755); err != nil {
				return err
			}
		case tar.TypeReg:
			if err := os.MkdirAll(filepath.Dir(cleanTarget), 0755); err != nil {
				return err
			}
			mode := os.FileMode(hdr.Mode).Perm()
			if mode == 0 {
				mode = 0644
			}
			out, err := os.OpenFile(cleanTarget, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
			if err != nil {
				return err
			}
			if _, err := io.Copy(out, tr); err != nil {
				_ = out.Close()
				return err
			}
			_ = out.Close()
		}
	}
	return nil
}

func findExtractedMacApp(rootDir string) (appDir string, binPath string, err error) {
	entries, err := os.ReadDir(rootDir)
	if err != nil {
		return "", "", err
	}
	for _, e := range entries {
		if e.IsDir() && strings.HasSuffix(strings.ToLower(e.Name()), ".app") {
			candidateApp := filepath.Join(rootDir, e.Name())
			candidateBin := filepath.Join(candidateApp, "Contents", "MacOS", "tim-agent")
			if st, err := os.Stat(candidateBin); err == nil && !st.IsDir() {
				return candidateApp, candidateBin, nil
			}
		}
	}
	return "", "", errors.New("压缩包中未找到有效的 TimAgent.app/Contents/MacOS/tim-agent")
}

func findExtractedLinuxApp(rootDir string) (guiDir string, binPath string, err error) {
	// 可能直接解压在根目录，也可能包了一层 TimAgent-linux-*-gui 目录
	directBin := filepath.Join(rootDir, "tim-agent")
	if st, err := os.Stat(directBin); err == nil && !st.IsDir() {
		return rootDir, directBin, nil
	}
	entries, err := os.ReadDir(rootDir)
	if err != nil {
		return "", "", err
	}
	for _, e := range entries {
		if e.IsDir() {
			sub := filepath.Join(rootDir, e.Name())
			subBin := filepath.Join(sub, "tim-agent")
			if st, err := os.Stat(subBin); err == nil && !st.IsDir() {
				return sub, subBin, nil
			}
		}
	}
	return "", "", errors.New("压缩包中未找到有效的 Linux tim-agent 可执行文件")
}

func copyFileSimple(src, dst string, perm os.FileMode) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, perm)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		_ = out.Close()
		return err
	}
	if err := out.Sync(); err != nil {
		_ = out.Close()
		return err
	}
	return out.Close()
}

func copyFileAtomic(src, dst string, perm os.FileMode) error {
	tmp := dst + ".tmp"
	if err := copyFileSimple(src, tmp, perm); err != nil {
		_ = os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, dst)
}

func copyDirRecursive(srcDir, dstDir string) error {
	return filepath.Walk(srcDir, func(path string, info os.FileInfo, err error) error {
		if err != nil {
			return err
		}
		rel, err := filepath.Rel(srcDir, path)
		if err != nil {
			return err
		}
		target := filepath.Join(dstDir, rel)
		if info.Mode()&os.ModeSymlink != 0 {
			linkTarget, err := os.Readlink(path)
			if err != nil {
				return err
			}
			return os.Symlink(linkTarget, target)
		}
		if info.IsDir() {
			return os.MkdirAll(target, info.Mode().Perm())
		}
		return copyFileSimple(path, target, info.Mode().Perm())
	})
}
