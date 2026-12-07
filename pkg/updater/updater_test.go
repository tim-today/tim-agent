package updater

import (
	"archive/zip"
	"encoding/binary"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestIsNewerVersion(t *testing.T) {
	cases := []struct {
		latest, current string
		want            bool
	}{
		{"v2.2.5", "v2.2.4", true},
		{"v2.3.0", "v2.2.9", true},
		{"v3.0.0", "v2.9.9", true},
		{"v2.2.4", "v2.2.4", false},
		{"v2.2.3", "v2.2.4", false},
		{"2.2.5", "v2.2.4", true},
		{"", "v2.2.4", false},
	}
	for _, tc := range cases {
		if got := IsNewerVersion(tc.latest, tc.current); got != tc.want {
			t.Errorf("IsNewerVersion(%q, %q) = %v, want %v", tc.latest, tc.current, got, tc.want)
		}
	}
}

func TestDetectRuntimeAndMatchAsset(t *testing.T) {
	assets := []ReleaseAsset{
		{Name: "TimAgent-macos-universal.app.zip", Size: 10000000, BrowserDownloadURL: "https://example/mac-uni.zip"},
		{Name: "TimAgent-macos-arm64.app.zip", Size: 9000000, BrowserDownloadURL: "https://example/mac-arm64.zip"},
		{Name: "tim-agent-darwin-arm64", Size: 8000000, BrowserDownloadURL: "https://example/darwin-arm64"},
		{Name: "tim-agent-linux-amd64", Size: 7000000, BrowserDownloadURL: "https://example/linux-amd64"},
		{Name: "TimAgent-linux-amd64-gui.tar.gz", Size: 7100000, BrowserDownloadURL: "https://example/linux-gui.tar.gz"},
		{Name: "tim-agent-windows-amd64.exe", Size: 7200000, BrowserDownloadURL: "https://example/win-cli.exe"},
		{Name: "TimAgent-windows-amd64-gui.exe", Size: 7300000, BrowserDownloadURL: "https://example/win-gui.exe"},
		{Name: "checksums.txt", Size: 512, BrowserDownloadURL: "https://example/checksums.txt"},
	}

	// 1. macOS GUI .app
	macAppRT := detectRuntimeFromPath("darwin", "arm64", "/Applications/TimAgent.app/Contents/MacOS/tim-agent")
	if macAppRT.Mode != ModeMacApp || macAppRT.AppBundlePath != "/Applications/TimAgent.app" {
		t.Fatalf("macOS .app 识别错误: %+v", macAppRT)
	}
	asset, checksum := MatchAssetForRuntime(macAppRT, assets)
	if asset == nil || asset.Name != "TimAgent-macos-universal.app.zip" || checksum == nil {
		t.Fatalf("macOS .app 资产匹配错误: asset=%+v, checksum=%+v", asset, checksum)
	}

	// 2. macOS CLI
	macCLIRT := detectRuntimeFromPath("darwin", "arm64", "/usr/local/bin/tim-agent")
	if macCLIRT.Mode != ModeCLI {
		t.Fatalf("macOS CLI 识别错误: %+v", macCLIRT)
	}
	asset, _ = MatchAssetForRuntime(macCLIRT, assets)
	if asset == nil || asset.Name != "tim-agent-darwin-arm64" {
		t.Fatalf("macOS CLI 资产匹配错误: %+v", asset)
	}

	// 3. Linux GUI 目录
	linuxDir := t.TempDir()
	_ = os.WriteFile(filepath.Join(linuxDir, "Start-TimAgent-GUI.sh"), []byte("#!/bin/sh\n"), 0755)
	linuxGUIRT := detectRuntimeFromPath("linux", "amd64", filepath.Join(linuxDir, "tim-agent"))
	if linuxGUIRT.Mode != ModeLinuxGUI {
		t.Fatalf("Linux GUI 识别错误: %+v", linuxGUIRT)
	}
	asset, _ = MatchAssetForRuntime(linuxGUIRT, assets)
	if asset == nil || asset.Name != "TimAgent-linux-amd64-gui.tar.gz" {
		t.Fatalf("Linux GUI 资产匹配错误: %+v", asset)
	}

	// 4. Windows PE Subsystem 识别 (GUI=2 vs CUI=3)
	winDir := t.TempDir()
	guiExe := filepath.Join(winDir, "custom.exe")
	cliExe := filepath.Join(winDir, "custom_cli.exe")
	writeMinimalPE(t, guiExe, 2)
	writeMinimalPE(t, cliExe, 3)

	winGUIRT := detectRuntimeFromPath("windows", "amd64", guiExe)
	if winGUIRT.Mode != ModeWinGUI {
		t.Fatalf("Windows GUI PE 识别失败: %+v", winGUIRT)
	}
	asset, _ = MatchAssetForRuntime(winGUIRT, assets)
	if asset == nil || asset.Name != "TimAgent-windows-amd64-gui.exe" {
		t.Fatalf("Windows GUI 资产匹配错误: %+v", asset)
	}

	winCLIRT := detectRuntimeFromPath("windows", "amd64", cliExe)
	if winCLIRT.Mode != ModeCLI {
		t.Fatalf("Windows CLI PE 识别失败: %+v", winCLIRT)
	}
	asset, _ = MatchAssetForRuntime(winCLIRT, assets)
	if asset == nil || asset.Name != "tim-agent-windows-amd64.exe" {
		t.Fatalf("Windows CLI 资产匹配错误: %+v", asset)
	}
}

func writeMinimalPE(t *testing.T, path string, subsystem uint16) {
	t.Helper()
	buf := make([]byte, 256)
	buf[0] = 'M'
	buf[1] = 'Z'
	peOff := uint32(0x40)
	binary.LittleEndian.PutUint32(buf[60:64], peOff)
	copy(buf[peOff:peOff+4], []byte("PE\x00\x00"))
	optOff := peOff + 24
	binary.LittleEndian.PutUint16(buf[optOff:optOff+2], 0x20b) // PE32+
	binary.LittleEndian.PutUint16(buf[optOff+68:optOff+70], subsystem)
	if err := os.WriteFile(path, buf, 0644); err != nil {
		t.Fatalf("write minimal PE failed: %v", err)
	}
}

func TestParseChecksumForAsset(t *testing.T) {
	sample := `
aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa  tim-agent-darwin-arm64
bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb *TimAgent-macos-universal.app.zip
cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc  dist/tim-agent-linux-amd64
`
	if got := ParseChecksumForAsset(strings.NewReader(sample), "TimAgent-macos-universal.app.zip"); got != strings.Repeat("b", 64) {
		t.Fatalf("unexpected sha256: %q", got)
	}
	if got := ParseChecksumForAsset(strings.NewReader(sample), "tim-agent-linux-amd64"); got != strings.Repeat("c", 64) {
		t.Fatalf("unexpected sha256 for path-prefixed entry: %q", got)
	}
	if got := ParseChecksumForAsset(strings.NewReader(sample), "not-exist"); got != "" {
		t.Fatalf("expected empty sha256, got %q", got)
	}
}

func TestVerifyExecutableMagic(t *testing.T) {
	dir := t.TempDir()

	macho := filepath.Join(dir, "macho")
	_ = os.WriteFile(macho, []byte{0xcf, 0xfa, 0xed, 0xfe, 0x00, 0x00}, 0755)
	if err := VerifyExecutableMagic(macho, "darwin"); err != nil {
		t.Fatalf("Mach-O 应校验通过: %v", err)
	}

	elf := filepath.Join(dir, "elf")
	_ = os.WriteFile(elf, []byte{0x7f, 'E', 'L', 'F', 0x02, 0x01}, 0755)
	if err := VerifyExecutableMagic(elf, "linux"); err != nil {
		t.Fatalf("ELF 应校验通过: %v", err)
	}

	htmlErr := filepath.Join(dir, "bad.html")
	_ = os.WriteFile(htmlErr, []byte("<html>502 Bad Gateway</html>"), 0644)
	if err := VerifyExecutableMagic(htmlErr, "darwin"); err == nil {
		t.Fatalf("HTML 错误页应被魔数校验拦截")
	}
	if err := VerifyExecutableMagic(htmlErr, "linux"); err == nil {
		t.Fatalf("HTML 错误页应被 Linux 魔数校验拦截")
	}
}

func TestExtractZipAndReplaceMacAppAtomic(t *testing.T) {
	dir := t.TempDir()

	// 构造旧 .app
	targetApp := filepath.Join(dir, "TimAgent.app")
	if err := os.MkdirAll(filepath.Join(targetApp, "Contents", "MacOS"), 0755); err != nil {
		t.Fatal(err)
	}
	_ = os.WriteFile(filepath.Join(targetApp, "Contents", "MacOS", "tim-agent"), []byte("OLD_BIN"), 0755)

	// 构造含新版 .app 的 zip
	zipPath := filepath.Join(dir, "update.zip")
	zf, err := os.Create(zipPath)
	if err != nil {
		t.Fatal(err)
	}
	zw := zip.NewWriter(zf)
	w, err := zw.Create("TimAgent.app/Contents/MacOS/tim-agent")
	if err != nil {
		t.Fatal(err)
	}
	_, _ = w.Write([]byte("NEW_BIN_V2"))
	_ = zw.Close()
	_ = zf.Close()

	extractDir := filepath.Join(dir, "out")
	if err := extractZipSafe(zipPath, extractDir); err != nil {
		t.Fatalf("extractZipSafe failed: %v", err)
	}
	stagedApp, stagedBin, err := findExtractedMacApp(extractDir)
	if err != nil || stagedApp == "" || stagedBin == "" {
		t.Fatalf("findExtractedMacApp failed: %v", err)
	}

	if err := replaceMacAppBundleAtomic(targetApp, stagedApp); err != nil {
		t.Fatalf("replaceMacAppBundleAtomic failed: %v", err)
	}
	got, err := os.ReadFile(filepath.Join(targetApp, "Contents", "MacOS", "tim-agent"))
	if err != nil || string(got) != "NEW_BIN_V2" {
		t.Fatalf("替换后内容不符: %q, err=%v", string(got), err)
	}
}
