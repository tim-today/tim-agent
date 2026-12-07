package server

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/tim-today/tim-agent/pkg/appbundle"
	"github.com/tim-today/tim-agent/pkg/config"
	"github.com/tim-today/tim-agent/pkg/session"
	"github.com/tim-today/tim-agent/pkg/tray"
)

func TestDashboardRemoteAccessRules(t *testing.T) {
	cfg := config.DefaultConfig()
	cfg.Password = "testpwd123"
	cfg.AuthToken = "token123456"
	cfg.RemoteAccess = false

	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}

	// 1. 本机请求 (127.0.0.1) 访问 / 与 /terminal -> 免密放行返回 200
	reqLocal := httptest.NewRequest("GET", "/", nil)
	reqLocal.RemoteAddr = "127.0.0.1:54321"
	recLocal := httptest.NewRecorder()
	s.handleDashboard(recLocal, reqLocal)
	if recLocal.Code != http.StatusOK {
		t.Errorf("本地访问应直接放行(200)，实际状态码: %d", recLocal.Code)
	}

	reqLocalTerm := httptest.NewRequest("GET", "/terminal?session=proj-default", nil)
	reqLocalTerm.RemoteAddr = "127.0.0.1:54321"
	recLocalTerm := httptest.NewRecorder()
	s.handleTerminal(recLocalTerm, reqLocalTerm)
	if recLocalTerm.Code != http.StatusOK {
		t.Errorf("本地控制面板点击 Open Terminal 应直接免密放行(200)，实际状态码: %d", recLocalTerm.Code)
	}

	// 2. 外部 IP 请求 (192.168.1.100)，未开启远程访问 -> 302 重定向至 /terminal
	reqRemoteBlocked := httptest.NewRequest("GET", "/", nil)
	reqRemoteBlocked.RemoteAddr = "192.168.1.100:54321"
	recRemoteBlocked := httptest.NewRecorder()
	s.handleDashboard(recRemoteBlocked, reqRemoteBlocked)
	if recRemoteBlocked.Code != http.StatusFound || recRemoteBlocked.Header().Get("Location") != "/terminal" {
		t.Errorf("未开启远程访问时应重定向到 /terminal，实际: %d -> %s", recRemoteBlocked.Code, recRemoteBlocked.Header().Get("Location"))
	}

	// 3. 开启远程访问，外部 IP 未认证 -> 302 重定向至 /login?redirect=/
	cfg.RemoteAccess = true
	reqRemoteUnauth := httptest.NewRequest("GET", "/", nil)
	reqRemoteUnauth.RemoteAddr = "192.168.1.100:54321"
	recRemoteUnauth := httptest.NewRecorder()
	s.handleDashboard(recRemoteUnauth, reqRemoteUnauth)
	if recRemoteUnauth.Code != http.StatusFound || recRemoteUnauth.Header().Get("Location") != "/login?redirect=/" {
		t.Errorf("开启远程访问但未认证应重定向到 /login?redirect=/，实际: %d -> %s", recRemoteUnauth.Code, recRemoteUnauth.Header().Get("Location"))
	}

	// 4. 开启远程访问，外部 IP 带合法 Token -> 200 放行
	reqRemoteAuthed := httptest.NewRequest("GET", "/?token=token123456", nil)
	reqRemoteAuthed.RemoteAddr = "192.168.1.100:54321"
	recRemoteAuthed := httptest.NewRecorder()
	s.handleDashboard(recRemoteAuthed, reqRemoteAuthed)
	if recRemoteAuthed.Code != http.StatusOK {
		t.Errorf("认证通过后应返回 200，实际状态码: %d", recRemoteAuthed.Code)
	}

	// 5. 外部 API 调用 /api/config 权限测试
	cfg.RemoteAccess = false
	payload, _ := json.Marshal(map[string]any{"port": 20996, "language": "en"})
	reqAPIBlocked := httptest.NewRequest("POST", "/api/config", bytes.NewReader(payload))
	reqAPIBlocked.RemoteAddr = "192.168.1.100:54321"
	recAPIBlocked := httptest.NewRecorder()
	s.handleAPIConfig(recAPIBlocked, reqAPIBlocked)
	if recAPIBlocked.Code != http.StatusForbidden {
		t.Errorf("未开启远程访问调用配置API应返回 403，实际: %d", recAPIBlocked.Code)
	}

	// 6. /api/status 外部未认证访问脱敏
	reqStatus := httptest.NewRequest("GET", "/api/status", nil)
	reqStatus.RemoteAddr = "192.168.1.100:54321"
	recStatus := httptest.NewRecorder()
	s.handleAPIStatus(recStatus, reqStatus)
	var statusData map[string]any
	_ = json.Unmarshal(recStatus.Body.Bytes(), &statusData)
	if statusData["auth_token"] != "" {
		t.Errorf("未经认证的外部状态请求不应暴露 auth_token，实际: %v", statusData["auth_token"])
	}
}

func TestPWAResourcesAndHeaders(t *testing.T) {
	cfg := config.DefaultConfig()
	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}

	// 1. 测试 /manifest.json
	reqManifest := httptest.NewRequest("GET", "/manifest.json", nil)
	recManifest := httptest.NewRecorder()
	s.handleManifest(recManifest, reqManifest)
	if recManifest.Code != http.StatusOK {
		t.Fatalf("manifest.json 应返回 200，实际: %d", recManifest.Code)
	}
	var manifestMap map[string]any
	if err := json.Unmarshal(recManifest.Body.Bytes(), &manifestMap); err != nil {
		t.Fatalf("manifest.json 格式应为有效 JSON: %v", err)
	}
	if manifestMap["start_url"] != "/terminal" {
		t.Errorf("manifest start_url 应为 /terminal，实际: %v", manifestMap["start_url"])
	}

	// 2. 测试 /sw.js (核心：严格禁用 HTTP 缓存，防止死锁旧版本)
	reqSW := httptest.NewRequest("GET", "/sw.js", nil)
	recSW := httptest.NewRecorder()
	s.handleServiceWorker(recSW, reqSW)
	if recSW.Code != http.StatusOK {
		t.Fatalf("sw.js 应返回 200，实际: %d", recSW.Code)
	}
	cacheControl := recSW.Header().Get("Cache-Control")
	if cacheControl != "no-cache, no-store, must-revalidate" {
		t.Errorf("sw.js 必须具备 no-cache, no-store 响应头避免顽固缓存，实际: %s", cacheControl)
	}
	contentType := recSW.Header().Get("Content-Type")
	if contentType != "application/javascript; charset=utf-8" {
		t.Errorf("sw.js Content-Type 应为 application/javascript，实际: %s", contentType)
	}

	// 3. 测试 /favicon.ico
	reqFavicon := httptest.NewRequest("GET", "/favicon.ico", nil)
	recFavicon := httptest.NewRecorder()
	s.handleFavicon(recFavicon, reqFavicon)
	if recFavicon.Code != http.StatusOK {
		t.Fatalf("favicon.ico 应返回 200，实际: %d", recFavicon.Code)
	}
}

func TestMultiProjectManagementAndUniqueWorkDir(t *testing.T) {
	dirA := t.TempDir()
	dirB := t.TempDir()

	cfg := config.DefaultConfig()
	cfg.WorkDir = dirA
	cfg.Projects = []config.ProjectConfig{
		{
			ID:          "proj_a",
			Name:        "项目A",
			WorkDir:     config.NormalizeWorkDir(dirA),
			Agent:       "shell",
			AutoApprove: false,
		},
	}
	cfg.ActiveProjectID = "proj_a"

	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}
	defer session.GetManager().CloseAll()

	// 1. 新增第二个不同目录的项目 -> 应成功 (200)
	bodyB, _ := json.Marshal(map[string]any{
		"id":           "proj_b",
		"name":         "项目B",
		"work_dir":     dirB,
		"agent":        "shell",
		"auto_approve": true,
	})
	reqSaveB := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(bodyB))
	reqSaveB.RemoteAddr = "127.0.0.1:54321"
	recSaveB := httptest.NewRecorder()
	s.handleAPIProjectSave(recSaveB, reqSaveB)
	if recSaveB.Code != http.StatusOK {
		t.Fatalf("新增不同目录项目B应成功(200)，实际: %d, body: %s", recSaveB.Code, recSaveB.Body.String())
	}

	// 2. 尝试新增第三个项目，但使用与项目A相同的目录 (包括末尾带斜杠) -> 必须拦截报错 (ok: false)
	bodyDup, _ := json.Marshal(map[string]any{
		"name":         "重复目录项目C",
		"work_dir":     dirA + "/",
		"agent":        "shell",
		"auto_approve": false,
	})
	reqSaveDup := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(bodyDup))
	reqSaveDup.RemoteAddr = "127.0.0.1:54321"
	recSaveDup := httptest.NewRecorder()
	s.handleAPIProjectSave(recSaveDup, reqSaveDup)
	var dupResp map[string]any
	_ = json.Unmarshal(recSaveDup.Body.Bytes(), &dupResp)
	if dupResp["ok"] != false {
		t.Fatalf("相同目录属于不同项目必须被拦截(ok=false)，实际响应: %s", recSaveDup.Body.String())
	}

	// 3. 尝试把项目B的目录修改为项目A的目录 -> 同样必须被拦截 (ok: false)
	bodyEditDup, _ := json.Marshal(map[string]any{
		"id":           "proj_b",
		"name":         "项目B改目录",
		"work_dir":     dirA,
		"agent":        "shell",
		"auto_approve": true,
	})
	reqEditDup := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(bodyEditDup))
	reqEditDup.RemoteAddr = "127.0.0.1:54321"
	recEditDup := httptest.NewRecorder()
	s.handleAPIProjectSave(recEditDup, reqEditDup)
	var editDupResp map[string]any
	_ = json.Unmarshal(recEditDup.Body.Bytes(), &editDupResp)
	if editDupResp["ok"] != false {
		t.Fatalf("修改项目目录与其他项目冲突时必须被拦截(ok=false)，实际响应: %s", recEditDup.Body.String())
	}

	// 4. 启动项目A会话，再切换到项目B会话 -> 验证两个会话在后台同时保持运行，且默认会话路由到最近活跃的项目B
	selectBodyA, _ := json.Marshal(map[string]any{"project_id": "proj_a"})
	reqSelectA := httptest.NewRequest("POST", "/api/projects/select", bytes.NewReader(selectBodyA))
	reqSelectA.RemoteAddr = "127.0.0.1:54321"
	recSelectA := httptest.NewRecorder()
	s.handleAPIProjectSelect(recSelectA, reqSelectA)
	if recSelectA.Code != http.StatusOK {
		t.Fatalf("启动并切换到项目A失败: %d, body: %s", recSelectA.Code, recSelectA.Body.String())
	}
	sessA := session.GetManager().FindByProjectOrDir("proj_a", dirA)
	if sessA == nil {
		t.Fatalf("项目A会话应当已被创建并运行")
	}

	selectBodyB, _ := json.Marshal(map[string]any{"id": "proj_b"})
	reqSelectB := httptest.NewRequest("POST", "/api/projects/select", bytes.NewReader(selectBodyB))
	reqSelectB.RemoteAddr = "127.0.0.1:54321"
	recSelectB := httptest.NewRecorder()
	s.handleAPIProjectSelect(recSelectB, reqSelectB)
	if recSelectB.Code != http.StatusOK {
		t.Fatalf("切换到项目B应成功(200)，实际: %d, body: %s", recSelectB.Code, recSelectB.Body.String())
	}

	// 验证项目A的后台会话依然存活，没有被关闭
	sessACheck := session.GetManager().FindByProjectOrDir("proj_a", dirA)
	if sessACheck == nil || sessACheck != sessA {
		t.Fatalf("切换到项目B后，项目A的会话应当继续在后台保持运行")
	}

	// 验证默认无参连接 ("default") 自动路由到最近操作的项目B
	targetProj := s.resolveTargetProject("default")
	if targetProj.ID != "proj_b" {
		t.Errorf("默认连接应路由到最近操作的项目 proj_b，实际路由到: %s", targetProj.ID)
	}

	// 模拟在项目A的会话中输入操作 (Touch)，验证最近活跃会话自动切回 proj_a
	sessA.Touch()
	targetProjAfterTouch := s.resolveTargetProject("default")
	if targetProjAfterTouch.ID != "proj_a" {
		t.Errorf("项目A产生交互操作后，默认连接应自动路由到最近操作的 proj_a，实际: %s", targetProjAfterTouch.ID)
	}
}

func TestGUIApplicationBundlePackaging(t *testing.T) {
	tmpDir := t.TempDir()
	dummyBin := filepath.Join(tmpDir, "dummy-bin")
	if err := os.WriteFile(dummyBin, []byte("#!/bin/sh\necho ok\n"), 0755); err != nil {
		t.Fatalf("写入测试二进制失败: %v", err)
	}

	// 1. 验证 ICNS 与 ICO 图标生成
	icns := tray.GenerateICNS()
	if len(icns) < 100 || string(icns[:4]) != "icns" {
		t.Fatalf("生成的 macOS .icns 格式不正确，长度: %d", len(icns))
	}
	ico := tray.GenerateICO()
	if len(ico) < 100 || ico[2] != 1 {
		t.Fatalf("生成的 Windows .ico 格式不正确，长度: %d", len(ico))
	}

	// 2. 验证 macOS TimAgent.app 应用程序包结构
	macAppDir := filepath.Join(tmpDir, "TimAgent.app")
	if err := appbundle.PackageMacApp(dummyBin, macAppDir); err != nil {
		t.Fatalf("PackageMacApp 失败: %v", err)
	}
	for _, rel := range []string{
		"Contents/Info.plist",
		"Contents/MacOS/tim-agent",
		"Contents/Resources/AppIcon.icns",
	} {
		if _, err := os.Stat(filepath.Join(macAppDir, rel)); err != nil {
			t.Errorf("macOS .app 缺少关键文件 %s: %v", rel, err)
		}
	}

	// 3. 验证 Linux 桌面 GUI 应用包结构
	linuxAppDir := filepath.Join(tmpDir, "TimAgent-linux-gui")
	if err := appbundle.PackageLinuxBundle(dummyBin, linuxAppDir); err != nil {
		t.Fatalf("PackageLinuxBundle 失败: %v", err)
	}
	for _, rel := range []string{
		"tim-agent",
		"TimAgent.desktop",
		"tim-agent.png",
		"Start-TimAgent-GUI.sh",
	} {
		if _, err := os.Stat(filepath.Join(linuxAppDir, rel)); err != nil {
			t.Errorf("Linux GUI 包缺少关键文件 %s: %v", rel, err)
		}
	}
}

func TestDeployMultiAppEnvVaultAndZeroPlaintextPrompts(t *testing.T) {
	workDir := t.TempDir()
	cfg := config.DefaultConfig()
	cfg.WorkDir = workDir
	cfg.Password = "admin123"
	cfg.AuthToken = "tok-deploy-test"

	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}
	defer session.GetManager().CloseAll()

	secretProdPwd := "SUPER_SECRET_PROD_PWD_998877!"
	secretTestPwd := "SUPER_SECRET_TEST_PWD_112233!"
	secretSSHKey := "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU=\n-----END OPENSSH PRIVATE KEY-----"

	saveBody, _ := json.Marshal(map[string]any{
		"id":           "proj_deploy_demo",
		"name":         "电商全栈项目",
		"work_dir":     workDir,
		"agent":        "claude",
		"auto_approve": false,
		"set_active":   true,
		"deploy_apps": []map[string]any{
			{
				"id":   "app_h5",
				"name": "前端H5",
				"type": "web_h5",
				"envs": []map[string]any{
					{
						"id":            "env_prod",
						"env_name":      "生产环境",
						"method":        "ssh",
						"host":          "10.0.1.88",
						"port":          22,
						"username":      "root",
						"auth_type":     "password",
						"password":      secretProdPwd,
						"remote_dir":    "/var/www/h5",
						"custom_prompt": "先运行 npm run build 打包，然后上传 dist 目录并执行 nginx -s reload",
						"ignore_files":  ".git\nnode_modules\n.env",
					},
					{
						"id":              "env_test",
						"env_name":        "测试环境",
						"method":          "ssh",
						"host":            "10.0.1.99",
						"port":            22,
						"username":        "tester",
						"auth_type":       "ssh_key",
						"password":        secretTestPwd,
						"ssh_key_content": secretSSHKey,
						"remote_dir":      "/var/www/h5-test",
						"custom_prompt":   "执行测试环境构建并同步",
						"ignore_files":    ".git\nnode_modules",
					},
				},
			},
		},
	})

	reqSave := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(saveBody))
	reqSave.RemoteAddr = "127.0.0.1:54321"
	recSave := httptest.NewRecorder()
	s.handleAPIProjectSave(recSave, reqSave)
	if recSave.Code != http.StatusOK {
		t.Fatalf("保存含部署配置的项目失败: %d, body: %s", recSave.Code, recSave.Body.String())
	}

	// 1. 验证项目工作目录 (WorkDir) 中绝不生成任何凭据或部署文件，防止误提交 Git
	entries, _ := os.ReadDir(workDir)
	if len(entries) != 0 {
		t.Fatalf("项目工作目录 WorkDir 必须保持纯净，实际发现了文件: %v", entries)
	}

	// 2. 验证服务端隔离 Vault 目录已生成 0600 凭据与 0700 脚本
	envFile, scriptFile := config.GetDeployVaultFilePaths("proj_deploy_demo", "app_h5", "env_prod")
	defer os.RemoveAll(config.GetProjectVaultDir("proj_deploy_demo"))

	envStat, err := os.Stat(envFile)
	if err != nil {
		t.Fatalf("Vault 凭据文件未生成: %v", err)
	}
	if envStat.Mode().Perm() != 0600 {
		t.Errorf("Vault 凭据文件权限必须为 0600，实际: %o", envStat.Mode().Perm())
	}
	scriptStat, err := os.Stat(scriptFile)
	if err != nil {
		t.Fatalf("Vault 部署脚本未生成: %v", err)
	}
	if scriptStat.Mode().Perm() != 0700 {
		t.Errorf("Vault 部署脚本权限必须为 0700，实际: %o", scriptStat.Mode().Perm())
	}

	// 3. 调用 /api/projects/deploy-prompts 获取生成的 AI 提示词，校验 100% 零明文密码
	reqPrompts := httptest.NewRequest("GET", "/api/projects/deploy-prompts?project_id=proj_deploy_demo&token=tok-deploy-test", nil)
	reqPrompts.RemoteAddr = "192.168.1.50:54321"
	recPrompts := httptest.NewRecorder()
	s.handleAPIProjectDeployPrompts(recPrompts, reqPrompts)
	if recPrompts.Code != http.StatusOK {
		t.Fatalf("获取部署提示词失败: %d, body: %s", recPrompts.Code, recPrompts.Body.String())
	}

	respText := recPrompts.Body.String()
	if strings.Contains(respText, secretProdPwd) || strings.Contains(respText, secretTestPwd) || strings.Contains(respText, "b3BlbnNzaC1rZXktdjE") {
		t.Fatalf("严重安全违规：生成的部署提示词接口响应中出现了明文密码或私钥内容！")
	}
	if !strings.Contains(respText, scriptFile) {
		t.Errorf("生成的部署提示词中应包含安全隔离脚本路径 %s", scriptFile)
	}
	if !strings.Contains(respText, "nginx -s reload") {
		t.Errorf("生成的部署提示词中应包含自定义提示词内容")
	}

	// 4. 验证未认证外部请求访问 /api/status 时，部署密码与私钥内容被脱敏且不影响服务端内存中的真实凭据
	reqUnauthStatus := httptest.NewRequest("GET", "/api/status", nil)
	reqUnauthStatus.RemoteAddr = "192.168.1.88:54321"
	recUnauthStatus := httptest.NewRecorder()
	s.handleAPIStatus(recUnauthStatus, reqUnauthStatus)
	if strings.Contains(recUnauthStatus.Body.String(), secretProdPwd) || strings.Contains(recUnauthStatus.Body.String(), "b3BlbnNzaC1rZXktdjE") {
		t.Fatalf("未认证的 /api/status 响应不应泄露部署服务器密码或私钥内容")
	}
	projInMem, ok := cfg.GetProject("proj_deploy_demo")
	if !ok || projInMem.DeployApps[0].Envs[0].Password != secretProdPwd {
		t.Fatalf("脱敏返回不应破坏服务端内存中的真实部署密码")
	}

	// 5. 验证 /api/projects/deploy-test 连接可用性测试接口
	testConnBody, _ := json.Marshal(map[string]any{
		"method": "local_cmd",
	})
	reqTestConn := httptest.NewRequest("POST", "/api/projects/deploy-test", bytes.NewReader(testConnBody))
	reqTestConn.RemoteAddr = "127.0.0.1:54321"
	recTestConn := httptest.NewRecorder()
	s.handleAPIProjectDeployTest(recTestConn, reqTestConn)
	if recTestConn.Code != http.StatusOK || !strings.Contains(recTestConn.Body.String(), `"ok":true`) {
		t.Errorf("deploy-test 接口应正常返回: %d %s", recTestConn.Code, recTestConn.Body.String())
	}
}

func TestRemoteAuthenticatedProjectManagementAPIs(t *testing.T) {
	cfg := config.DefaultConfig()
	cfg.Password = "testpwd123"
	cfg.AuthToken = "token123456"
	cfg.RemoteAccess = false

	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}

	// 1. 未认证远程请求 /api/projects/discover 应返回 401
	reqUnauth := httptest.NewRequest("GET", "/api/projects/discover", nil)
	reqUnauth.RemoteAddr = "192.168.50.29:54321"
	recUnauth := httptest.NewRecorder()
	s.handleAPIProjectDiscover(recUnauth, reqUnauth)
	if recUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("未认证远程访问 discover 应返回 401，实际: %d", recUnauth.Code)
	}

	// 2. 携带有效登录 Cookie 的远程请求应放行（即使 RemoteAccess 为 false）
	reqAuthed := httptest.NewRequest("GET", "/api/projects/discover", nil)
	reqAuthed.RemoteAddr = "192.168.50.29:54321"
	reqAuthed.AddCookie(&http.Cookie{Name: "tim_session", Value: s.cfg.Get().AuthToken})
	recAuthed := httptest.NewRecorder()
	s.handleAPIProjectDiscover(recAuthed, reqAuthed)
	if recAuthed.Code != http.StatusOK || !strings.Contains(recAuthed.Body.String(), `"ok":true`) {
		t.Fatalf("已认证远程访问 discover 应返回 200 ok:true，实际: %d %s", recAuthed.Code, recAuthed.Body.String())
	}
}

func TestDeploySecretsMaskingAndPreserveOnUpdate(t *testing.T) {
	workDir := t.TempDir()
	vaultBase := t.TempDir()
	t.Setenv("TIM_AGENT_VAULT_DIR", vaultBase)

	cfg := config.DefaultConfig()
	cfg.WorkDir = workDir
	cfg.Password = "ADMIN123"
	cfg.AuthToken = "tok-mask-test"

	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}
	defer session.GetManager().CloseAll()

	origPwd := "PROD_SECRET_PWD_XYZ!"
	origKey := "-----BEGIN OPENSSH PRIVATE KEY-----\nTEST_PRIVATE_KEY_PAYLOAD\n-----END OPENSSH PRIVATE KEY-----"

	saveBody, _ := json.Marshal(map[string]any{
		"id":           "proj_mask_demo",
		"name":         "脱敏测试项目",
		"work_dir":     workDir,
		"agent":        "claude",
		"auto_approve": false,
		"set_active":   true,
		"deploy_apps": []map[string]any{
			{
				"id":   "app_api",
				"name": "Backend API",
				"type": "backend_api",
				"envs": []map[string]any{
					{
						"id":              "env_prod",
						"env_name":        "Production",
						"method":          "ssh",
						"host":            "10.10.0.1",
						"port":            22,
						"username":        "root",
						"auth_type":       "password",
						"password":        origPwd,
						"ssh_key_content": origKey,
						"remote_dir":      "/srv/api",
						"custom_prompt":   "initial prompt",
					},
				},
			},
		},
	})

	reqSave := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(saveBody))
	reqSave.RemoteAddr = "127.0.0.1:54321"
	recSave := httptest.NewRecorder()
	s.handleAPIProjectSave(recSave, reqSave)
	if recSave.Code != http.StatusOK {
		t.Fatalf("保存项目失败: %d %s", recSave.Code, recSave.Body.String())
	}

	// 1. 保存接口响应中绝不能包含明文密码与私钥，应返回 has_password / has_ssh_key_content
	saveResp := recSave.Body.String()
	if strings.Contains(saveResp, origPwd) || strings.Contains(saveResp, "TEST_PRIVATE_KEY_PAYLOAD") {
		t.Fatalf("/api/projects/save 响应泄露了明文密码或私钥: %s", saveResp)
	}
	if !strings.Contains(saveResp, `"has_password":true`) || !strings.Contains(saveResp, `"has_ssh_key_content":true`) {
		t.Fatalf("/api/projects/save 响应缺少脱敏状态标记: %s", saveResp)
	}

	// 2. 已认证本机访问 /api/status 响应中也必须脱敏并附带状态标记
	reqStatus := httptest.NewRequest("GET", "/api/status", nil)
	reqStatus.RemoteAddr = "127.0.0.1:54321"
	recStatus := httptest.NewRecorder()
	s.handleAPIStatus(recStatus, reqStatus)
	statusResp := recStatus.Body.String()
	if strings.Contains(statusResp, origPwd) || strings.Contains(statusResp, "TEST_PRIVATE_KEY_PAYLOAD") {
		t.Fatalf("已认证 /api/status 响应不应返回明文密码或私钥")
	}
	if !strings.Contains(statusResp, `"has_password":true`) || !strings.Contains(statusResp, `"has_ssh_key_content":true`) {
		t.Fatalf("已认证 /api/status 响应应包含 has_password / has_ssh_key_content 标记")
	}

	// 3. 未认证外部访问 /api/status 响应不应返回明文也不应暴露状态标记
	reqUnauthStatus := httptest.NewRequest("GET", "/api/status", nil)
	reqUnauthStatus.RemoteAddr = "192.168.1.99:54321"
	recUnauthStatus := httptest.NewRecorder()
	s.handleAPIStatus(recUnauthStatus, reqUnauthStatus)
	unauthResp := recUnauthStatus.Body.String()
	if strings.Contains(unauthResp, origPwd) || strings.Contains(unauthResp, "TEST_PRIVATE_KEY_PAYLOAD") || strings.Contains(unauthResp, `"has_password":true`) {
		t.Fatalf("未认证 /api/status 响应不应暴露明文凭据或状态标记")
	}

	// 4. 修改其他属性（host / custom_prompt）且密码与私钥留空提交，应完整保留服务端原值不被覆盖
	updateBody, _ := json.Marshal(map[string]any{
		"id":           "proj_mask_demo",
		"name":         "脱敏测试项目-已改名",
		"work_dir":     workDir,
		"agent":        "claude",
		"auto_approve": false,
		"set_active":   true,
		"deploy_apps": []map[string]any{
			{
				"id":   "app_api",
				"name": "Backend API",
				"type": "backend_api",
				"envs": []map[string]any{
					{
						"id":              "env_prod",
						"env_name":        "Production",
						"method":          "ssh",
						"host":            "10.10.0.2",
						"port":            2222,
						"username":        "root",
						"auth_type":       "password",
						"password":        "",
						"ssh_key_content": "",
						"remote_dir":      "/srv/api-v2",
						"custom_prompt":   "updated prompt",
					},
				},
			},
		},
	})
	reqUpdate := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(updateBody))
	reqUpdate.RemoteAddr = "127.0.0.1:54321"
	recUpdate := httptest.NewRecorder()
	s.handleAPIProjectSave(recUpdate, reqUpdate)
	if recUpdate.Code != http.StatusOK {
		t.Fatalf("更新项目失败: %d %s", recUpdate.Code, recUpdate.Body.String())
	}

	projMem, ok := cfg.GetProject("proj_mask_demo")
	if !ok {
		t.Fatalf("未找到已保存项目")
	}
	gotEnv := projMem.DeployApps[0].Envs[0]
	if gotEnv.Host != "10.10.0.2" || gotEnv.Port != 2222 || gotEnv.CustomPrompt != "updated prompt" {
		t.Fatalf("其他属性未正确更新: %+v", gotEnv)
	}
	if gotEnv.Password != origPwd {
		t.Fatalf("留空提交时原密码被覆盖，期望 %q，实际 %q", origPwd, gotEnv.Password)
	}
	if gotEnv.SSHKeyContent != origKey {
		t.Fatalf("留空提交时原私钥被覆盖，期望 %q，实际 %q", origKey, gotEnv.SSHKeyContent)
	}

	// 5. 测试连接留空解析应能自动回填已保存的密码与私钥
	resolved := cfg.ResolveDeployEnvSecrets("proj_mask_demo", "app_api", config.DeployEnvConfig{
		ID:       "env_prod",
		Host:     "10.10.0.2",
		Password: "",
	})
	if resolved.Password != origPwd || resolved.SSHKeyContent != origKey {
		t.Fatalf("ResolveDeployEnvSecrets 未正确回填已保存凭据: %+v", resolved)
	}

	// 6. 明确提交新密码与新私钥时应正常覆盖更新
	newPwd := "NEW_SECRET_PWD_456!"
	newKey := "-----BEGIN OPENSSH PRIVATE KEY-----\nNEW_PRIVATE_KEY_PAYLOAD\n-----END OPENSSH PRIVATE KEY-----"
	replaceBody, _ := json.Marshal(map[string]any{
		"id":           "proj_mask_demo",
		"name":         "脱敏测试项目-已改名",
		"work_dir":     workDir,
		"agent":        "claude",
		"auto_approve": false,
		"set_active":   true,
		"deploy_apps": []map[string]any{
			{
				"id":   "app_api",
				"name": "Backend API",
				"type": "backend_api",
				"envs": []map[string]any{
					{
						"id":              "env_prod",
						"env_name":        "Production",
						"method":          "ssh",
						"host":            "10.10.0.2",
						"port":            2222,
						"username":        "root",
						"auth_type":       "password",
						"password":        newPwd,
						"ssh_key_content": newKey,
						"remote_dir":      "/srv/api-v2",
						"custom_prompt":   "updated prompt",
					},
				},
			},
		},
	})
	reqReplace := httptest.NewRequest("POST", "/api/projects/save", bytes.NewReader(replaceBody))
	reqReplace.RemoteAddr = "127.0.0.1:54321"
	recReplace := httptest.NewRecorder()
	s.handleAPIProjectSave(recReplace, reqReplace)
	if recReplace.Code != http.StatusOK {
		t.Fatalf("替换凭据保存失败: %d %s", recReplace.Code, recReplace.Body.String())
	}
	projMem2, _ := cfg.GetProject("proj_mask_demo")
	if projMem2.DeployApps[0].Envs[0].Password != newPwd || projMem2.DeployApps[0].Envs[0].SSHKeyContent != newKey {
		t.Fatalf("提交新密码/新私钥未正确更新: %+v", projMem2.DeployApps[0].Envs[0])
	}
}

func TestVersionUpdateEndpointsAuth(t *testing.T) {
	cfg := config.DefaultConfig()
	cfg.Password = "TESTPWD1"
	cfg.AuthToken = "tok-update-auth"

	s, err := NewServer(cfg)
	if err != nil {
		t.Fatalf("NewServer failed: %v", err)
	}

	// 1. 未认证远程调用 POST /api/version/update 应返回 401
	reqUnauth := httptest.NewRequest("POST", "/api/version/update", nil)
	reqUnauth.RemoteAddr = "192.168.1.20:54321"
	recUnauth := httptest.NewRecorder()
	s.handleAPIVersionUpdate(recUnauth, reqUnauth)
	if recUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("未认证远程触发升级应返回 401，实际: %d", recUnauth.Code)
	}

	// 2. 已认证远程调用 GET /api/version/update/status 应返回 200 及 idle 状态
	reqStatus := httptest.NewRequest("GET", "/api/version/update/status", nil)
	reqStatus.RemoteAddr = "192.168.1.20:54321"
	reqStatus.AddCookie(&http.Cookie{Name: "tim_session", Value: s.cfg.Get().AuthToken})
	recStatus := httptest.NewRecorder()
	s.handleAPIVersionUpdateStatus(recStatus, reqStatus)
	if recStatus.Code != http.StatusOK || !strings.Contains(recStatus.Body.String(), `"state":"idle"`) {
		t.Fatalf("已认证查询升级状态异常: %d %s", recStatus.Code, recStatus.Body.String())
	}
}






