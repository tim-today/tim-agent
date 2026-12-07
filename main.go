package main

import (
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/tim-today/tim-agent/pkg/appbundle"
	"github.com/tim-today/tim-agent/pkg/config"
	"github.com/tim-today/tim-agent/pkg/daemon"
	"github.com/tim-today/tim-agent/pkg/network"
	"github.com/tim-today/tim-agent/pkg/server"
	"github.com/tim-today/tim-agent/pkg/session"
	"github.com/tim-today/tim-agent/pkg/tray"
	"github.com/tim-today/tim-agent/pkg/updater"
)

const Version = config.AppVersion

func printBanner(port int, token, workDir, agent, password string, remoteAccess bool) {
	fmt.Println("================================================================")
	fmt.Printf("   🚀 Tim-Agent 在线终端服务 (%s)\n", Version)
	fmt.Println("   兼容 macOS (Apple Silicon & Intel) / Windows / Linux")
	fmt.Printf("   📁 绑定目录: %s\n", workDir)
	fmt.Printf("   🤖 代理软件: %s\n", agent)
	fmt.Printf("   🔑 访问密码: %s (浏览器Web访问输入一次自动保存)\n", password)
	fmt.Println("================================================================")

	ips := network.GetAvailableIPs(port)
	fmt.Println("  [可用访问地址]:")
	for _, ip := range ips {
		tag := "LAN"
		if ip.IsVPN {
			tag = "Tailscale"
		} else if ip.Interface == "lo0" || ip.IP == "127.0.0.1" {
			tag = "Local"
		}
		url := fmt.Sprintf("%s/terminal?token=%s", ip.URL, token)
		fmt.Printf("   • [%-9s] %s\n", tag, url)
	}

	fmt.Println("----------------------------------------------------------------")
	remoteTip := "仅限本机127.0.0.1访问"
	if remoteAccess {
		remoteTip = "已开启外部IP远程管理(需密码)"
	}
	fmt.Printf("  控制面板地址: http://127.0.0.1:%d/ (%s)\n", port, remoteTip)
	fmt.Println("  已常驻托盘监听与守护自愈，关闭终端窗口或断网保持永不中断")
	fmt.Println("================================================================")
}

func main() {
	// 无论以何种方式运行，首先免疫终端挂断与管道中断信号 (SIGHUP / SIGPIPE)
	// 确保在 macOS / Linux 下双击打开后关掉 Terminal 窗口时，服务依然在后台稳固运行，绝不闪退
	daemon.IgnoreHangupSignals()

	// 初始化 GUI 桌面启动环境 (自动适配 Windows 双击无黑框、补全 macOS/Linux .app/.desktop 的 PATH 环境变量与工作目录)
	appbundle.InitGUIEnvironment()
	// 清理 Windows 热更新后残留的旧版本 .old 文件
	updater.CleanupOldBinary()

	flagPort := flag.Int("port", 0, "监听端口 (默认使用配置文件或 20996)")
	flagPassword := flag.String("password", "", "访问密码 (可选)")
	flagShell := flag.String("shell", "", "Shell路径 (如 /bin/zsh, powershell.exe)")
	flagDir := flag.String("dir", "", "绑定工作目录 (默认当前目录)")
	flagAgent := flag.String("agent", "", "默认代理命令 (如 claude, codex, opcode, pi, gemini)")
	flagAutoApprove := flag.Bool("auto-approve", false, "自动确认/关闭沙箱 (Claude/Codex免手动交互确认)")
	flagRemote := flag.Bool("remote", false, "允许远程访问管理面板 (默认仅限本机127.0.0.1/localhost访问，开启需密码)")
	flagNoOpen := flag.Bool("no-open", false, "启动后不自动打开浏览器")
	flagDaemon := flag.Bool("daemon", true, "默认开启 Supervisor 进程保护模式 (非手动退出自动重启恢复)")
	flagNoDaemon := flag.Bool("no-daemon", false, "关闭 Supervisor 守护监控器 (仅单进程运行)")
	flagInstallApp := flag.Bool("install-app", false, "一键生成并安装本机桌面 GUI 应用程序 (支持鼠标直接点开)")
	flagPackMacApp := flag.String("pack-mac-app", "", "将可执行程序打包为 macOS .app 应用程序包 (指定输出 .app 路径)")
	flagPackLinuxApp := flag.String("pack-linux-app", "", "将可执行程序打包为 Linux 桌面 GUI 应用目录 (指定输出目录路径)")
	flagPackBin := flag.String("pack-bin", "", "打包 GUI 应用时指定源二进制路径 (默认使用当前可执行文件)")
	flagVersion := flag.Bool("version", false, "查看版本号")
	flag.Parse()

	if *flagVersion {
		fmt.Printf("tim-agent version %s\n", Version)
		return
	}

	if *flagPackMacApp != "" {
		srcBin := *flagPackBin
		if srcBin == "" {
			srcBin, _ = os.Executable()
		}
		if err := appbundle.PackageMacApp(srcBin, *flagPackMacApp); err != nil {
			log.Fatalf("打包 macOS .app 失败: %v", err)
		}
		fmt.Printf("✅ 已生成 macOS GUI 应用程序: %s\n", *flagPackMacApp)
		return
	}

	if *flagPackLinuxApp != "" {
		srcBin := *flagPackBin
		if srcBin == "" {
			srcBin, _ = os.Executable()
		}
		if err := appbundle.PackageLinuxBundle(srcBin, *flagPackLinuxApp); err != nil {
			log.Fatalf("打包 Linux 桌面应用失败: %v", err)
		}
		fmt.Printf("✅ 已生成 Linux GUI 应用程序包: %s\n", *flagPackLinuxApp)
		return
	}

	if *flagInstallApp {
		installedPath, err := appbundle.InstallDesktopApp()
		if err != nil {
			log.Fatalf("安装桌面 GUI 应用失败: %v", err)
		}
		fmt.Printf("✅ 已成功生成桌面 GUI 应用程序 (可直接用鼠标点开): %s\n", installedPath)
		return
	}

	// 1. 加载配置
	cfg, err := config.LoadConfig()
	if err != nil {
		log.Fatalf("加载配置失败: %v", err)
	}

	if *flagPort > 0 {
		cfg.Port = *flagPort
	}
	if *flagPassword != "" {
		cfg.Password = *flagPassword
	}
	if *flagShell != "" {
		cfg.Shell = *flagShell
	}
	if *flagDir != "" {
		cfg.WorkDir = *flagDir
	}
	if *flagAgent != "" {
		cfg.SelectedAgent = *flagAgent
	}
	if *flagAutoApprove {
		cfg.AutoApprove = true
	}
	if *flagRemote {
		cfg.RemoteAccess = true
	}

	currentCfg := cfg.Get()

	// 若本机已有实例正在运行，绝不多开、绝不覆盖进程、绝不修改端口，直接恢复并打开控制面板页面后退出
	// （热更新重启交接中的新进程跳过唤醒检测，避免误判即将退出的旧进程）
	if !daemon.IsWorkerProcess() && !daemon.IsRespawnedProcess() && appbundle.WakeExistingInstance(currentCfg.Port) {
		return
	}

	// 默认启用 Supervisor 进程保护：监控工作子进程，一旦发生非手动异常闪退立即自动重启恢复
	if *flagDaemon && !*flagNoDaemon && !daemon.IsWorkerProcess() {
		daemon.RunSupervisor()
		return
	}

	// 获取工作进程排他锁，防止任何并发多开覆盖（热更新重启交接时短暂等待旧进程释放锁）
	var workerLock *os.File
	var locked bool
	lockAttempts := 1
	if daemon.IsRespawnedProcess() {
		lockAttempts = 35 // 最多等待约 5.2 秒
	}
	for i := 0; i < lockAttempts; i++ {
		workerLock, locked = daemon.AcquireSingleInstanceLock()
		if locked {
			break
		}
		if i+1 < lockAttempts {
			time.Sleep(150 * time.Millisecond)
		}
	}
	if !locked {
		if !daemon.IsRespawnedProcess() {
			_ = tray.OpenURL("http://127.0.0.1:20997/")
		}
		return
	}
	releaseWorkerLock := func() {
		daemon.ClearInstanceInfo()
		if workerLock != nil {
			daemon.UnlockFile(workerLock)
			_ = workerLock.Close()
			workerLock = nil
		}
	}
	defer releaseWorkerLock()

	activeProj := cfg.GetActiveProject()
	initCmd := cfg.GetAgentCommand(activeProj.Agent, activeProj.AutoApprove)

	// 2. 打印控制台横幅
	printBanner(currentCfg.Port, currentCfg.AuthToken, activeProj.WorkDir, activeProj.Agent, currentCfg.Password, currentCfg.RemoteAccess)

	// 3. 预初始化当前活跃项目会话并绑定目录与拉起 Agent
	mgr := session.GetManager()
	sess, err := mgr.GetOrCreateForDir(activeProj.ID, activeProj.Name, currentCfg.Shell, activeProj.WorkDir, activeProj.Agent, initCmd, currentCfg.Language)
	if err != nil {
		log.Printf("警告: 预创建终端会话失败: %v", err)
	} else if sess != nil {
		sess.AutoApprove = activeProj.AutoApprove
	}

	// 4. 启动 HTTP & WebSocket 服务 (固定端口监听，绝不因单一错误崩溃或乱改端口)
	srv, err := server.NewServer(cfg)
	if err != nil {
		log.Fatalf("初始化 HTTP 服务失败: %v", err)
	}

	// 注册热更新完成后的平滑重启回调：优雅释放端口与文件锁后拉起新版本
	srv.SetUpgradeRestartHandler(func(targetExe string) {
		log.Printf("[TimAgent 热更新] 正在关闭旧服务以重启至新版本: %s", targetExe)
		_ = srv.Close()
		mgr.CloseAll()
		releaseWorkerLock()

		if daemon.IsWorkerProcess() {
			daemon.MarkUpgradeRestart(targetExe)
			os.Exit(0)
			return
		}
		if err := daemon.SpawnRestartProcess(targetExe, os.Args[1:]); err != nil {
			log.Printf("[TimAgent 热更新] 启动新进程失败: %v", err)
		}
		os.Exit(0)
	})

	go func() {
		defer func() {
			if r := recover(); r != nil {
				log.Printf("[TimAgent 守护] HTTP 服务协程捕获异常: %v", r)
			}
		}()
		for {
			err := srv.Start()
			if err == nil || errors.Is(err, http.ErrServerClosed) {
				return
			}
			log.Printf("[TimAgent 守护] HTTP 服务连接断开: %v，1秒后在原固定端口自动恢复监听...", err)
			time.Sleep(1 * time.Second)
		}
	}()

	// 等待本地控制面板端口就绪
	for i := 0; i < 60; i++ {
		if srv.AdminPort() > 0 && srv.PublicPort() > 0 {
			break
		}
		time.Sleep(25 * time.Millisecond)
	}

	adminPort := srv.AdminPort()
	if adminPort == 0 {
		adminPort = 20997
	}
	pubPort := srv.PublicPort()
	if pubPort == 0 {
		pubPort = currentCfg.Port
	}

	// 记录当前运行实例的 PID 与固定端口信息
	daemon.SaveInstanceInfo(adminPort, pubPort)

	// 5. 自动弹出浏览器访问本机控制面板 (仅首次启动弹出，后台异常自愈重启时不重复弹窗打扰)
	if currentCfg.AutoOpen && !*flagNoOpen && !daemon.IsRespawnedProcess() {
		go func() {
			time.Sleep(200 * time.Millisecond)
			dashURL := fmt.Sprintf("http://127.0.0.1:%d/", adminPort)
			_ = tray.OpenURL(dashURL)
		}()
	}

	// 6. 运行常驻系统托盘
	// 注册配置变更监听器：当在控制面板切换语言时，自动同步托盘菜单文案
	cfg.AddListener(func(d config.ConfigData) {
		tray.UpdateTrayLanguage(d.Language)
	})

	trayCallbacks := tray.TrayCallbacks{
		Port:     currentCfg.Port,
		Language: currentCfg.Language,
		OnLanguageChange: func(newLang string) {
			c := cfg.Get()
			if c.Language != newLang {
				_ = cfg.Update(c.Port, c.Password, c.Shell, c.WorkDir, c.SelectedAgent, c.Theme, newLang, c.AutoApprove, c.KeepAlive, c.AutoStart, c.RemoteAccess, nil)
				log.Printf("[TimAgent] 语言已通过托盘切换为: %s\n", newLang)
			}
		},
		OnOpenGUI: func() {
			_ = tray.OpenURL(fmt.Sprintf("http://127.0.0.1:%d/", srv.AdminPort()))
		},
		OnOpenTerm: func() {
			termURL := fmt.Sprintf("http://127.0.0.1:%d/terminal?token=%s", currentCfg.Port, currentCfg.AuthToken)
			_ = tray.OpenURL(termURL)
		},
		OnRestartPty: func() {
			c := cfg.Get()
			proj := cfg.GetActiveProject()
			agentCmd := cfg.GetAgentCommand(proj.Agent, proj.AutoApprove)
			s, err := mgr.Restart(proj.ID, proj.Name, c.Shell, proj.WorkDir, proj.Agent, agentCmd, c.Language)
			if err == nil && s != nil {
				s.AutoApprove = proj.AutoApprove
			}
			log.Printf("[TimAgent] 终端项目会话 [%s] 已重启\n", proj.Name)
		},
		OnExit: func() {
			log.Println("[TimAgent] 收到用户手动退出指令，正在安全关闭服务...")
			daemon.MarkIntentionalExit()
			_ = srv.Close()
			mgr.CloseAll()
			os.Exit(0)
		},
	}

	tray.RunTray(trayCallbacks)
}
