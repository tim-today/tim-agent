// Tim-Agent 手机定制终端交互逻辑
(function () {
  'use strict';

  // 解析 URL 参数
  const urlParams = new URLSearchParams(window.location.search);
  let currentSessionId = urlParams.get('session') || 'default';
  let currentProjectName = '';
  const token = urlParams.get('token') || '';

  // 状态与 DOM 元素
  const statusDot = document.getElementById('statusDot');
  const sessionTitle = document.getElementById('sessionTitle');
  const terminalEl = document.getElementById('terminal');
  const mobileKeyboard = document.getElementById('mobileKeyboard');
  const btnCtrlPicker = document.getElementById('btnCtrlPicker');
  const ctrlModal = document.getElementById('ctrlModal');
  const btnCloseCtrlModal = document.getElementById('btnCloseCtrlModal');
  const ctrlAlphaGrid = document.getElementById('ctrlAlphaGrid');
  const btnNumPicker = document.getElementById('btnNumPicker');
  const numModal = document.getElementById('numModal');
  const btnCloseNumModal = document.getElementById('btnCloseNumModal');
  const keyAlt = document.getElementById('keyAlt');
  const commandRow = document.getElementById('commandRow');

  const TERM_I18N = {
    en: {
      term_page_title: "Tim-Agent Terminal",
      term_session_title: "Terminal",
      btn_switch_agent_title: "Switch Agent",
      btn_redraw_title: "Redraw Screen",
      btn_theme_title: "Themes",
      btn_input_title: "Prompt / Text Input Helper",
      btn_zoom_out_title: "Zoom Out",
      btn_zoom_in_title: "Zoom In",
      btn_keyboard_title: "Toggle Keyboard",
      btn_dashboard_title: "Control Center",
      btn_ctrl_picker_title: "Click to select Ctrl+ combination",
      key_backspace_title: "Backspace",
      key_enter_title: "Enter",
      btn_add_cmd: "+ Custom",
      modal_prompt_title: "Prompt / Input Helper",
      btn_paste_clipboard: "📋 Paste Clipboard",
      btn_clear_helper: "Clear",
      btn_send_enter: "Send & Execute (Enter)",
      btn_send_only: "Send Only",
      modal_add_cmd_title: "Add Custom Command",
      label_cmd_name: "Button Name:",
      label_cmd_text: "Command:",
      label_cmd_enter: "Auto Enter",
      btn_cancel: "Cancel",
      btn_save_cmd: "Save",
      modal_agent_title: "Select CLI Agent Preset",
      modal_agent_tip: "Switching will restart session and launch selected Agent in bound workdir",
      label_auto_approve: "⚡ Auto-Approve / Bypass Sandbox",
      modal_ctrl_title: "⌨️ Ctrl+ Shortcuts",
      modal_ctrl_tip: "Click to send shortcut immediately and close modal:",
      ctrl_c_desc: "Interrupt",
      ctrl_d_desc: "EOF / Exit",
      ctrl_z_desc: "Suspend",
      ctrl_l_desc: "Redraw",
      ctrl_r_desc: "Search",
      ctrl_a_desc: "Line Start",
      ctrl_e_desc: "Line End",
      ctrl_u_desc: "Delete Line",
      ctrl_alpha_title: "Other Letters (Ctrl + A~Z):",
      modal_theme_title: "🎨 Terminal Theme",
      modal_theme_tip: "Select comfortable theme for mobile and dark coding:",
      status_online: "Online",
      status_connecting: "Reconnecting...",
      status_offline: "Offline",
      btn_install_pwa: "📲 Install as App (PWA)",
      pwa_ios_tip: "iOS Install: Tap Safari Share button ⎋ at bottom, then choose 'Add to Home Screen'!",
      pwa_installed_tip: "Open browser menu and select 'Install App' or 'Add to Home Screen'.",
      btn_top_deploy: "🚀 Deploy ▾",
      modal_project_switch_title: "📂 Switch Project Session",
      modal_project_switch_tip: "Click to switch project immediately; previous sessions stay running in the background:",
      btn_project_more: "⋯ More (Manage / Import Projects)",
      card_projects_title: "📂 Project Management (Multi-Session)",
      btn_import_projects: "📥 Import CLI Projects",
      btn_add_project: "+ Add Project",
      modal_proj_add_title: "📂 Add New Project",
      modal_proj_edit_title: "✏️ Edit Project",
      tab_basic_info: "📂 Basic Info",
      tab_deploy_cfg: "🚀 Deploy Config (Multi-App/Env)",
      btn_add_deploy_app: "+ Add Deploy App",
      label_proj_name: "Project Name:",
      label_proj_workdir: "Working Directory (WorkDir):",
      hint_proj_workdir: "⚠️ Each project must use a unique directory; the same directory cannot be shared across projects.",
      label_proj_agent: "CLI Agent Preset:",
      label_proj_auto_approve: "⚡ Auto-Approve / Bypass Sandbox",
      label_proj_set_active: "Set as current active project (default for remote connection)",
      btn_save_project: "Save Project",
      modal_import_title: "📥 Import Local CLI Projects",
      modal_import_tip: "Projects discovered from local Claude Code, Codex CLI, and Gemini CLI histories. Existing directories will be safely merged without overwriting your Deploy configs.",
      import_select_all: "Select All",
      btn_refresh: "Refresh",
      btn_confirm_import: "📥 Import & Merge Selected",
      import_scanning: "⏳ Scanning local CLI histories...",
      import_empty: "No local CLI project directories found.",
      import_badge_new: "✨ New",
      import_badge_merge: "🔗 Exists (Merge)",
      import_err_none: "Please select at least one project to import.",
      import_done_tpl: "✅ Imported: {added} added, {merged} merged!",
      dup_workdir_err: "Working directory already belongs to project: ",
      net_error: "Network error",
      confirm_del_proj: "Delete project ",
      btn_switch_open: "🚀 Switch",
      btn_set_active: "▶️ Activate",
      btn_restart_proj: "🔄 Restart",
      btn_edit_proj: "✏️ Edit",
      btn_del_proj: "🗑️ Delete",
      badge_active_recent: "⭐ Recent Active",
      badge_standby: "Standby",
      status_running_badge: "Running",
      modal_deploy_select_title: "🚀 Select Deploy App & Environment",
      btn_generic_deploy: "Send Generic Deploy Prompt",
      modal_num_title: "🔢 Number Picker (0-9)",
      modal_num_tip: "Tap to send digit to terminal immediately:",
      modal_about_title: "ℹ️ About Tim-Agent",
      about_desc: "Native GUI Terminal Agent & Mobile Vibe Coding Hub",
      about_status: "Daemon Status:",
      about_status_active: "Active",
      about_uptime: "Uptime:",
      btn_check_update: "Check Updates",
      scroll_bottom_label: "Bottom",
      vibe_attach_text: "📎 Attach",
      vibe_attach_title: "Upload Images / Office Documents to Terminal",
      modal_attach_title: "📎 Upload Images / Documents",
      modal_attach_tip: "Files will be securely saved to PC temporary storage, and absolute paths with prompt will be injected into terminal:",
      attach_dropzone_title: "Click or drop local images or documents (Multiple)",
      attach_dropzone_hint: "Supports screenshots, photos, PDF, Excel, Word, PPT (Code/Zip/Video not allowed)",
      attach_prompt_label: "Instructions / Prompt",
      attach_required_tag: "* Required",
      attach_prompt_placeholder: "e.g.: Please examine the error in screenshot and provide fix...",
      attach_prompt_error: "⚠️ Prompt cannot be empty. Please enter instructions for the files.",
      btn_add_more_files: "+ Add More Files",
      btn_clear: "Clear",
      btn_send_terminal: "🚀 Send to Terminal",
      attach_click_toggle: "Click to expand / collapse full path",
      attach_click_expand: "Click to expand",
      attach_click_collapse: "Click to collapse",
      attach_btn_delete_file: "Delete file",
      attach_uploading_title: "Securely uploading files to PC temporary directory...",
      attach_uploading_hint: "Please wait a moment",
      attach_btn_uploading: "⏳ Uploading...",
      attach_err_no_files: "Please select at least one local image or office document to upload.",
      attach_err_format: '⚠️ Unsupported file: "{name}". Only images and office docs (PDF, Word, Excel, PPT, TXT) are allowed. Code, zip archives, and videos are not supported.',
      attach_err_upload_failed: "⚠️ Failed to upload file: ",
      attach_prompt_prefix: "Please read file: ",
      btn_view_mode_title: "Switch Chat / Terminal Mode",
      mode_chat: "Chat",
      mode_term: "Term",
      approval_title: "⚠️ Action Confirmation Required",
      btn_approve_allow: "✅ Allow (y)",
      btn_approve_deny: "❌ Reject (n)",
      btn_approve_stop: "⎋ ESC",
      chat_empty_hint: "No structured events yet. Start a prompt below or switch to Terminal view anytime.",
      chat_input_placeholder: "Send prompt to Agent (Enter to send)...",
      chat_btn_send: "➤",
      chat_load_more: "⬆ Load earlier messages",
      state_thinking: "Thinking...",
      state_tool_running: "Running tool...",
      state_waiting_approval: "Waiting for confirmation",
      vibes: {
        fix: { text: '⚡ Fix', prompt: 'Fix the error above and verify', title: 'Fix error' },
        continue: { text: '▶️ Continue', prompt: 'Continue', title: 'Continue execution' },
        build: { text: '🛠️ Build', prompt: 'Build and compile the current project and report results', title: 'Compile & Build' },
        deploy: { text: '🚀 Deploy', prompt: 'Deploy the current project and check running status', title: 'Deploy project' },
        test: { text: '🧪 Test', prompt: 'Run tests and report results', title: 'Run tests' },
        commit: { text: '📝 Commit', prompt: 'Commit current changes with a concise commit message', title: 'Git Commit' }
      }
    },
    ja: {
      term_page_title: "Tim-Agent 端末",
      term_session_title: "端末",
      btn_switch_agent_title: "Agent切り替え",
      btn_redraw_title: "画面再描画",
      btn_theme_title: "配色テーマ",
      btn_input_title: "テキスト入力ヘルパー",
      btn_zoom_out_title: "縮小",
      btn_zoom_in_title: "拡大",
      btn_keyboard_title: "キーボード表示切替",
      btn_dashboard_title: "コントロールセンター",
      btn_ctrl_picker_title: "Ctrl+キーを選択",
      key_backspace_title: "削除",
      key_enter_title: "実行/改行",
      btn_add_cmd: "+ カスタム",
      modal_prompt_title: "テキスト入力ヘルパー",
      btn_paste_clipboard: "📋 クリップボード貼付",
      btn_clear_helper: "クリア",
      btn_send_enter: "送信して実行 (Enter)",
      btn_send_only: "送信のみ",
      modal_add_cmd_title: "カスタムコマンド追加",
      label_cmd_name: "ボタン名:",
      label_cmd_text: "コマンド:",
      label_cmd_enter: "自動Enter",
      btn_cancel: "キャンセル",
      btn_save_cmd: "保存",
      modal_agent_title: "CLI Agent 選択",
      modal_agent_tip: "選択したAgentをワークスペースで再起動します",
      label_auto_approve: "⚡ 自動承認 (サンドボックス解除)",
      modal_ctrl_title: "⌨️ Ctrl+ ショートカット",
      modal_ctrl_tip: "タップして制御コードを送信:",
      ctrl_c_desc: "中断",
      ctrl_d_desc: "終了/EOF",
      ctrl_z_desc: "一時停止",
      ctrl_l_desc: "画面クリア",
      ctrl_r_desc: "履歴検索",
      ctrl_a_desc: "行頭移動",
      ctrl_e_desc: "行末移動",
      ctrl_u_desc: "行削除",
      ctrl_alpha_title: "アルファベット (Ctrl + A~Z):",
      modal_theme_title: "🎨 端末テーマ",
      modal_theme_tip: "快適なテーマを選択してください:",
      status_online: "オンライン",
      status_connecting: "再接続中...",
      status_offline: "オフライン",
      btn_install_pwa: "📲 ホーム画面に追加 (PWA)",
      pwa_ios_tip: "iOS インストール: Safari 画面下の共有ボタン ⎋ をタップし、「ホーム画面に追加」を選択してください。",
      pwa_installed_tip: "ブラウザのメニューから「アプリをインストール」または「ホーム画面に追加」を選択してください。",
      btn_top_deploy: "🚀 デプロイ ▾",
      modal_project_switch_title: "📂 プロジェクト切替",
      modal_project_switch_tip: "タップで即座にプロジェクトを切り替えます（元のセッションはバックグラウンドで継続）:",
      btn_project_more: "⋯ その他（プロジェクト管理・インポート）",
      card_projects_title: "📂 プロジェクト管理 (マルチセッション)",
      btn_import_projects: "📥 CLIプロジェクトをインポート",
      btn_add_project: "+ プロジェクト追加",
      modal_proj_add_title: "📂 新規プロジェクト追加",
      modal_proj_edit_title: "✏️ プロジェクト編集",
      tab_basic_info: "📂 基本情報",
      tab_deploy_cfg: "🚀 デプロイ設定 (複数アプリ/環境)",
      btn_add_deploy_app: "+ アプリ追加",
      label_proj_name: "プロジェクト名:",
      label_proj_workdir: "作業ディレクトリ (WorkDir):",
      hint_proj_workdir: "⚠️ 各プロジェクトは固有のディレクトリが必要です。同じディレクトリを共有できません。",
      label_proj_agent: "CLI Agent プリセット:",
      label_proj_auto_approve: "⚡ 自動承認 / サンドボックスバイパス",
      label_proj_set_active: "現在のアクティブプロジェクトに設定（リモート接続時のデフォルト）",
      btn_save_project: "保存",
      modal_import_title: "📥 ローカルCLIプロジェクトをインポート",
      modal_import_tip: "ローカルの Claude Code、Codex CLI、Gemini CLI の履歴から検出されました。既存ディレクトリは Deploy 設定を上書きせず安全にマージされます。",
      import_select_all: "すべて選択",
      btn_refresh: "更新",
      btn_confirm_import: "📥 選択をインポート・マージ",
      import_scanning: "⏳ ローカルCLI履歴をスキャン中...",
      import_empty: "ローカルCLIプロジェクトが見つかりませんでした。",
      import_badge_new: "✨ 新規",
      import_badge_merge: "🔗 既存 (マージ)",
      import_err_none: "インポートするプロジェクトを1つ以上選択してください。",
      import_done_tpl: "✅ インポート完了: {added} 件追加、{merged} 件マージ！",
      dup_workdir_err: "作業ディレクトリは既に別のプロジェクトで使用されています: ",
      net_error: "ネットワークエラー",
      confirm_del_proj: "プロジェクトを削除しますか ",
      btn_switch_open: "🚀 切替",
      btn_set_active: "▶️ アクティブ化",
      btn_restart_proj: "🔄 再起動",
      btn_edit_proj: "✏️ 編集",
      btn_del_proj: "🗑️ 削除",
      badge_active_recent: "⭐ 最近のアクティブ",
      badge_standby: "待機中",
      status_running_badge: "実行中",
      modal_deploy_select_title: "🚀 デプロイ先アプリ＆環境を選択",
      btn_generic_deploy: "汎用デプロイ指示を送信",
      modal_num_title: "🔢 数字選択 (0-9)",
      modal_num_tip: "タップして数字を送信:",
      modal_about_title: "ℹ️ Tim-Agent について",
      about_desc: "Native GUI Terminal Agent & Mobile Vibe Coding Hub",
      about_status: "稼働状態:",
      about_status_active: "正常稼働中 (Active)",
      about_uptime: "稼働時間:",
      btn_check_update: "更新を確認",
      scroll_bottom_label: "最新へ",
      vibe_attach_text: "📎 添付",
      vibe_attach_title: "画像・オフィス文書を端末に送信",
      modal_attach_title: "📎 画像 / ドキュメント添付・送信",
      modal_attach_tip: "ファイルはPCの一時ディレクトリに安全にアップロードされ、絶対パスとプロンプトが端末に入力されます:",
      attach_dropzone_title: "画像またはオフィス文書を選択 (複数選択可)",
      attach_dropzone_hint: "スクリーンショット、画像、PDF、Excel、Word、PPTに対応 (コード/ZIP/動画は非対応)",
      attach_prompt_label: "ファイル説明 / 質問プロンプト",
      attach_required_tag: "* 必須",
      attach_prompt_placeholder: "例：スクリーンショットのエラーを確認して修正案を提示してください...",
      attach_prompt_error: "⚠️ プロンプトを入力してください。ファイルに関する説明や指示が必要です。",
      btn_add_more_files: "+ ファイルを追加",
      btn_clear: "クリア",
      btn_send_terminal: "🚀 端末に送信",
      attach_click_toggle: "クリックしてフルパスを展開/折りたたむ",
      attach_click_expand: "クリックして展開",
      attach_click_collapse: "クリックして折りたたむ",
      attach_btn_delete_file: "ファイルを削除",
      attach_uploading_title: "PCの一時ディレクトリへ安全にアップロード中...",
      attach_uploading_hint: "しばらくお待ちください",
      attach_btn_uploading: "⏳ アップロード中...",
      attach_err_no_files: "画像またはオフィス文書を1つ以上選択してください。",
      attach_err_format: '⚠️ サポートされていないファイル形式です: "{name}"。画像およびオフィス文書(PDF/Word/Excel/PPT/TXT)のみ対応しています。コード、ZIP、動画などはアップロードできません。',
      attach_err_upload_failed: "⚠️ アップロードに失敗しました: ",
      attach_prompt_prefix: "次のファイルを読み込んでください: ",
      btn_view_mode_title: "チャット / 端末モード切替",
      mode_chat: "Chat",
      mode_term: "Term",
      approval_title: "⚠️ 実行確認が必要です",
      btn_approve_allow: "✅ 許可 (y)",
      btn_approve_deny: "❌ 拒否 (n)",
      btn_approve_stop: "⎋ 中断",
      chat_empty_hint: "イベントがまだありません。下からプロンプトを送信するか、いつでも端末表示に切り替えられます。",
      chat_input_placeholder: "Agentにプロンプトを送信 (Enterで送信)...",
      chat_btn_send: "➤",
      chat_load_more: "⬆ 過去のメッセージを読み込む",
      state_thinking: "思考中...",
      state_tool_running: "ツール実行中...",
      state_waiting_approval: "確認待ち",
      vibes: {
        fix: { text: '⚡ 修正', prompt: 'エラーを修正してテストしてください', title: 'エラー修正' },
        continue: { text: '▶️ 続行', prompt: '続行してください', title: '続行' },
        build: { text: '🛠️ ビルド', prompt: 'プロジェクトをビルドして結果を報告してください', title: 'ビルド' },
        deploy: { text: '🚀 デプロイ', prompt: 'プロジェクトをデプロイして稼働確認してください', title: 'デプロイ' },
        test: { text: '🧪 テスト', prompt: 'テストを実行して結果を報告してください', title: 'テスト実行' },
        commit: { text: '📝 コミット', prompt: 'コミットメッセージを作成してコミットしてください', title: 'コミット' }
      }
    },
    ko: {
      term_page_title: "Tim-Agent 터미널",
      term_session_title: "터미널",
      btn_switch_agent_title: "Agent 전환",
      btn_redraw_title: "화면 다시 그리기",
      btn_theme_title: "테마 설정",
      btn_input_title: "프롬프트 입력 도우미",
      btn_zoom_out_title: "글꼴 축소",
      btn_zoom_in_title: "글꼴 확대",
      btn_keyboard_title: "키보드 토글",
      btn_dashboard_title: "제어 센터",
      btn_ctrl_picker_title: "Ctrl+ 단축키 선택",
      key_backspace_title: "지우기",
      key_enter_title: "실행/줄바꿈",
      btn_add_cmd: "+ 사용자 정의",
      modal_prompt_title: "프롬프트 입력 도우미",
      btn_paste_clipboard: "📋 클립보드 붙여넣기",
      btn_clear_helper: "지우기",
      btn_send_enter: "전송 및 실행 (Enter)",
      btn_send_only: "전송만",
      modal_add_cmd_title: "사용자 명령 추가",
      label_cmd_name: "버튼 이름:",
      label_cmd_text: "실행 명령:",
      label_cmd_enter: "자동 Enter",
      btn_cancel: "취소",
      btn_save_cmd: "저장",
      modal_agent_title: "CLI Agent 선택",
      modal_agent_tip: "선택한 Agent로 세션을 재시작합니다",
      label_auto_approve: "⚡ 자동 확인 (샌드박스 비활성화)",
      modal_ctrl_title: "⌨️ Ctrl+ 단축키",
      modal_ctrl_tip: "단축키를 눌러 즉시 전송:",
      ctrl_c_desc: "중단",
      ctrl_d_desc: "종료/EOF",
      ctrl_z_desc: "일시정지",
      ctrl_l_desc: "화면 지우기",
      ctrl_r_desc: "검색",
      ctrl_a_desc: "줄 처음",
      ctrl_e_desc: "줄 끝",
      ctrl_u_desc: "줄 전체 삭제",
      ctrl_alpha_title: "기타 문자 (Ctrl + A~Z):",
      modal_theme_title: "🎨 터미널 테마",
      modal_theme_tip: "편안한 테마를 선택하세요:",
      status_online: "온라인",
      status_connecting: "재연결 중...",
      status_offline: "오프라인",
      btn_install_pwa: "📲 앱으로 설치 (PWA)",
      pwa_ios_tip: "iOS 설치: Safari 하단 공유 버튼 ⎋ 을 누른 후 '홈 화면에 추가'를 선택하세요.",
      pwa_installed_tip: "브라우저 메뉴에서 '앱 설치' 또는 '홈 화면에 추가'를 선택하여 설치할 수 있습니다.",
      btn_top_deploy: "🚀 배포 ▾",
      modal_project_switch_title: "📂 프로젝트 세션 전환",
      modal_project_switch_tip: "클릭 시 즉시 전환되며 기존 세션은 백그라운드에서 계속 유지됩니다:",
      btn_project_more: "⋯ 더보기 (프로젝트 관리 / 가져오기)",
      card_projects_title: "📂 프로젝트 관리 (다중 세션)",
      btn_import_projects: "📥 CLI 프로젝트 가져오기",
      btn_add_project: "+ 프로젝트 추가",
      modal_proj_add_title: "📂 새 프로젝트 추가",
      modal_proj_edit_title: "✏️ 프로젝트 편집",
      tab_basic_info: "📂 기본 정보",
      tab_deploy_cfg: "🚀 배포 설정 (다중 앱/환경)",
      btn_add_deploy_app: "+ 배포 앱 추가",
      label_proj_name: "프로젝트 이름:",
      label_proj_workdir: "작업 디렉토리 (WorkDir):",
      hint_proj_workdir: "⚠️ 각 프로젝트는 고유한 디렉토리를 사용해야 합니다.",
      label_proj_agent: "CLI Agent 프리셋:",
      label_proj_auto_approve: "⚡ 자동 승인 / 샌드박스 우회",
      label_proj_set_active: "현재 활성 프로젝트로 설정 (원격 접속 시 기본값)",
      btn_save_project: "저장",
      modal_import_title: "📥 로컬 CLI 프로젝트 가져오기",
      modal_import_tip: "로컬 Claude Code, Codex CLI, Gemini CLI 기록에서 발견된 프로젝트입니다. 기존 디렉토리는 Deploy 설정을 덮어쓰지 않고 안전하게 병합됩니다.",
      import_select_all: "전체 선택",
      btn_refresh: "새로고침",
      btn_confirm_import: "📥 선택 항목 가져오기 및 병합",
      import_scanning: "⏳ 로컬 CLI 기록 스캔 중...",
      import_empty: "로컬 CLI 프로젝트 디렉토리를 찾지 못했습니다.",
      import_badge_new: "✨ 신규",
      import_badge_merge: "🔗 기존 (병합)",
      import_err_none: "가져올 프로젝트를 하나 이상 선택하세요.",
      import_done_tpl: "✅ 가져오기 완료: {added}개 추가, {merged}개 병합!",
      dup_workdir_err: "작업 디렉토리가 이미 다른 프로젝트에 속해 있습니다: ",
      net_error: "네트워크 오류",
      confirm_del_proj: "프로젝트를 삭제하시겠습니까 ",
      btn_switch_open: "🚀 전환",
      btn_set_active: "▶️ 활성화",
      btn_restart_proj: "🔄 재시작",
      btn_edit_proj: "✏️ 편집",
      btn_del_proj: "🗑️ 삭제",
      badge_active_recent: "⭐ 최근 활성",
      badge_standby: "대기 중",
      status_running_badge: "실행 중",
      modal_deploy_select_title: "🚀 배포 앱 및 환경 선택",
      btn_generic_deploy: "일반 배포 프롬프트 전송",
      modal_num_title: "🔢 숫자 선택 (0-9)",
      modal_num_tip: "클릭하여 숫자를 즉시 전송:",
      modal_about_title: "ℹ️ Tim-Agent 정보",
      about_desc: "Native GUI Terminal Agent & Mobile Vibe Coding Hub",
      about_status: "데몬 상태:",
      about_status_active: "정상 실행 중 (Active)",
      about_uptime: "가동 시간:",
      btn_check_update: "업데이트 확인",
      scroll_bottom_label: "맨 아래로",
      vibe_attach_text: "📎 첨부",
      vibe_attach_title: "이미지 및 문서 터미널로 전송",
      modal_attach_title: "📎 이미지 / 문서 파일 첨부 및 전송",
      modal_attach_tip: "파일이 PC 임시 디렉터리로 안전하게 업로드되고 절대 경로와 프롬프트가 터미널로 입력됩니다:",
      attach_dropzone_title: "이미지 또는 문서 파일 선택 (다중 선택 가능)",
      attach_dropzone_hint: "스크린샷, 이미지, PDF, Excel, Word, PPT 지원 (코드/압축파일/동영상 미지원)",
      attach_prompt_label: "파일 설명 / 질문 프롬프트",
      attach_required_tag: "* 필수",
      attach_prompt_placeholder: "예: 첨부된 스크린샷 오류를 분석하고 해결 방법을 제시해 주세요...",
      attach_prompt_error: "⚠️ 프롬프트를 입력해 주세요. 파일에 대한 설명이나 지시가 필요합니다.",
      btn_add_more_files: "+ 파일 계속 추가",
      btn_clear: "비우기",
      btn_send_terminal: "🚀 터미널로 전송",
      attach_click_toggle: "클릭하여 전체 경로 펼치기/접기",
      attach_click_expand: "클릭하여 펼치기",
      attach_click_collapse: "클릭하여 접기",
      attach_btn_delete_file: "파일 삭제",
      attach_uploading_title: "PC 임시 디렉터리로 안전하게 업로드 중...",
      attach_uploading_hint: "잠시만 기다려 주세요",
      attach_btn_uploading: "⏳ 업로드 중...",
      attach_err_no_files: "업로드할 이미지나 문서 파일을 하나 이상 선택하세요.",
      attach_err_format: '⚠️ 지원되지 않는 파일 형식입니다: "{name}". 이미지 및 오피스 문서(PDF/Word/Excel/PPT/TXT)만 지원되며, 코드, 압축파일, 동영상 등은 지원되지 않습니다.',
      attach_err_upload_failed: "⚠️ 파일 업로드 실패: ",
      attach_prompt_prefix: "다음 파일을 읽어주세요: ",
      btn_view_mode_title: "채팅 / 터미널 모드 전환",
      mode_chat: "Chat",
      mode_term: "Term",
      approval_title: "⚠️ 작업 확인이 필요합니다",
      btn_approve_allow: "✅ 허용 (y)",
      btn_approve_deny: "❌ 거부 (n)",
      btn_approve_stop: "⎋ 중단",
      chat_empty_hint: "아직 구조화된 이벤트가 없습니다. 아래에서 프롬프트를 보내거나 언제든 터미널 보기로 전환할 수 있습니다.",
      chat_input_placeholder: "Agent에게 프롬프트 전송 (Enter로 전송)...",
      chat_btn_send: "➤",
      chat_load_more: "⬆ 이전 메시지 불러오기",
      state_thinking: "생각 중...",
      state_tool_running: "도구 실행 중...",
      state_waiting_approval: "확인 대기 중",
      vibes: {
        fix: { text: '⚡ 수정', prompt: '오류를 수정하고 자체 테스트를 수행하세요', title: '오류 수정' },
        continue: { text: '▶️ 계속', prompt: '계속 실행하세요', title: '계속' },
        build: { text: '🛠️ 빌드', prompt: '프로젝트를 빌드하고 결과를 보고하세요', title: '빌드' },
        deploy: { text: '🚀 배포', prompt: '프로젝트를 배포하고 실행 상태를 확인하세요', title: '배포' },
        test: { text: '🧪 테스트', prompt: '테스트를 실행하고 결과를 보고하세요', title: '테스트' },
        commit: { text: '📝 커밋', prompt: '간결한 커밋 메시지로 커밋하세요', title: '커밋' }
      }
    },
    de: {
      term_page_title: "Tim-Agent Terminal",
      term_session_title: "Terminal",
      btn_switch_agent_title: "Agent wechseln",
      btn_redraw_title: "Bildschirm neu zeichnen",
      btn_theme_title: "Farbschemata",
      btn_input_title: "Eingabe-Assistent",
      btn_zoom_out_title: "Schrift verkleinern",
      btn_zoom_in_title: "Schrift vergrößern",
      btn_keyboard_title: "Tastatur ein-/ausblenden",
      btn_dashboard_title: "Kontrollzentrum",
      btn_ctrl_picker_title: "Ctrl+ Tastenkombination wählen",
      key_backspace_title: "Rücktaste",
      key_enter_title: "Eingabe",
      btn_add_cmd: "+ Benutzerdefiniert",
      modal_prompt_title: "Prompt / Eingabe-Assistent",
      btn_paste_clipboard: "📋 Einfügen",
      btn_clear_helper: "Leeren",
      btn_send_enter: "Senden & Ausführen (Enter)",
      btn_send_only: "Nur senden",
      modal_add_cmd_title: "Befehl hinzufügen",
      label_cmd_name: "Schaltflächenname:",
      label_cmd_text: "Befehl:",
      label_cmd_enter: "Auto-Enter",
      btn_cancel: "Abbrechen",
      btn_save_cmd: "Speichern",
      modal_agent_title: "CLI Agent auswählen",
      modal_agent_tip: "Startet die Sitzung neu mit gewähltem Agent",
      label_auto_approve: "⚡ Automatische Bestätigung",
      modal_ctrl_title: "⌨️ Ctrl+ Tastenkombinationen",
      modal_ctrl_tip: "Kombination direkt senden:",
      ctrl_c_desc: "Abbrechen",
      ctrl_d_desc: "Beenden/EOF",
      ctrl_z_desc: "Anhalten",
      ctrl_l_desc: "Neu zeichnen",
      ctrl_r_desc: "Suchen",
      ctrl_a_desc: "Zeilenanfang",
      ctrl_e_desc: "Zeilenende",
      ctrl_u_desc: "Zeile löschen",
      ctrl_alpha_title: "Buchstaben (Ctrl + A~Z):",
      modal_theme_title: "🎨 Terminal-Farbschema",
      modal_theme_tip: "Farbschema auswählen:",
      status_online: "Online",
      status_connecting: "Verbinde neu...",
      status_offline: "Offline",
      btn_install_pwa: "📲 Als App installieren (PWA)",
      pwa_ios_tip: "iOS-Installation: Tippen Sie in Safari unten auf Teilen ⎋ und wählen Sie 'Zum Home-Bildschirm'.",
      pwa_installed_tip: "Öffnen Sie das Browsermenü und wählen Sie 'App installieren' oder 'Zum Startbildschirm hinzufügen'.",
      btn_top_deploy: "🚀 Deploy ▾",
      modal_project_switch_title: "📂 Projektsitzung wechseln",
      modal_project_switch_tip: "Klicken zum sofortigen Wechsel; bisherige Sitzungen laufen im Hintergrund weiter:",
      btn_project_more: "⋯ Mehr (Projekte verwalten / importieren)",
      card_projects_title: "📂 Projektverwaltung (Multi-Session)",
      btn_import_projects: "📥 CLI-Projekte importieren",
      btn_add_project: "+ Projekt hinzufügen",
      modal_proj_add_title: "📂 Neues Projekt hinzufügen",
      modal_proj_edit_title: "✏️ Projekt bearbeiten",
      tab_basic_info: "📂 Basisdaten",
      tab_deploy_cfg: "🚀 Deploy-Konfig (Multi-App/Env)",
      btn_add_deploy_app: "+ Deploy-App hinzufügen",
      label_proj_name: "Projektname:",
      label_proj_workdir: "Arbeitsverzeichnis (WorkDir):",
      hint_proj_workdir: "⚠️ Jedes Projekt benötigt ein eigenes Verzeichnis.",
      label_proj_agent: "CLI Agent Preset:",
      label_proj_auto_approve: "⚡ Auto-Approve / Sandbox umgehen",
      label_proj_set_active: "Als aktuelles aktives Projekt festlegen",
      btn_save_project: "Projekt speichern",
      modal_import_title: "📥 Lokale CLI-Projekte importieren",
      modal_import_tip: "Gefunden in lokalen Claude Code-, Codex CLI- und Gemini CLI-Verläufen. Vorhandene Verzeichnisse werden sicher zusammengeführt, ohne Deploy-Konfigs zu überschreiben.",
      import_select_all: "Alle auswählen",
      btn_refresh: "Aktualisieren",
      btn_confirm_import: "📥 Ausgewählte importieren & zusammenführen",
      import_scanning: "⏳ Durchsuche lokale CLI-Verläufe...",
      import_empty: "Keine lokalen CLI-Projektverzeichnisse gefunden.",
      import_badge_new: "✨ Neu",
      import_badge_merge: "🔗 Vorhanden (Zusammenführen)",
      import_err_none: "Bitte wählen Sie mindestens ein Projekt zum Importieren aus.",
      import_done_tpl: "✅ Importiert: {added} hinzugefügt, {merged} zusammengeführt!",
      dup_workdir_err: "Arbeitsverzeichnis gehört bereits zu Projekt: ",
      net_error: "Netzwerkfehler",
      confirm_del_proj: "Projekt löschen ",
      btn_switch_open: "🚀 Wechseln",
      btn_set_active: "▶️ Aktivieren",
      btn_restart_proj: "🔄 Neustarten",
      btn_edit_proj: "✏️ Bearbeiten",
      btn_del_proj: "🗑️ Löschen",
      badge_active_recent: "⭐ Zuletzt aktiv",
      badge_standby: "Bereit",
      status_running_badge: "Läuft",
      modal_deploy_select_title: "🚀 Deploy-App & Umgebung wählen",
      btn_generic_deploy: "Allgemeinen Deploy-Prompt senden",
      modal_num_title: "🔢 Ziffernauswahl (0-9)",
      modal_num_tip: "Tippen, um Ziffer direkt zu senden:",
      modal_about_title: "ℹ️ Über Tim-Agent",
      about_desc: "Native GUI Terminal Agent & Mobile Vibe Coding Hub",
      about_status: "Daemon-Status:",
      about_status_active: "Aktiv",
      about_uptime: "Laufzeit:",
      btn_check_update: "Updates prüfen",
      scroll_bottom_label: "Nach unten",
      vibe_attach_text: "📎 Anhang",
      vibe_attach_title: "Bilder / Office-Dokumente an Terminal senden",
      modal_attach_title: "📎 Bilder / Dokumente anhängen",
      modal_attach_tip: "Dateien werden sicher auf den PC hochgeladen und Pfade mit Prompt ans Terminal übergeben:",
      attach_dropzone_title: "Bilder oder Office-Dokumente auswählen (Mehrfachauswahl)",
      attach_dropzone_hint: "Unterstützt Screenshots, Bilder, PDF, Excel, Word, PPT (Code/Zip/Video nicht unterstützt)",
      attach_prompt_label: "Dateianweisungen / Prompt",
      attach_required_tag: "* Erforderlich",
      attach_prompt_placeholder: "z.B.: Bitte Fehler im Screenshot analysieren und Lösung vorschlagen...",
      attach_prompt_error: "⚠️ Prompt darf nicht leer sein. Bitte Anweisungen für die Dateien eingeben.",
      btn_add_more_files: "+ Weitere Dateien hinzufügen",
      btn_clear: "Leeren",
      btn_send_terminal: "🚀 Ans Terminal senden",
      attach_click_toggle: "Klicken, um vollständigen Pfad ein-/auszublenden",
      attach_click_expand: "Klicken zum Aufklappen",
      attach_click_collapse: "Klicken zum Zuklappen",
      attach_btn_delete_file: "Datei löschen",
      attach_uploading_title: "Lade Dateien sicher ins temporäre PC-Verzeichnis hoch...",
      attach_uploading_hint: "Bitte einen Moment warten",
      attach_btn_uploading: "⏳ Wird hochgeladen...",
      attach_err_no_files: "Bitte wählen Sie mindestens ein Bild oder Office-Dokument aus.",
      attach_err_format: '⚠️ Nicht unterstütztes Format: "{name}". Nur Bilder und Office-Dokumente (PDF, Word, Excel, PPT, TXT) sind erlaubt. Quellcode, Archive und Videos werden nicht unterstützt.',
      attach_err_upload_failed: "⚠️ Fehler beim Hochladen: ",
      attach_prompt_prefix: "Please read file: ",
      btn_view_mode_title: "Chat- / Terminal-Modus wechseln",
      mode_chat: "Chat",
      mode_term: "Term",
      approval_title: "⚠️ Bestätigung erforderlich",
      btn_approve_allow: "✅ Erlauben (y)",
      btn_approve_deny: "❌ Ablehnen (n)",
      btn_approve_stop: "⎋ Stopp",
      chat_empty_hint: "Noch keine Ereignisse. Unten Prompt senden oder jederzeit zur Terminal-Ansicht wechseln.",
      chat_input_placeholder: "Prompt an Agent senden (Enter zum Senden)...",
      chat_btn_send: "➤",
      chat_load_more: "⬆ Ältere Nachrichten laden",
      state_thinking: "Denkt nach...",
      state_tool_running: "Tool wird ausgeführt...",
      state_waiting_approval: "Warte auf Bestätigung",
      vibes: {
        fix: { text: '⚡ Reparieren', prompt: 'Fehler oben beheben und überprüfen', title: 'Fehler beheben' },
        continue: { text: '▶️ Weiter', prompt: 'Weiter ausführen', title: 'Weiter' },
        build: { text: '🛠️ Build', prompt: 'Projekt erstellen und Ergebnis melden', title: 'Projekt bauen' },
        deploy: { text: '🚀 Deploy', prompt: 'Projekt bereitstellen und Status prüfen', title: 'Bereitstellen' },
        test: { text: '🧪 Test', prompt: 'Tests ausführen und Ergebnis melden', title: 'Tests' },
        commit: { text: '📝 Commit', prompt: 'Änderungen mit kurzer Commit-Nachricht committen', title: 'Git Commit' }
      }
    }
  };

  let currentUiLang = localStorage.getItem('tim_lang') || 'en';

  function applyTerminalLanguage(lang) {
    if (!TERM_I18N[lang]) lang = 'en';
    currentUiLang = lang;
    localStorage.setItem('tim_lang', lang);
    document.documentElement.lang = lang;
    const dict = TERM_I18N[lang];

    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) {
        el.textContent = dict[key];
      }
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-placeholder');
      if (dict[key]) {
        el.setAttribute('placeholder', dict[key]);
      }
    });

    document.querySelectorAll('[data-i18n-title]').forEach(function (el) {
      const key = el.getAttribute('data-i18n-title');
      if (dict[key]) {
        el.setAttribute('title', dict[key]);
      }
    });

    if (dict.btn_add_cmd) {
      const btnAddCmd = document.getElementById('btnAddCmd');
      if (btnAddCmd) btnAddCmd.textContent = dict.btn_add_cmd;
    }

    // 适配 Vibe 按键
    if (dict.vibes) {
      document.querySelectorAll('[data-vibe-id]').forEach(function (btn) {
        const vibeId = btn.getAttribute('data-vibe-id');
        if (dict.vibes[vibeId]) {
          btn.textContent = dict.vibes[vibeId].text;
          btn.title = dict.vibes[vibeId].title;
          btn.setAttribute('data-vibe', dict.vibes[vibeId].prompt);
        }
      });
    }

    if (currentProjectName) {
      sessionTitle.textContent = currentProjectName;
    } else {
      sessionTitle.textContent = currentSessionId === 'default' ? dict.term_session_title : currentSessionId;
    }
  }

  applyTerminalLanguage(currentUiLang);

  let ctrlActive = false;
  let altActive = false;
  let fontSize = parseInt(localStorage.getItem('term_font_size') || '14', 10);

  // 内置终端配色主题方案
  const THEMES = {
    'github-dark': {
      id: 'github-dark',
      name: 'GitHub Dark',
      desc: 'Classic dark slate, crisp contrast',
      sample: ['#0d1117', '#3fb950', '#58a6ff', '#bc8cff'],
      ui: { bg: '#0d1117', header: '#161b22', border: '#30363d', btnBg: '#21262d' },
      term: {
        background: '#0d1117',
        foreground: '#c9d1d9',
        cursor: '#58a6ff',
        selectionBackground: '#3b5070',
        black: '#484f58',
        red: '#ff7b72',
        green: '#3fb950',
        yellow: '#d29922',
        blue: '#58a6ff',
        magenta: '#bc8cff',
        cyan: '#39c5cf',
        white: '#b1bac4',
        brightBlack: '#6e7681',
        brightRed: '#ffa198',
        brightGreen: '#56d364',
        brightYellow: '#e3b341',
        brightBlue: '#79c0ff',
        brightMagenta: '#d2a8ff',
        brightCyan: '#56d4dd',
        brightWhite: '#f0f6fc'
      }
    },
    'oled-black': {
      id: 'oled-black',
      name: 'OLED Pure Black',
      desc: 'True black battery saver, high contrast',
      sample: ['#000000', '#50fa7b', '#00ff66', '#bd93f9'],
      ui: { bg: '#000000', header: '#0a0a0a', border: '#222222', btnBg: '#141414' },
      term: {
        background: '#000000',
        foreground: '#f0f6fc',
        cursor: '#00ff66',
        selectionBackground: '#264f78',
        black: '#222222',
        red: '#ff5555',
        green: '#50fa7b',
        yellow: '#f1fa8c',
        blue: '#8be9fd',
        magenta: '#bd93f9',
        cyan: '#8be9fd',
        white: '#f8f8f2',
        brightBlack: '#555555',
        brightRed: '#ff6e6e',
        brightGreen: '#69ff94',
        brightYellow: '#ffffa5',
        brightBlue: '#a4ffff',
        brightMagenta: '#d6acff',
        brightCyan: '#a4ffff',
        brightWhite: '#ffffff'
      }
    },
    'dracula': {
      id: 'dracula',
      name: 'Dracula',
      desc: 'Vibrant purple & neon geek aesthetic',
      sample: ['#282a36', '#50fa7b', '#ff79c6', '#bd93f9'],
      ui: { bg: '#282a36', header: '#1e1f29', border: '#44475a', btnBg: '#343746' },
      term: {
        background: '#282a36',
        foreground: '#f8f8f2',
        cursor: '#ff79c6',
        selectionBackground: '#44475a',
        black: '#21222c',
        red: '#ff5555',
        green: '#50fa7b',
        yellow: '#f1fa8c',
        blue: '#bd93f9',
        magenta: '#ff79c6',
        cyan: '#8be9fd',
        white: '#f8f8f2',
        brightBlack: '#6272a4',
        brightRed: '#ff6e6e',
        brightGreen: '#69ff94',
        brightYellow: '#ffffa5',
        brightBlue: '#d6acff',
        brightMagenta: '#ff92df',
        brightCyan: '#a4ffff',
        brightWhite: '#ffffff'
      }
    },
    'one-dark': {
      id: 'one-dark',
      name: 'One Dark',
      desc: 'Balanced Atom editor palette',
      sample: ['#1e1e24', '#98c379', '#61afef', '#c678dd'],
      ui: { bg: '#1e1e24', header: '#18181c', border: '#2c313a', btnBg: '#282c34' },
      term: {
        background: '#1e1e24',
        foreground: '#abb2bf',
        cursor: '#528bff',
        selectionBackground: '#3e4451',
        black: '#282c34',
        red: '#e06c75',
        green: '#98c379',
        yellow: '#e5c07b',
        blue: '#61afef',
        magenta: '#c678dd',
        cyan: '#56b6c2',
        white: '#abb2bf',
        brightBlack: '#5c6370',
        brightRed: '#e88388',
        brightGreen: '#a8d485',
        brightYellow: '#eecf8b',
        brightBlue: '#7cb7ff',
        brightMagenta: '#d68beb',
        brightCyan: '#6dcdd9',
        brightWhite: '#ffffff'
      }
    },
    'monokai': {
      id: 'monokai',
      name: 'Monokai Pro',
      desc: 'Warm charcoal with vivid syntax colors',
      sample: ['#272822', '#a6e22e', '#66d9ef', '#ae81ff'],
      ui: { bg: '#272822', header: '#1e1f1c', border: '#3e3d32', btnBg: '#34352e' },
      term: {
        background: '#272822',
        foreground: '#f8f8f2',
        cursor: '#f8f8f0',
        selectionBackground: '#49483e',
        black: '#272822',
        red: '#f92672',
        green: '#a6e22e',
        yellow: '#f4bf75',
        blue: '#66d9ef',
        magenta: '#ae81ff',
        cyan: '#a1efe4',
        white: '#f8f8f2',
        brightBlack: '#75715e',
        brightRed: '#ff3b7f',
        brightGreen: '#b8ee3b',
        brightYellow: '#ffd866',
        brightBlue: '#78e8ff',
        brightMagenta: '#bf94ff',
        brightCyan: '#b4f9f0',
        brightWhite: '#ffffff'
      }
    },
    'solarized-dark': {
      id: 'solarized-dark',
      name: 'Solarized Dark',
      desc: 'Precision teal tones, easy on the eyes',
      sample: ['#002b36', '#859900', '#268bd2', '#d33682'],
      ui: { bg: '#002b36', header: '#00212b', border: '#073642', btnBg: '#073642' },
      term: {
        background: '#002b36',
        foreground: '#839496',
        cursor: '#93a1a1',
        selectionBackground: '#073642',
        black: '#073642',
        red: '#dc322f',
        green: '#859900',
        yellow: '#b58900',
        blue: '#268bd2',
        magenta: '#d33682',
        cyan: '#2aa198',
        white: '#eee8d5',
        brightBlack: '#586e75',
        brightRed: '#cb4b16',
        brightGreen: '#93a1a1',
        brightYellow: '#657b83',
        brightBlue: '#839496',
        brightMagenta: '#6c71c4',
        brightCyan: '#93a1a1',
        brightWhite: '#fdf6e3'
      }
    }
  };

  let currentThemeId = localStorage.getItem('term_theme') || 'github-dark';
  if (!THEMES[currentThemeId]) currentThemeId = 'github-dark';

  function applyTheme(themeId) {
    const themeObj = THEMES[themeId] || THEMES['github-dark'];
    currentThemeId = themeObj.id;
    localStorage.setItem('term_theme', currentThemeId);

    // 应用到 xterm
    if (term) {
      term.options.theme = themeObj.term;
    }

    // 应用到页面 CSS 变量以整体协调
    if (themeObj.ui) {
      document.documentElement.style.setProperty('--bg-color', themeObj.ui.bg);
      document.documentElement.style.setProperty('--header-bg', themeObj.ui.header);
      document.documentElement.style.setProperty('--border-color', themeObj.ui.border);
      document.documentElement.style.setProperty('--btn-bg', themeObj.ui.btnBg);
    }
  }

  // 初始化 xterm (移动端控制 scrollback 防止海量历史重排卡死)
  const isMobileViewport = window.innerWidth <= 768;
  const initialThemeObj = THEMES[currentThemeId] || THEMES['github-dark'];
  const term = new Terminal({
    cursorBlink: true,
    fontSize: fontSize,
    fontFamily: '"SF Mono", Monaco, Menlo, Consolas, "Courier New", monospace',
    theme: initialThemeObj.term,
    allowProposedApi: true,
    scrollback: isMobileViewport ? 1000 : 2500,
    scrollSensitivity: 2,
    fastScrollSensitivity: 5
  });
  applyTheme(currentThemeId);

  const fitAddon = new FitAddon.FitAddon();
  term.loadAddon(fitAddon);
  term.open(terminalEl);
  // 保持 xterm 默认可输入状态，允许在移动端弹出原生软键盘
  if (term.textarea) {
    term.textarea.removeAttribute('inputmode');
    term.textarea.setAttribute('autocapitalize', 'off');
    term.textarea.setAttribute('autocorrect', 'off');
    term.textarea.setAttribute('autocomplete', 'off');
    term.textarea.setAttribute('spellcheck', 'false');
  }
  fitAddon.fit();

  // 字体大小调节公共方法
  function updateFontSize(newSize) {
    newSize = Math.max(10, Math.min(24, newSize));
    if (newSize === fontSize) return;
    fontSize = newSize;
    term.options.fontSize = fontSize;
    scheduleResize(true, 50);
    localStorage.setItem('term_font_size', fontSize);
  }

  // 移动端快速回到底部悬浮胶囊控制
  const btnScrollBottom = document.getElementById('btnScrollBottom');
  const scrollBottomText = document.getElementById('scrollBottomText');

  function updateScrollBottomBtn() {
    if (!btnScrollBottom || !term.buffer || !term.buffer.active) return;
    const b = term.buffer.active;
    const linesAbove = b.baseY - b.viewportY;
    if (linesAbove > 1) {
      if (scrollBottomText) {
        const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
        const label = dict.scroll_bottom_label || 'Bottom';
        scrollBottomText.textContent = `${label} (${linesAbove})`;
      }
      btnScrollBottom.style.display = 'inline-flex';
    } else {
      btnScrollBottom.style.display = 'none';
    }
  }

  if (btnScrollBottom) {
    btnScrollBottom.addEventListener('click', function (e) {
      e.stopPropagation();
      e.preventDefault();
      term.scrollToBottom();
      updateScrollBottomBtn();
    });
  }

  term.onScroll(function () {
    updateScrollBottomBtn();
  });

  // 标记是否刚刚发生触摸手势滑动，防止手势松开时误触发 click 弹起软键盘
  let justScrolled = false;

  // 点击终端视口或辅助区域唤起系统输入法
  function triggerSystemKeyboard() {
    if (term.textarea) {
      term.textarea.focus();
    }
    term.focus();
  }

  // 移动端点击终端视口唤起输入法 (如果刚发生滑动手势则不弹软键盘)
  if (terminalEl) {
    terminalEl.addEventListener('click', function () {
      if (justScrolled) return;
      triggerSystemKeyboard();
    });
  }

  // 移动端触屏流畅手势滚动与惯性阻尼控制器 (双轨支持: 普通终端缓冲区 + 全屏程序/Codex CLI Alternate Buffer 鼠标滚轮原生派发)
  function setupTouchScroll() {
    const container = document.getElementById('terminalContainer') || terminalEl;
    if (!container) return;

    let startY = 0;
    let startX = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocityY = 0;
    let isScrolling = false;
    let hasMoved = false;
    let inertiaRaf = null;
    let currentTouchX = 0;
    let currentTouchY = 0;
    let accumulatedNormalDelta = 0;

    // 双指手势 Pinch 缩放字体
    let startPinchDist = 0;
    let initialPinchFontSize = fontSize;

    function stopInertia() {
      if (inertiaRaf) {
        cancelAnimationFrame(inertiaRaf);
        inertiaRaf = null;
      }
    }

    function getCellHeight() {
      try {
        const h = term._core && term._core._renderService && term._core._renderService.dimensions && term._core._renderService.dimensions.actualCellHeight;
        if (h && h > 8 && h < 60) return h;
      } catch (_) {}
      return Math.max(14, fontSize * 1.3);
    }

    // 核心：合成并向终端派发标准 WheelEvent，使得手机触摸手势在任何场景（包括 Codex CLI/vim 等全屏程序）下完全等同于 PC 鼠标滚轮
    function dispatchWheelToTerm(deltaPixels, clientX, clientY) {
      const target = term.element || (terminalEl ? terminalEl.querySelector('.xterm') : null) || terminalEl;
      if (!target) return;

      const cx = (typeof clientX === 'number' && clientX > 0) ? clientX : (window.innerWidth / 2);
      const cy = (typeof clientY === 'number' && clientY > 0) ? clientY : (window.innerHeight / 2);

      // 手指向下拉 (deltaPixels > 0) -> 向上查看历史 (PC 滚轮向上滚 deltaY < 0)
      // 手指向上推 (deltaPixels < 0) -> 向下查看最新 (PC 滚轮向下滚 deltaY > 0)
      const wheelDeltaY = -deltaPixels;

      try {
        const ev = new WheelEvent('wheel', {
          deltaY: wheelDeltaY,
          deltaX: 0,
          deltaZ: 0,
          deltaMode: WheelEvent.DOM_DELTA_PIXEL,
          clientX: cx,
          clientY: cy,
          screenX: cx,
          screenY: cy,
          bubbles: true,
          cancelable: true,
          view: window
        });
        target.dispatchEvent(ev);
      } catch (e) {
        try {
          const ev = document.createEvent('WheelEvent');
          ev.initWebKitWheelEvent(0, wheelDeltaY, window, cx, cy, cx, cy, false, false, false, false);
          target.dispatchEvent(ev);
        } catch (_) {}
      }
    }

    // 执行滚动分发（带 rAF 合帧与全屏 TUI 节流，防止高频重绘把 Codex/Claude TUI 卡死）
    let pendingScrollDy = 0;
    let pendingScrollX = 0;
    let pendingScrollY = 0;
    let scrollRafPending = false;
    let lastTuiWheelAt = 0;
    let accumulatedTuiDelta = 0;

    function flushScrollStep() {
      scrollRafPending = false;
      const dy = pendingScrollDy;
      pendingScrollDy = 0;
      if (!dy) return;

      const isAlternate = term.buffer && term.buffer.active && term.buffer.active.type === 'alternate';
      const hasMouseTracking = term.modes && term.modes.mouseTrackingMode && term.modes.mouseTrackingMode !== 'none';
      const noScrollback = term.buffer && term.buffer.active && term.buffer.active.baseY === 0;

      if (isAlternate || hasMouseTracking || noScrollback) {
        // 全屏 TUI 模式下：合并小位移，至少累计 14px 且每 32ms 最多发一次，避免高频全屏重绘卡死
        accumulatedTuiDelta += dy * 1.35;
        const now = performance.now();
        if (Math.abs(accumulatedTuiDelta) >= 14 && (now - lastTuiWheelAt) >= 32) {
          // 单次限制最大步长，避免一次跳太远同时保持顺滑
          const step = Math.max(-180, Math.min(180, accumulatedTuiDelta));
          accumulatedTuiDelta = 0;
          lastTuiWheelAt = now;
          dispatchWheelToTerm(step, pendingScrollX, pendingScrollY);
        }
      } else {
        // 普通终端命令行模式：直接驱动缓冲区滚动
        const cellH = getCellHeight();
        accumulatedNormalDelta += dy;
        if (Math.abs(accumulatedNormalDelta) >= cellH) {
          const lines = Math.trunc(accumulatedNormalDelta / cellH);
          accumulatedNormalDelta -= lines * cellH;
          term.scrollLines(-lines);
          updateScrollBottomBtn();
        }
      }
    }

    function performScrollStep(dy, clientX, clientY) {
      if (!dy) return;
      pendingScrollDy += dy;
      pendingScrollX = clientX;
      pendingScrollY = clientY;
      if (!scrollRafPending) {
        scrollRafPending = true;
        requestAnimationFrame(flushScrollStep);
      }
    }

    // 捕获阶段拦截 touchstart
    container.addEventListener('touchstart', function (e) {
      if (viewMode === 'chat' || (e.target && e.target.closest && e.target.closest('#chatView'))) {
        return;
      }
      if (e.touches.length === 1) {
        stopInertia();
        const t = e.touches[0];
        startY = t.clientY;
        startX = t.clientX;
        lastY = startY;
        currentTouchX = startX;
        currentTouchY = startY;
        lastTime = performance.now();
        velocityY = 0;
        accumulatedNormalDelta = 0;
        isScrolling = false;
        hasMoved = false;
      } else if (e.touches.length === 2) {
        stopInertia();
        isScrolling = false;
        hasMoved = true;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        startPinchDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        initialPinchFontSize = fontSize;
      }
    }, { capture: true, passive: true });

    // 捕获阶段拦截 touchmove
    container.addEventListener('touchmove', function (e) {
      if (viewMode === 'chat' || (e.target && e.target.closest && e.target.closest('#chatView'))) {
        return;
      }
      if (e.touches.length === 1) {
        const t = e.touches[0];
        const curY = t.clientY;
        const curX = t.clientX;
        const totalDy = curY - startY;

        currentTouchX = curX;
        currentTouchY = curY;

        if (!isScrolling) {
          // 只要纵向滑行超过 5px，即判定为滚动浏览意图（放宽限制，适应手机大拇指圆弧滑动）
          if (Math.abs(totalDy) > 5) {
            isScrolling = true;
            hasMoved = true;
          }
        }

        if (isScrolling) {
          // 彻底阻止浏览器默认下拉刷新以及 xterm 原生 touchmove 的干扰
          if (e.cancelable) {
            e.preventDefault();
          }
          e.stopPropagation();

          const now = performance.now();
          const dt = Math.max(1, now - lastTime);
          const dy = curY - lastY;

          const instV = dy / dt;
          velocityY = velocityY * 0.3 + instV * 0.7;

          lastY = curY;
          lastTime = now;

          performScrollStep(dy, curX, curY);
        }
      } else if (e.touches.length === 2 && startPinchDist > 0) {
        if (e.cancelable) e.preventDefault();
        e.stopPropagation();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const curDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const ratio = curDist / startPinchDist;
        let targetSize = Math.round(initialPinchFontSize * ratio);
        targetSize = Math.max(10, Math.min(26, targetSize));
        if (targetSize !== fontSize) {
          updateFontSize(targetSize);
        }
      }
    }, { capture: true, passive: false });

    // 捕获阶段拦截 touchend
    container.addEventListener('touchend', function (e) {
      if (viewMode === 'chat' || (e.target && e.target.closest && e.target.closest('#chatView'))) {
        return;
      }
      if (hasMoved) {
        justScrolled = true;
        setTimeout(function () {
          justScrolled = false;
        }, 350);
      }

      if (isScrolling) {
        isScrolling = false;
        const now = performance.now();
        // 抬手速度达到阈值，触发物理惯性减速滑动
        if (now - lastTime < 120 && Math.abs(velocityY) > 0.12) {
          startInertiaScroll(velocityY, currentTouchX, currentTouchY);
        }
      }
    }, { capture: true, passive: true });

    container.addEventListener('touchcancel', function () {
      isScrolling = false;
      stopInertia();
    }, { capture: true, passive: true });

    // 物理惯性阻尼滑行动画
    function startInertiaScroll(initialV, clientX, clientY) {
      stopInertia();
      let v = initialV;
      const friction = 0.93;
      let lastFrameTime = performance.now();

      function frame(now) {
        const dt = Math.min(32, now - lastFrameTime);
        lastFrameTime = now;

        v *= Math.pow(friction, dt / 16.6);
        if (Math.abs(v) < 0.03) {
          inertiaRaf = null;
          updateScrollBottomBtn();
          return;
        }

        // 普通缓冲区下进行边界检测
        if (term.buffer && term.buffer.active && term.buffer.active.type === 'normal') {
          const b = term.buffer.active;
          if ((v > 0 && b.viewportY <= 0) || (v < 0 && b.viewportY >= b.baseY)) {
            inertiaRaf = null;
            updateScrollBottomBtn();
            return;
          }
        }

        const frameDy = v * dt;
        performScrollStep(frameDy, clientX, clientY);

        inertiaRaf = requestAnimationFrame(frame);
      }

      inertiaRaf = requestAnimationFrame(frame);
    }
  }

  setupTouchScroll();

  // 监听 Visual Viewport 动态计算软键盘弹出高度，实现虚拟键盘栏贴合输入法键盘顶部
  function setupVisualViewportSync() {
    if (!window.visualViewport) return;

    function handleViewportChange() {
      const vv = window.visualViewport;
      const windowH = window.innerHeight;
      const viewportH = vv.height;
      const offsetTop = vv.offsetTop || 0;

      // 计算被原生键盘推起遮挡的高度
      const keyboardHeight = Math.max(0, windowH - (viewportH + offsetTop));

      const root = document.documentElement;
      if (keyboardHeight > 40) {
        // 软键盘弹起：虚拟键盘上移紧贴在原生输入法顶端
        root.style.setProperty('--kb-offset', keyboardHeight + 'px');
      } else {
        // 软键盘收起：虚拟键盘下移紧贴屏幕底部
        root.style.setProperty('--kb-offset', '0px');
      }

      // 视口变动时重新计算终端自适应
      scheduleResize(false, 60);
    }

    window.visualViewport.addEventListener('resize', handleViewportChange);
    window.visualViewport.addEventListener('scroll', handleViewportChange);
  }

  setupVisualViewportSync();

  // WebSocket 管理
  let ws = null;
  let reconnectTimer = null;
  let isConnecting = false;

  function updateStatus(state) {
    statusDot.className = 'status-dot ' + state;
    if (state === 'online') {
      statusDot.title = '在线正常';
    } else if (state === 'connecting') {
      statusDot.title = '正在重连...';
    } else {
      statusDot.title = '已离线';
    }
  }

  // UTF-8 流解码器，防止中文字符多字节切包截断乱码
  const utf8Decoder = new TextDecoder('utf-8');

  let lastCols = 0;
  let lastRows = 0;
  let resizeDebounceTimer = null;

  function doResize(forceRedraw) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    if (terminalEl.clientWidth < 50 || terminalEl.clientHeight < 50) return;

    try {
      fitAddon.fit();
    } catch (err) {
      return;
    }

    const cols = term.cols;
    const rows = term.rows;

    if (cols < 10 || rows < 3) return;

    if (cols !== lastCols || rows !== lastRows || forceRedraw) {
      lastCols = cols;
      lastRows = rows;
      ws.send(JSON.stringify({
        type: 'resize',
        cols: cols,
        rows: rows
      }));

      // 如果需要重绘，延时发送 \x0c (Ctrl+L) 触发全屏重绘，消除旧尺寸字符覆盖残留
      if (forceRedraw) {
        setTimeout(function () {
          sendInput('\x0c');
        }, 80);
      }
    }
  }

  function scheduleResize(forceRedraw, delay) {
    if (delay === undefined) delay = 120;
    if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer);
    resizeDebounceTimer = setTimeout(function () {
      doResize(forceRedraw);
    }, delay);
  }

  let heartbeatTimer = null;
  let lastMessageTime = Date.now();

  function startHeartbeat() {
    stopHeartbeat();
    lastMessageTime = Date.now();
    heartbeatTimer = setInterval(function () {
      if (!ws || ws.readyState !== WebSocket.OPEN) return;
      // 超过 10 秒未收到任何数据或心跳回应，判定为断线/僵尸连接并触发自愈
      if (Date.now() - lastMessageTime > 10000) {
        console.warn('[TimAgent] 会话心跳超时，强制恢复连接...');
        recoverSession('heartbeat_timeout');
        return;
      }
      try {
        ws.send(JSON.stringify({ type: 'ping' }));
      } catch (err) {
        recoverSession('ping_error');
      }
    }, 3000);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  // ==================== 增量续传、分帧写入与双模式 (Chat / Terminal) 控制 ====================
  let lastPtySeq = 0;
  let pendingWriteQueue = [];
  let writeRafScheduled = false;
  let replaySuppressUntil = 0; // 重放历史快照期间，屏蔽 xterm 自动发出的终端查询应答 (DA/DSR/OSC10/11)

  function isTerminalAutoQueryReply(data) {
    if (!data || data.charCodeAt(0) !== 0x1b) return false;
    // DA1 / DA2: \x1b[?1;2c  \x1b[>0;...c
    if (/^\x1b\[[?>=]?[0-9;]*c$/.test(data)) return true;
    // DSR 光标位置应答: \x1b[1;1R
    if (/^\x1b\[[0-9]+;[0-9]+R$/.test(data)) return true;
    // OSC 10/11 前景/背景色应答: \x1b]10;rgb:...
    if (/^\x1b\](10|11);rgb:/.test(data)) return true;
    // DECRPM / Kitty 键盘查询应答: \x1b[?...$y 或 \x1b[?...u
    if (/^\x1b\[\?[0-9;]*(\$y|u)$/.test(data)) return true;
    return false;
  }

  function enqueueTermWrite(chunkText) {
    if (!chunkText) return;
    const CHUNK_SIZE = 12 * 1024; // 每次 rAF 最多写入 12KB，防止手机浏览器主线程卡死
    if (chunkText.length <= CHUNK_SIZE && pendingWriteQueue.length === 0) {
      term.write(chunkText);
      return;
    }
    for (let i = 0; i < chunkText.length; i += CHUNK_SIZE) {
      pendingWriteQueue.push(chunkText.slice(i, i + CHUNK_SIZE));
    }
    if (!writeRafScheduled) {
      writeRafScheduled = true;
      requestAnimationFrame(flushTermWriteQueue);
    }
  }

  function flushTermWriteQueue() {
    if (pendingWriteQueue.length === 0) {
      writeRafScheduled = false;
      return;
    }
    const nextChunk = pendingWriteQueue.shift();
    term.write(nextChunk);
    if (pendingWriteQueue.length > 0) {
      requestAnimationFrame(flushTermWriteQueue);
    } else {
      writeRafScheduled = false;
    }
  }

  const btnToggleViewMode = document.getElementById('btnToggleViewMode');
  const viewModeIcon = document.getElementById('viewModeIcon');
  const viewModeText = document.getElementById('viewModeText');
  const chatView = document.getElementById('chatView');
  const chatMessagesEl = document.getElementById('chatMessages');
  const btnChatLoadMore = document.getElementById('btnChatLoadMore');
  const chatEmptyHint = document.getElementById('chatEmptyHint');
  const chatComposerInput = document.getElementById('chatComposerInput');
  const btnChatSend = document.getElementById('btnChatSend');
  const agentStateBanner = document.getElementById('agentStateBanner');
  const agentStateText = document.getElementById('agentStateText');
  const approvalBanner = document.getElementById('approvalBanner');
  const approvalBannerText = document.getElementById('approvalBannerText');
  const btnApprovalAllow = document.getElementById('btnApprovalAllow');
  const btnApprovalDeny = document.getElementById('btnApprovalDeny');
  const btnApprovalStop = document.getElementById('btnApprovalStop');
  const btnDismissApproval = document.getElementById('btnDismissApproval');

  let hasUserChosenViewMode = Boolean(localStorage.getItem('tim_view_mode'));
  let viewMode = localStorage.getItem('tim_view_mode') || 'chat'; // 默认优先 Chat 呈现历史上下文
  let chatEvents = [];
  let approvalDismissedAt = 0;

  function applyViewMode(mode, persist) {
    viewMode = mode === 'chat' ? 'chat' : 'terminal';
    if (persist) {
      hasUserChosenViewMode = true;
      localStorage.setItem('tim_view_mode', viewMode);
    }
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
    if (viewMode === 'chat') {
      if (chatView) chatView.style.display = 'flex';
      if (btnToggleViewMode) btnToggleViewMode.classList.add('active');
      if (viewModeIcon) viewModeIcon.textContent = '⌨️';
      if (viewModeText) viewModeText.textContent = dict.mode_term || 'Term';
      if (btnScrollBottom) btnScrollBottom.style.display = 'none';
      scrollChatToBottom(true);
    } else {
      if (chatView) chatView.style.display = 'none';
      if (btnToggleViewMode) btnToggleViewMode.classList.remove('active');
      if (viewModeIcon) viewModeIcon.textContent = '💬';
      if (viewModeText) viewModeText.textContent = dict.mode_chat || 'Chat';
      scheduleResize(false, 40);
      term.focus();
    }
  }

  if (btnToggleViewMode) {
    btnToggleViewMode.addEventListener('click', function () {
      applyViewMode(viewMode === 'chat' ? 'terminal' : 'chat', true);
    });
  }

  function updateAgentStateUI(st) {
    if (!st) return;
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
    const prevBusy = currentAgentBusy;
    currentAgentBusy = (st.status === 'thinking' || st.status === 'tool_running');
    if (typeof syncChatSendButton === 'function') syncChatSendButton();
    if (prevBusy !== currentAgentBusy && viewMode === 'chat' && chatEvents.length > 0) {
      renderChatMessages(true);
    }

    // 1. 状态胶囊条
    if (agentStateBanner && agentStateText) {
      if (st.status === 'thinking' || st.status === 'tool_running') {
        agentStateBanner.style.display = 'inline-flex';
        agentStateBanner.classList.toggle('tool-running', st.status === 'tool_running');
        const fallback = st.status === 'tool_running'
          ? (dict.state_tool_running || 'Running tool...')
          : (dict.state_thinking || 'Thinking...');
        agentStateText.textContent = st.detail || fallback;
      } else if (st.status === 'waiting_approval') {
        agentStateBanner.style.display = 'inline-flex';
        agentStateBanner.classList.add('tool-running');
        agentStateText.textContent = dict.state_waiting_approval || 'Waiting for confirmation';
      } else {
        agentStateBanner.style.display = 'none';
      }
    }

    // 2. 一键权限审批浮层卡片
    if (approvalBanner && approvalBannerText) {
      if (st.status === 'waiting_approval') {
        if (st.updated_at && st.updated_at > approvalDismissedAt) {
          approvalBannerText.textContent = st.approval_text || st.detail || '';
          approvalBanner.style.display = 'block';
        }
      } else {
        approvalBanner.style.display = 'none';
      }
    }
  }

  if (btnApprovalAllow) {
    btnApprovalAllow.addEventListener('click', function () {
      sendInput('y\r');
      if (approvalBanner) approvalBanner.style.display = 'none';
      approvalDismissedAt = Date.now();
    });
  }
  if (btnApprovalDeny) {
    btnApprovalDeny.addEventListener('click', function () {
      sendInput('n\r');
      if (approvalBanner) approvalBanner.style.display = 'none';
      approvalDismissedAt = Date.now();
    });
  }
  if (btnApprovalStop) {
    btnApprovalStop.addEventListener('click', function () {
      sendInput('\x1b');
      if (approvalBanner) approvalBanner.style.display = 'none';
      approvalDismissedAt = Date.now();
    });
  }
  if (btnDismissApproval) {
    btnDismissApproval.addEventListener('click', function () {
      if (approvalBanner) approvalBanner.style.display = 'none';
      approvalDismissedAt = Date.now();
    });
  }

  function scrollChatToBottom(force) {
    if (!chatMessagesEl) return;
    const nearBottom = chatMessagesEl.scrollHeight - chatMessagesEl.scrollTop - chatMessagesEl.clientHeight < 120;
    if (force || nearBottom) {
      requestAnimationFrame(() => {
        chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
      });
    }
  }

  function renderChatMarkdown(text) {
    // 清理常见的 CLI XML 包裹标签 (<proposed_plan> 等)
    let raw = String(text || '').replace(/<\/?(proposed_plan|details|summary)>/gi, '\n');
    const escaped = escapeHtmlTerm(raw);
    const codeBlocks = [];

    // 1. 提取完整 ```lang\n...\n``` 代码块（支持无语言标签）
    let out = escaped.replace(/```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/g, function (_, lang, code) {
      const idx = codeBlocks.length;
      const langLabel = lang ? escapeHtmlTerm(lang) : 'code';
      codeBlocks.push(
        `<div class="chat-code-wrap"><div class="chat-code-header"><span class="chat-code-lang">${langLabel}</span><button type="button" class="chat-copy-btn" onclick="window.__timCopyCode(this)">Copy</button></div><pre class="chat-code-block"><code>${code}</code></pre></div>`
      );
      return `__CODE_BLOCK_${idx}__`;
    });

    // 2. 提取 Markdown 表格块
    const tables = [];
    out = out.replace(/((?:^\|.+\|\r?\n)+)/gm, function (tableBlock) {
      const rows = tableBlock.trim().split(/\r?\n/).filter(r => r.trim().startsWith('|'));
      if (rows.length < 2) return tableBlock;
      const sepLine = rows[1].replace(/\|/g, '').trim();
      if (!/^[:\-\s]+$/.test(sepLine)) return tableBlock;

      const parseCells = (row) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
      const headers = parseCells(rows[0]);
      const bodyRows = rows.slice(2).map(parseCells);

      let html = '<div class="chat-table-wrap"><table class="chat-md-table"><thead><tr>';
      headers.forEach(h => { html += `<th>${h}</th>`; });
      html += '</tr></thead><tbody>';
      bodyRows.forEach(cols => {
        html += '<tr>';
        headers.forEach((_, idx) => { html += `<td>${cols[idx] || ''}</td>`; });
        html += '</tr>';
      });
      html += '</tbody></table></div>';
      const idx = tables.length;
      tables.push(html);
      return `__TABLE_BLOCK_${idx}__\n`;
    });

    // 3. 分隔线 ---
    out = out.replace(/^\s*---+\s*$/gm, '<hr class="chat-md-hr">');
    // 4. 标题 # ## ### ####
    out = out.replace(/^(#{1,4})\s+(.+)$/gm, '<div class="chat-md-heading">$2</div>');
    // 5. 引用 >
    out = out.replace(/^&gt;\s?(.+)$/gm, '<div class="chat-md-quote">$1</div>');
    // 6. 列表项 - / * / 1.
    out = out.replace(/^[\t ]*[-*]\s+(.+)$/gm, '<div class="chat-md-li"><span class="chat-md-bullet">•</span><span>$1</span></div>');
    out = out.replace(/^[\t ]*(\d+)\.\s+(.+)$/gm, '<div class="chat-md-li"><span class="chat-md-num">$1.</span><span>$2</span></div>');
    // 7. 行内代码、加粗、斜体与 Markdown 链接
    out = out.replace(/`([^`\n]+)`/g, '<code class="chat-inline-code">$1</code>');
    out = out.replace(/\*\*([^\*\n]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a class="chat-md-link" href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    // 8. 段落换行整理
    out = out.replace(/\n{2,}/g, '<div class="chat-md-gap"></div>').replace(/\n/g, '<br>');

    tables.forEach((html, idx) => {
      out = out.replace(`__TABLE_BLOCK_${idx}__`, html);
    });
    codeBlocks.forEach((html, idx) => {
      out = out.replace(`__CODE_BLOCK_${idx}__`, html);
    });
    return out;
  }

  window.__timCopyCode = function (btn) {
    if (!btn) return;
    const wrap = btn.closest('.chat-code-wrap');
    const codeEl = wrap ? wrap.querySelector('code') : null;
    if (!codeEl) return;
    const text = codeEl.textContent || '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
      }).catch(() => {});
    }
  };

  // 将扁平事件流按 ChatGPT 轮次 (Turn) 分组，同轮多个工具调用+结果按 call_id 配对收纳进单个折叠胶囊
  function groupEventsIntoTurns(events) {
    const turns = [];
    let currentAssistant = null;

    const ensureAssistantTurn = (seedId) => {
      if (!currentAssistant) {
        currentAssistant = {
          id: 'turn_' + seedId,
          role: 'assistant',
          steps: [],
          messages: []
        };
        turns.push(currentAssistant);
      }
      return currentAssistant;
    };

    events.forEach((ev) => {
      if (ev.role === 'user' || ev.kind === 'user') {
        currentAssistant = null;
        turns.push({
          id: 'u_' + ev.id,
          role: 'user',
          content: ev.content || ''
        });
        return;
      }

      const turn = ensureAssistantTurn(ev.id);
      if (ev.kind === 'tool_call') {
        turn.steps.push({
          id: ev.id,
          callId: ev.call_id || '',
          title: ev.title || 'Tool',
          input: ev.content || '',
          output: '',
          status: ev.status || 'done'
        });
      } else if (ev.kind === 'tool_result') {
        let matched = null;
        if (ev.call_id) {
          for (let i = turn.steps.length - 1; i >= 0; i--) {
            if (turn.steps[i].callId === ev.call_id) {
              matched = turn.steps[i];
              break;
            }
          }
        }
        if (matched) {
          matched.output = ev.content || '';
          matched.status = 'done';
        } else {
          turn.steps.push({
            id: ev.id,
            callId: ev.call_id || '',
            title: ev.title || 'Output',
            input: '',
            output: ev.content || '',
            status: 'done'
          });
        }
      } else if (ev.content && ev.content.trim() !== '') {
        turn.messages.push(ev);
      }
    });

    return turns;
  }

  const expandedTurnIds = new Set();

  let hasMoreHistory = false;
  let isLoadingMoreHistory = false;

  function updateLoadMoreBtn() {
    if (!btnChatLoadMore) return;
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
    btnChatLoadMore.style.display = (hasMoreHistory && chatEvents.length > 0) ? 'inline-block' : 'none';
    btnChatLoadMore.disabled = isLoadingMoreHistory;
    btnChatLoadMore.textContent = isLoadingMoreHistory
      ? '⏳ ...'
      : (dict.chat_load_more || '⬆ Load earlier messages');
  }

  if (btnChatLoadMore) {
    btnChatLoadMore.addEventListener('click', function () {
      if (isLoadingMoreHistory || !ws || ws.readyState !== WebSocket.OPEN) return;
      isLoadingMoreHistory = true;
      updateLoadMoreBtn();
      ws.send(JSON.stringify({ type: 'load_more_history' }));
    });
  }

  function renderChatMessages(preserveTopScroll) {
    if (!chatMessagesEl) return;
    if (chatEvents.length === 0) {
      if (chatEmptyHint) chatEmptyHint.style.display = 'block';
      updateLoadMoreBtn();
      Array.from(chatMessagesEl.children).forEach(ch => {
        if (ch !== chatEmptyHint && ch !== btnChatLoadMore) ch.remove();
      });
      return;
    }

    if (chatEmptyHint) chatEmptyHint.style.display = 'none';
    updateLoadMoreBtn();
    const prevScrollHeight = chatMessagesEl.scrollHeight;
    const prevScrollTop = chatMessagesEl.scrollTop;
    const nearBottom = !preserveTopScroll && (chatMessagesEl.scrollHeight - chatMessagesEl.scrollTop - chatMessagesEl.clientHeight < 120);

    const turns = groupEventsIntoTurns(chatEvents);
    const agentDisplay = currentActiveAgent ? currentActiveAgent.toUpperCase() : 'AGENT';

    const frag = document.createDocumentFragment();
    turns.forEach((turn, turnIdx) => {
      if (turn.role === 'user') {
        const uRow = document.createElement('div');
        uRow.className = 'chat-turn-user';
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble chat-bubble-user';
        bubble.textContent = turn.content;
        uRow.appendChild(bubble);
        frag.appendChild(uRow);
        return;
      }

      const aTurn = document.createElement('div');
      aTurn.className = 'chat-turn-assistant';

      const hdr = document.createElement('div');
      hdr.className = 'chat-assistant-header';
      hdr.innerHTML = `<span class="chat-avatar">✦</span><span class="chat-agent-label">${escapeHtmlTerm(agentDisplay)}</span>`;
      aTurn.appendChild(hdr);

      if (turn.steps.length > 0) {
        const stepsBox = document.createElement('div');
        stepsBox.className = 'chat-steps-box';
        if (expandedTurnIds.has(turn.id)) {
          stepsBox.classList.add('expanded');
        }
        const isLatestActiveTurn = (turnIdx === turns.length - 1) && currentAgentBusy && turn.messages.length === 0;
        const runningStep = isLatestActiveTurn ? turn.steps.find(s => s.status === 'running' && !s.output) : null;
        const summaryText = runningStep
          ? `⏳ Running ${runningStep.title}... (${turn.steps.length} steps)`
          : `⚡ Worked through ${turn.steps.length} step${turn.steps.length > 1 ? 's' : ''}`;

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'chat-steps-toggle';
        toggleBtn.innerHTML = `<span>${escapeHtmlTerm(summaryText)}</span><span class="chat-steps-chevron">▾</span>`;
        toggleBtn.addEventListener('click', () => {
          const isOpen = stepsBox.classList.toggle('expanded');
          if (isOpen) expandedTurnIds.add(turn.id);
          else expandedTurnIds.delete(turn.id);
        });
        stepsBox.appendChild(toggleBtn);

        const stepsList = document.createElement('div');
        stepsList.className = 'chat-steps-list';
        turn.steps.forEach((step, stepIdx) => {
          const item = document.createElement('div');
          item.className = 'chat-step-item';
          const isStepRunning = isLatestActiveTurn && !step.output && stepIdx === turn.steps.length - 1;
          const statusDot = isStepRunning ? '⋯' : '✓';
          let html = `<div class="chat-step-title"><span>${statusDot}</span><strong>${escapeHtmlTerm(step.title)}</strong></div>`;
          if (step.input) {
            html += `<div class="chat-step-cmd">$ ${escapeHtmlTerm(step.input)}</div>`;
          }
          if (step.output) {
            html += `<pre class="chat-step-out">${escapeHtmlTerm(step.output)}</pre>`;
          }
          item.innerHTML = html;
          stepsList.appendChild(item);
        });
        stepsBox.appendChild(stepsList);
        aTurn.appendChild(stepsBox);
      }

      if (turn.messages.length > 0) {
        const msgBody = document.createElement('div');
        msgBody.className = 'chat-assistant-body';
        const combinedMd = turn.messages.map(m => m.content).join('\n\n');
        msgBody.innerHTML = renderChatMarkdown(combinedMd);
        aTurn.appendChild(msgBody);

        // 回答底部操作栏 (Copy / Continue)
        const actionsBar = document.createElement('div');
        actionsBar.className = 'chat-turn-actions';

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'chat-action-btn';
        copyBtn.textContent = '📋 Copy';
        copyBtn.addEventListener('click', () => {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(combinedMd).then(() => {
              copyBtn.textContent = '✓ Copied';
              setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1500);
            }).catch(() => {});
          }
        });
        actionsBar.appendChild(copyBtn);

        const contBtn = document.createElement('button');
        contBtn.type = 'button';
        contBtn.className = 'chat-action-btn';
        contBtn.textContent = '▶️ Continue';
        contBtn.addEventListener('click', () => {
          sendPromptWithDelayedEnter('Continue');
        });
        actionsBar.appendChild(contBtn);

        aTurn.appendChild(actionsBar);
      }

      frag.appendChild(aTurn);
    });

    Array.from(chatMessagesEl.children).forEach(ch => {
      if (ch !== chatEmptyHint && ch !== btnChatLoadMore) ch.remove();
    });
    chatMessagesEl.appendChild(frag);
    if (preserveTopScroll) {
      const delta = chatMessagesEl.scrollHeight - prevScrollHeight;
      chatMessagesEl.scrollTop = prevScrollTop + Math.max(0, delta);
    } else if (nearBottom) {
      scrollChatToBottom(true);
    }
  }

  function mergeAgentEvents(evs) {
    if (!Array.isArray(evs) || evs.length === 0) return;
    evs.forEach(ev => {
      // 若收到真实的用户消息，自动替换/移除前端对应的临时乐观气泡，防止重复
      if (ev.role === 'user' || ev.kind === 'user') {
        const optIdx = chatEvents.findIndex(x =>
          String(x.id || '').startsWith('optimistic_') &&
          (x.content || '').trim() === (ev.content || '').trim()
        );
        if (optIdx >= 0) {
          chatEvents.splice(optIdx, 1);
        }
      }
      const idx = chatEvents.findIndex(x => x.id === ev.id);
      if (idx >= 0) {
        chatEvents[idx] = ev;
      } else {
        chatEvents.push(ev);
      }
    });
    if (chatEvents.length > 600) {
      chatEvents = chatEvents.slice(chatEvents.length - 600);
    }
    renderChatMessages(false);
  }

  let currentAgentBusy = false;

  function syncChatSendButton() {
    if (!btnChatSend) return;
    const hasText = chatComposerInput && chatComposerInput.value.trim().length > 0;
    if (currentAgentBusy && !hasText) {
      btnChatSend.classList.add('is-stop');
      btnChatSend.textContent = '⏹';
      btnChatSend.title = 'Stop (ESC)';
    } else {
      btnChatSend.classList.remove('is-stop');
      btnChatSend.textContent = '➤';
      btnChatSend.title = 'Send';
    }
  }

  function sendPromptWithDelayedEnter(txt) {
    if (!txt) return;
    // 先写文本再延迟 90ms 单独发送回车，防止 Codex/Claude TUI 粘贴保护吞掉末尾 \r 导致只进输入框不提交
    sendInput(txt);
    setTimeout(function () {
      sendInput('\r');
    }, 90);
  }

  function sendChatComposerPrompt() {
    if (!chatComposerInput) return;
    const txt = chatComposerInput.value.trim();
    if (!txt) {
      if (currentAgentBusy) {
        sendInput('\x1b');
      }
      return;
    }

    // 1. 乐观 UI 立即在 Chat 气泡流中呈现用户输入与思考状态，不让消息“凭空消失”
    chatEvents.push({
      id: 'optimistic_' + Date.now(),
      kind: 'user',
      role: 'user',
      content: txt,
      status: 'done',
      ts: Date.now()
    });
    if (chatEvents.length > 600) {
      chatEvents = chatEvents.slice(chatEvents.length - 600);
    }
    renderChatMessages(false);
    scrollChatToBottom(true);

    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
    updateAgentStateUI({
      status: 'thinking',
      detail: dict.state_thinking || 'Thinking...',
      updated_at: Date.now()
    });

    // 2. 分离发送文本与回车，确保 TUI 稳定提交执行
    sendPromptWithDelayedEnter(txt);

    chatComposerInput.value = '';
    chatComposerInput.style.height = 'auto';
    syncChatSendButton();
  }

  if (btnChatSend) {
    btnChatSend.addEventListener('click', sendChatComposerPrompt);
  }
  if (chatComposerInput) {
    chatComposerInput.addEventListener('input', function () {
      this.style.height = 'auto';
      this.style.height = Math.min(this.scrollHeight, 100) + 'px';
      syncChatSendButton();
    });
    chatComposerInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatComposerPrompt();
      }
    });
  }

  // 初始化双模式状态
  applyViewMode(viewMode);

  function connect() {
    if (isConnecting || (ws && ws.readyState === WebSocket.OPEN)) return;
    isConnecting = true;
    updateStatus('connecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/terminal?session=${encodeURIComponent(currentSessionId)}&token=${encodeURIComponent(token)}&since=${lastPtySeq}`;

    try {
      ws = new WebSocket(wsUrl);
      ws.binaryType = 'arraybuffer';
    } catch (e) {
      isConnecting = false;
      updateStatus('offline');
      scheduleReconnect();
      return;
    }

    ws.onopen = function () {
      isConnecting = false;
      lastMessageTime = Date.now();
      updateStatus('online');
      startHeartbeat();
      // 连接就绪后自适应并同步尺寸
      scheduleResize(false, 50);
    };

    ws.onmessage = function (event) {
      lastMessageTime = Date.now();
      if (typeof event.data === 'string') {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'pong') return;
          if (msg.type === 'session_info') {
            if (msg.id) currentSessionId = msg.id;
            if (msg.name) {
              currentProjectName = msg.name;
              sessionTitle.textContent = msg.name;
            }
            if (msg.active_agent) {
              currentActiveAgent = msg.active_agent;
            }
            if (typeof msg.auto_approve === 'boolean') {
              currentAutoApprove = msg.auto_approve;
              if (modalAutoApprove) modalAutoApprove.checked = currentAutoApprove;
            }
            // 若断线太久快照被截断且本地已有旧内容，先重置避免画面错乱
            if (msg.truncated && lastPtySeq > 0) {
              pendingWriteQueue = [];
              term.reset();
            }
            if (typeof msg.pty_seq === 'number') {
              lastPtySeq = msg.pty_seq;
            }
            // 接下来将接收历史/增量快照，屏蔽 800ms 内重放触发的自动查询应答
            replaySuppressUntil = Date.now() + 800;
            updateAgentUI();
            return;
          }
          if (msg.type === 'agent_snapshot') {
            chatEvents = Array.isArray(msg.events) ? msg.events : [];
            hasMoreHistory = Boolean(msg.has_more);
            isLoadingMoreHistory = false;
            // 若用户未手动锁定视图：有结构化历史上下文时默认显示 Chat，纯 shell 无上下文时自动切回 Term
            if (!hasUserChosenViewMode) {
              if (chatEvents.length > 0 || currentActiveAgent === 'claude' || currentActiveAgent === 'codex') {
                applyViewMode('chat', false);
              } else {
                applyViewMode('terminal', false);
              }
            }
            renderChatMessages(false);
            if (msg.state) updateAgentStateUI(msg.state);
            return;
          }
          if (msg.type === 'agent_history_prepend') {
            isLoadingMoreHistory = false;
            hasMoreHistory = Boolean(msg.has_more);
            if (Array.isArray(msg.events) && msg.events.length > 0) {
              const seen = new Set(chatEvents.map(e => e.id));
              const fresh = msg.events.filter(e => !e.id || !seen.has(e.id));
              chatEvents = fresh.concat(chatEvents);
              renderChatMessages(true);
            } else {
              updateLoadMoreBtn();
            }
            return;
          }
          if (msg.type === 'agent_events') {
            if (msg.events) mergeAgentEvents(msg.events);
            if (msg.state) updateAgentStateUI(msg.state);
            return;
          }
          if (msg.type === 'agent_state') {
            if (msg.state) updateAgentStateUI(msg.state);
            return;
          }
        } catch (e) {
          enqueueTermWrite(event.data);
        }
      } else {
        // 累计增量字节游标，实现断线零流量续传
        lastPtySeq += event.data.byteLength;
        // 使用 UTF-8 流解码 + rAF 分帧写入，彻底杜绝大块输出卡死手机主线程
        const text = utf8Decoder.decode(event.data, { stream: true });
        enqueueTermWrite(text);
      }
    };

    ws.onclose = function () {
      isConnecting = false;
      stopHeartbeat();
      updateStatus('offline');
      scheduleReconnect();
    };

    ws.onerror = function () {
      isConnecting = false;
      stopHeartbeat();
      updateStatus('offline');
      scheduleReconnect();
    };
  }

  function scheduleReconnect(delay) {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(function () {
      connect();
    }, delay !== undefined ? delay : 1500);
  }

  // 核心：会话恢复事件处理 (Session Recovery)
  // 当用户切后台、关掉浏览器再重新打开原网址、锁屏唤醒时，自动快速检测连接并拉起重放恢复
  function recoverSession(triggerReason) {
    console.log('[TimAgent] 触发会话恢复检测, 来源:', triggerReason);
    if (reconnectTimer) clearTimeout(reconnectTimer);

    // 如果连接已不存在、已关闭或正在关闭
    if (!ws || ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      isConnecting = false;
      connect();
      return;
    }

    // 如果连接状态看似 OPEN，发一次 ping 探活
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ type: 'ping' }));
        // 重新同步尺寸以确保终端渲染正常
        scheduleResize(false, 50);
      } catch (e) {
        // 发生写入异常说明是假死 socket，强制销毁并重新连接
        try { ws.close(); } catch (_) {}
        ws = null;
        isConnecting = false;
        connect();
      }
    } else if (ws.readyState === WebSocket.CONNECTING) {
      // 正在连接中，等待即可
    }
  }

  // 监听浏览器切回前台、从 BFCache 恢复、获得焦点、网络重连
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') {
      recoverSession('visibilitychange');
    }
  });

  window.addEventListener('pageshow', function (e) {
    recoverSession('pageshow' + (e.persisted ? '_bfcache' : ''));
  });

  window.addEventListener('focus', function () {
    recoverSession('window_focus');
  });

  window.addEventListener('online', function () {
    recoverSession('network_online');
  });

  function sendInput(data) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;

    if (ctrlActive && data.length === 1) {
      const code = data.charCodeAt(0);
      if (code >= 65 && code <= 90) {
        data = String.fromCharCode(code - 64);
      } else if (code >= 97 && code <= 122) {
        data = String.fromCharCode(code - 96);
      }
      setCtrl(false);
    }

    if (altActive) {
      data = '\x1b' + data;
      setAlt(false);
    }

    ws.send(JSON.stringify({
      type: 'input',
      data: data
    }));
  }

  // 监听来自 xterm 本身的键盘输入
  term.onData(function (data) {
    // 1. 重放历史快照期间或分帧写入未完成时，禁止回传任何终端查询自动应答，防止 1;2c / rgb:... 污染命令行
    if ((Date.now() < replaySuppressUntil || pendingWriteQueue.length > 0) && isTerminalAutoQueryReply(data)) {
      return;
    }
    // 2. 多客户端场景下，OSC 10/11 颜色查询应答极易在退出全屏程序时污染 shell，统一忽略
    if (/^\x1b\](10|11);rgb:/.test(data)) {
      return;
    }
    sendInput(data);
  });

  // 窗口改变或手机旋转时优雅防抖调整
  window.addEventListener('resize', function () {
    scheduleResize(false, 150);
  });

  // 手机横竖屏切换时带重绘
  window.addEventListener('orientationchange', function () {
    scheduleResize(true, 300);
  });

  // 一键修复重绘屏幕
  const btnRedrawScreen = document.getElementById('btnRedrawScreen');
  if (btnRedrawScreen) {
    btnRedrawScreen.addEventListener('click', function () {
      term.clear();
      scheduleResize(true, 50);
      term.focus();
    });
  }

  // Ctrl / Alt 粘滞按键逻辑
  function setAlt(active) {
    altActive = active;
    if (keyAlt) keyAlt.classList.toggle('active', altActive);
  }

  if (keyAlt) {
    keyAlt.addEventListener('click', function () {
      setAlt(!altActive);
    });
  }

  // Ctrl+ 组合键选择弹窗与字母发送
  function closeCtrlModal() {
    if (ctrlModal) ctrlModal.style.display = 'none';
  }

  // 组合键选择弹窗逻辑 (支持 Ctrl / Alt / Shift 至少选1个，可任意多选)
  let selectedMods = {
    ctrl: true,
    alt: false,
    shift: false
  };

  const chipCtrl = document.getElementById('chipCtrl');
  const chipAlt = document.getElementById('chipAlt');
  const chipShift = document.getElementById('chipShift');
  const modPreviewPrefix = document.getElementById('modPreviewPrefix');
  const ctrlDigitsGrid = document.getElementById('ctrlDigitsGrid');

  function updateModUI() {
    if (chipCtrl) chipCtrl.classList.toggle('active', selectedMods.ctrl);
    if (chipAlt) chipAlt.classList.toggle('active', selectedMods.alt);
    if (chipShift) chipShift.classList.toggle('active', selectedMods.shift);

    const parts = [];
    if (selectedMods.ctrl) parts.push('Ctrl');
    if (selectedMods.alt) parts.push('Alt');
    if (selectedMods.shift) parts.push('Shift');
    const prefix = parts.length > 0 ? (parts.join('+') + '+') : 'None+';

    if (modPreviewPrefix) {
      modPreviewPrefix.textContent = prefix;
    }

    // 动态同步高频卡片的标题显示
    document.querySelectorAll('[data-char-title]').forEach(function (el) {
      const ch = el.getAttribute('data-char-title').toUpperCase();
      el.textContent = prefix + ch;
    });
  }

  function toggleMod(modName) {
    const key = modName.toLowerCase();
    const countActive = (selectedMods.ctrl ? 1 : 0) + (selectedMods.alt ? 1 : 0) + (selectedMods.shift ? 1 : 0);
    // 至少选一个：如果当前只有一个被选中，且用户尝试取消，则不允许取消
    if (selectedMods[key] && countActive <= 1) {
      return;
    }
    selectedMods[key] = !selectedMods[key];
    updateModUI();
  }

  // 合成标准终端控制序列
  function buildModifierSequence(char) {
    if (!char) return '';
    const upper = char.toUpperCase();
    const isLetter = upper >= 'A' && upper <= 'Z';
    const { ctrl, alt, shift } = selectedMods;

    // 1. 纯 Ctrl + 字母 (A-Z) -> 标准 ASCII 1~26 控制字符
    if (ctrl && !alt && !shift && isLetter) {
      return String.fromCharCode(upper.charCodeAt(0) - 64);
    }

    // 2. 纯 Alt + 字符 (A-Z 或 0-9) -> ESC + char
    if (!ctrl && alt && !shift) {
      return '\x1b' + char.toLowerCase();
    }

    // 3. Ctrl + Alt + 字母 -> ESC + Ctrl控制字符
    if (ctrl && alt && !shift && isLetter) {
      return '\x1b' + String.fromCharCode(upper.charCodeAt(0) - 64);
    }

    // 4. 纯 Shift + 字符
    if (!ctrl && !alt && shift) {
      return isLetter ? upper : char;
    }

    // 5. 复合修饰组合 (例如 Ctrl+Shift, Ctrl+Alt+Shift, Ctrl+数字, Alt+Shift 等)
    // 采用标准 xterm modifyOtherKeys 规范: CSI 27 ; <mod> ; <ascii> ~
    // mod = 1 + (Shift ? 1 : 0) + (Alt ? 2 : 0) + (Ctrl ? 4 : 0)
    let mod = 1;
    if (shift) mod += 1;
    if (alt) mod += 2;
    if (ctrl) mod += 4;

    const ascii = (shift && isLetter) ? upper.charCodeAt(0) : char.charCodeAt(0);
    return '\x1b[27;' + mod + ';' + ascii + '~';
  }

  function sendComboChar(char) {
    const seq = buildModifierSequence(char);
    if (seq) {
      sendInput(seq);
    }
    closeCtrlModal();
    term.focus();
  }

  function initCtrlPicker() {
    // 绑定修饰键切换按键
    if (chipCtrl) chipCtrl.onclick = function (e) { e.preventDefault(); toggleMod('ctrl'); };
    if (chipAlt) chipAlt.onclick = function (e) { e.preventDefault(); toggleMod('alt'); };
    if (chipShift) chipShift.onclick = function (e) { e.preventDefault(); toggleMod('shift'); };

    // 生成 0-9 数字按钮
    if (ctrlDigitsGrid) {
      ctrlDigitsGrid.innerHTML = '';
      for (let d = 0; d <= 9; d++) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ctrl-digit-btn';
        btn.textContent = d;
        btn.onclick = function (e) {
          e.preventDefault();
          sendComboChar(String(d));
        };
        ctrlDigitsGrid.appendChild(btn);
      }
    }

    // 生成 A-Z 字母按钮
    if (ctrlAlphaGrid) {
      ctrlAlphaGrid.innerHTML = '';
      for (let i = 65; i <= 90; i++) {
        const char = String.fromCharCode(i);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ctrl-alpha-btn';
        btn.textContent = char;
        btn.onclick = function (e) {
          e.preventDefault();
          sendComboChar(char.toLowerCase());
        };
        ctrlAlphaGrid.appendChild(btn);
      }
    }

    // 高频快捷功能卡片
    document.querySelectorAll('.ctrl-preset-card[data-char]').forEach(function (card) {
      card.onclick = function (e) {
        e.preventDefault();
        const ch = this.getAttribute('data-char');
        sendComboChar(ch);
      };
    });

    updateModUI();
  }

  initCtrlPicker();

  if (btnCtrlPicker) {
    btnCtrlPicker.addEventListener('click', function (e) {
      e.preventDefault();
      if (ctrlModal) ctrlModal.style.display = 'flex';
    });
  }

  if (btnCloseCtrlModal) {
    btnCloseCtrlModal.addEventListener('click', closeCtrlModal);
  }

  if (ctrlModal) {
    ctrlModal.addEventListener('click', function (e) {
      if (e.target === ctrlModal) {
        closeCtrlModal();
      }
    });
  }

  // 0-9 数字选择弹窗逻辑
  function closeNumModal() {
    if (numModal) numModal.style.display = 'none';
  }

  function sendNumKey(num) {
    if (num === undefined || num === null) return;
    sendInput(String(num));
    closeNumModal();
    term.focus();
  }

  if (btnNumPicker) {
    btnNumPicker.addEventListener('click', function (e) {
      e.preventDefault();
      if (numModal) numModal.style.display = 'flex';
    });
  }

  if (btnCloseNumModal) {
    btnCloseNumModal.addEventListener('click', closeNumModal);
  }

  if (numModal) {
    numModal.addEventListener('click', function (e) {
      if (e.target === numModal) {
        closeNumModal();
      }
    });
  }

  document.querySelectorAll('.num-key-btn[data-num]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      const n = this.getAttribute('data-num');
      sendNumKey(n);
    });
  });

  // 虚拟键盘工具栏防失焦处理：点击虚拟按键时阻止 textarea 失去焦点，防止误关闭原生软键盘
  if (mobileKeyboard) {
    mobileKeyboard.addEventListener('pointerdown', function (e) {
      // 允许正常点击按钮，但阻止默认转移焦点 (blur) 行为
      const targetBtn = e.target.closest('button');
      if (targetBtn) {
        e.preventDefault();
      }
    });
  }

  // 虚拟按键点击映射 (除 Backspace 由独立长按/魔法清空处理器接管外)
  document.querySelectorAll('[data-key]').forEach(function (btn) {
    const key = btn.getAttribute('data-key');
    if (key === 'Backspace') return; // 由独立的长按/连删/魔法清空处理器接管

    btn.addEventListener('click', function (e) {
      e.preventDefault();
      switch (key) {
        case 'Escape': sendInput('\x1b'); break;
        case 'Tab': sendInput('\t'); break;
        case 'Enter': sendInput('\r'); break;
        case 'ArrowUp': sendInput('\x1b[A'); break;
        case 'ArrowDown': sendInput('\x1b[B'); break;
        case 'ArrowRight': sendInput('\x1b[C'); break;
        case 'ArrowLeft': sendInput('\x1b[D'); break;
        case 'Home': sendInput(term.modes && term.modes.applicationCursorKeysMode ? '\x1bOH' : '\x1b[H'); break;
        case 'End': sendInput(term.modes && term.modes.applicationCursorKeysMode ? '\x1bOF' : '\x1b[F'); break;
        case 'Slash': sendInput('/'); break;
        case 'Backslash': sendInput('\\'); break;
      }
      term.focus();
    });
  });

  // 退格删除键 (Backspace) 魔法增强：
  // 1. 单击：删除单个字符 (\x7f)
  // 2. 长按持续 (>300ms)：开启连续高速删除，每60ms删除一个字符并逐渐加快
  // 3. 魔法长按不放 (>850ms)：触发一键全清魔法！自动发送 Ctrl+U (\x15) 清空当前行所有输入内容，并伴随按键震动与微光视觉反馈
  const btnKeyBackspace = document.getElementById('btnKeyBackspace') || document.querySelector('[data-key="Backspace"]');
  if (btnKeyBackspace) {
    let bsTimer = null;
    let bsInterval = null;
    let bsMagicTimer = null;
    let isLongPress = false;
    let isMagicCleared = false;

    function startBackspaceHold(e) {
      if (e) e.preventDefault();
      isLongPress = false;
      isMagicCleared = false;

      // 立即触发首次单击删除
      sendInput('\x7f');
      term.focus();

      // 300ms 后开始连续退格删除
      bsTimer = setTimeout(function () {
        isLongPress = true;
        let speed = 70; // 连删初始间隔 70ms
        bsInterval = setInterval(function () {
          if (!isMagicCleared) {
            sendInput('\x7f');
          }
        }, speed);
      }, 300);

      // 850ms: 魔法长按触发！一键清空光标前/当前整行全部字符 (Ctrl+U)
      bsMagicTimer = setTimeout(function () {
        isMagicCleared = true;
        isLongPress = true;
        if (bsInterval) {
          clearInterval(bsInterval);
          bsInterval = null;
        }
        // 发送终端通用行清空指令: Ctrl+U (\x15) 及后备退格补充
        sendInput('\x15');
        // 手机震动反馈 (支持的设备)
        if (navigator.vibrate) {
          try { navigator.vibrate([40, 30, 40]); } catch (e) {}
        }
        // 界面魔法视觉动效反馈
        btnKeyBackspace.classList.add('magic-clearing');
        setTimeout(function () {
          btnKeyBackspace.classList.remove('magic-clearing');
        }, 350);
      }, 850);
    }

    function stopBackspaceHold(e) {
      if (bsTimer) {
        clearTimeout(bsTimer);
        bsTimer = null;
      }
      if (bsInterval) {
        clearInterval(bsInterval);
        bsInterval = null;
      }
      if (bsMagicTimer) {
        clearTimeout(bsMagicTimer);
        bsMagicTimer = null;
      }
      btnKeyBackspace.classList.remove('magic-clearing');
      term.focus();
    }

    // 支持触摸与鼠标全场景事件
    btnKeyBackspace.addEventListener('pointerdown', startBackspaceHold);
    btnKeyBackspace.addEventListener('pointerup', stopBackspaceHold);
    btnKeyBackspace.addEventListener('pointerleave', stopBackspaceHold);
    btnKeyBackspace.addEventListener('pointercancel', stopBackspaceHold);
    // 阻止原生 click 避免 pointerdown 已经触发后重复触发
    btnKeyBackspace.addEventListener('click', function (e) {
      e.preventDefault();
    });
  }

  // 斜杠常用命令按键与常用命令绑定
  const btnSlashCmd = document.getElementById('btnSlashCmd');
  if (btnSlashCmd) {
    btnSlashCmd.addEventListener('click', function (e) {
      e.preventDefault();
      sendInput('/');
      triggerSystemKeyboard();
    });
  }

  // 顶部专用输入法唤起按钮 (⌨️)
  const btnOpenInputMethodTop = document.getElementById('btnOpenInputMethodTop');
  if (btnOpenInputMethodTop) {
    btnOpenInputMethodTop.addEventListener('click', function (e) {
      e.preventDefault();
      triggerSystemKeyboard();
    });
  }

  // 虚拟键盘栏输入法唤起按钮 (若存在)
  const btnOpenInputMethod = document.getElementById('btnOpenInputMethod');
  if (btnOpenInputMethod) {
    btnOpenInputMethod.addEventListener('click', function (e) {
      e.preventDefault();
      triggerSystemKeyboard();
    });
  }

  // 部署弹窗元素 (顶部工具栏按钮)
  const btnTopDeploy = document.getElementById('btnTopDeploy');
  const deploySelectModal = document.getElementById('deploySelectModal');
  const btnCloseDeploySelectModal = document.getElementById('btnCloseDeploySelectModal');
  const btnCloseDeployFooter = document.getElementById('btnCloseDeployFooter');
  const btnFallbackGenericDeploy = document.getElementById('btnFallbackGenericDeploy');
  const deploySelectListGroup = document.getElementById('deploySelectListGroup');

  function closeDeploySelectModal() {
    if (deploySelectModal) deploySelectModal.style.display = 'none';
  }

  if (btnTopDeploy) {
    btnTopDeploy.addEventListener('click', function (e) {
      e.preventDefault();
      openDeploySelector();
    });
  }
  if (btnCloseDeploySelectModal) {
    btnCloseDeploySelectModal.addEventListener('click', closeDeploySelectModal);
  }
  if (btnCloseDeployFooter) {
    btnCloseDeployFooter.addEventListener('click', closeDeploySelectModal);
  }
  if (deploySelectModal) {
    deploySelectModal.addEventListener('click', function (e) {
      if (e.target === deploySelectModal) closeDeploySelectModal();
    });
  }
  if (btnFallbackGenericDeploy) {
    btnFallbackGenericDeploy.addEventListener('click', function () {
      closeDeploySelectModal();
      const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
      const promptText = (dict.vibes && dict.vibes.deploy && dict.vibes.deploy.prompt) || 'Deploy the current project and check running status';
      sendPromptWithDelayedEnter(promptText);
      term.focus();
    });
  }

  function escapeHtmlTerm(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function openDeploySelector() {
    if (!deploySelectModal || !deploySelectListGroup) {
      sendInput('Deploy the current project and check running status\r');
      term.focus();
      return;
    }

    deploySelectListGroup.innerHTML = '<div style="color:#8b949e;font-size:13px;padding:12px;">⏳ Loading project deploy configurations...</div>';
    deploySelectModal.style.display = 'flex';

    try {
      const query = `?project_id=${encodeURIComponent(currentSessionId || '')}` + (token ? `&token=${encodeURIComponent(token)}` : '');
      const res = await fetch('/api/projects/deploy-prompts' + query);
      const data = await res.json();

      const appsList = data.deploy_apps || data.apps || [];
      if (!data.ok || !Array.isArray(appsList) || appsList.length === 0) {
        deploySelectListGroup.innerHTML = `
          <div style="background:rgba(255,255,255,0.03);border:1px dashed #30363d;border-radius:8px;padding:14px;color:#8b949e;font-size:12.5px;line-height:1.6;">
            <div style="color:#c9d1d9;font-weight:600;margin-bottom:6px;">ℹ️ No deploy apps configured for project "${escapeHtmlTerm(data.project_name || currentProjectName || currentSessionId)}"</div>
            <div>You can configure multiple deploy applications (Frontend, Backend API, Mobile APK) and target environments (Production / Staging / Test) in <strong>[Control Center -> Project Management -> 🚀 Deploy Config]</strong>.</div>
            <div style="margin-top:6px;color:#3fb950;">🔒 Server credentials are isolated in ~/.tim-agent/vault/ (0600 permissions) and never exposed in plaintext.</div>
          </div>
        `;
        return;
      }

      deploySelectListGroup.innerHTML = '';
      let totalEnvCount = 0;

      appsList.forEach(app => {
        const envs = Array.isArray(app.envs) ? app.envs : [];
        if (envs.length === 0) return;

        const appSection = document.createElement('div');
        appSection.style.marginBottom = '10px';

        const appType = app.type || app.app_type || '';
        const appName = app.name || app.app_name || 'Unnamed App';
        const typeIcon = appType === 'web_h5' ? '🌐' : (appType === 'android_apk' ? '📱' : (appType === 'backend_api' ? '⚙️' : '📦'));
        const appHeader = document.createElement('div');
        appHeader.style.cssText = 'font-size:12px;font-weight:600;color:#58a6ff;margin:4px 0 6px 2px;display:flex;align-items:center;gap:6px;';
        appHeader.innerHTML = `${typeIcon} <span>${escapeHtmlTerm(appName)}</span>`;
        appSection.appendChild(appHeader);

        envs.forEach(env => {
          totalEnvCount++;
          const btn = document.createElement('div');
          btn.className = 'agent-item-btn';
          btn.style.marginBottom = '6px';

          const deployBadge = (env.method || env.deploy_type || 'ssh').toUpperCase();
          const hostSummary = env.masked_host || env.host_summary || 'Local Build';
          const remoteTarget = env.remote_dir ? ` → ${env.remote_dir}` : '';
          btn.innerHTML = `
            <div class="agent-item-title" style="display:flex;justify-content:space-between;align-items:center;">
              <span>🚀 ${escapeHtmlTerm(appName)} — <strong style="color:#3fb950;">${escapeHtmlTerm(env.env_name || 'Default Env')}</strong></span>
              <span style="font-size:11px;padding:1px 7px;border-radius:10px;background:rgba(56,139,253,0.15);color:#58a6ff;border:1px solid rgba(56,139,253,0.35);">${escapeHtmlTerm(deployBadge)}</span>
            </div>
            <div class="agent-item-desc" style="margin-top:3px;font-family:monospace;color:#8b949e;font-size:11.5px;">
              🖥️ Target: ${escapeHtmlTerm(hostSummary + remoteTarget)}
            </div>
            <div class="agent-item-desc" style="margin-top:2px;color:#3fb950;font-size:11px;">
              🔒 Vault Runner: ${escapeHtmlTerm(env.script_path || '~/.tim-agent/vault/')}
            </div>
          `;

          btn.onclick = function () {
            closeDeploySelectModal();
            if (env.prompt) {
              sendPromptWithDelayedEnter(env.prompt);
            }
            term.focus();
          };
          appSection.appendChild(btn);
        });

        deploySelectListGroup.appendChild(appSection);
      });

      if (totalEnvCount === 0) {
        deploySelectListGroup.innerHTML = '<div style="color:#8b949e;font-size:13px;padding:12px;">No target environments configured yet. Please add environments in [🚀 Deploy Config].</div>';
      }
    } catch (err) {
      deploySelectListGroup.innerHTML = '<div style="color:#f85149;font-size:13px;padding:12px;">Failed to load deploy config. You can click "Send Generic Deploy Prompt" below.</div>';
    }
  }

  // Vibe Coding 专属快捷操作按键监听
  document.querySelectorAll('[data-vibe]').forEach(function (btn) {
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      const vibe = this.getAttribute('data-vibe');
      if (vibe) {
        // /resume, /model, /compact 等交互式 TUI 选单命令，若当前在 Chat 模式则自动切回 Term 视图方便直观选择
        if (viewMode === 'chat' && (vibe === '/resume' || vibe === '/model' || vibe === '/compact')) {
          applyViewMode('terminal', false);
        }
        sendPromptWithDelayedEnter(vibe);
        term.focus();
      }
    });
  });

  // 项目与 Agent 切换及专属快捷键加载
  const btnSwitchProject = document.getElementById('btnSwitchProject');
  const projectSwitchModal = document.getElementById('projectSwitchModal');
  const btnCloseProjectSwitchModal = document.getElementById('btnCloseProjectSwitchModal');
  const projectSwitchListGroup = document.getElementById('projectSwitchListGroup');

  const btnSwitchAgent = document.getElementById('btnSwitchAgent');
  const agentNameText = document.getElementById('agentNameText');
  const agentModal = document.getElementById('agentModal');
  const btnCloseAgentModal = document.getElementById('btnCloseAgentModal');
  const agentListGroup = document.getElementById('agentListGroup');
  const modalAutoApprove = document.getElementById('modalAutoApprove');

  let currentAgents = [];
  let currentProjectsStatus = [];
  let currentConfigProjects = [];
  let currentActiveProjectId = '';
  let currentActiveAgent = 'claude';
  let currentAutoApprove = false;

  async function fetchAgentInfo() {
    try {
      const res = await fetch('/api/status');
      const data = await res.json();
      if (data && data.config) {
        currentAgents = data.config.agents || [];
        currentProjectsStatus = data.projects_status || [];
        currentConfigProjects = data.config.projects || [];
        currentActiveProjectId = data.active_project_id || '';

        // 查找当前会话对应的项目状态
        let matchedProj = null;
        if (currentProjectsStatus.length > 0) {
          if (currentSessionId && currentSessionId !== 'default') {
            matchedProj = currentProjectsStatus.find(p => p.id === currentSessionId);
          }
          if (!matchedProj && data.active_project_id) {
            matchedProj = currentProjectsStatus.find(p => p.id === data.active_project_id);
          }
          if (!matchedProj) {
            matchedProj = currentProjectsStatus[0];
          }
        }

        if (matchedProj) {
          currentSessionId = matchedProj.id;
          currentProjectName = matchedProj.name;
          sessionTitle.textContent = matchedProj.name;
          currentActiveAgent = matchedProj.active_agent || matchedProj.agent || data.config.selected_agent;
          currentAutoApprove = !!matchedProj.auto_approve;
        } else {
          currentActiveAgent = data.session && data.session.active_agent ? data.session.active_agent : data.config.selected_agent;
          currentAutoApprove = !!data.config.auto_approve;
        }

        if (modalAutoApprove) {
          modalAutoApprove.checked = currentAutoApprove;
        }
        if (!localStorage.getItem('term_theme') && data.config.theme && THEMES[data.config.theme]) {
          applyTheme(data.config.theme);
        }
        if (data.config.language && data.config.language !== currentUiLang) {
          applyTerminalLanguage(data.config.language);
        }
        updateAgentUI();
      }
    } catch (e) {
      console.warn('获取Agent与项目信息失败', e);
    }
  }

  function updateAgentUI() {
    const found = currentAgents.find(a => a.id === currentActiveAgent);
    const name = found ? found.name : currentActiveAgent;
    const approveBadge = currentAutoApprove ? ' [⚡Auto]' : '';
    agentNameText.textContent = name + approveBadge;
  }

  function closeProjectSwitchModal() {
    if (projectSwitchModal) projectSwitchModal.style.display = 'none';
  }

  if (btnCloseProjectSwitchModal) {
    btnCloseProjectSwitchModal.addEventListener('click', closeProjectSwitchModal);
  }

  if (projectSwitchModal) {
    projectSwitchModal.addEventListener('click', function (e) {
      if (e.target === projectSwitchModal) closeProjectSwitchModal();
    });
  }

  function renderProjectSwitchList() {
    if (!projectSwitchListGroup) return;
    projectSwitchListGroup.innerHTML = '';

    if (!currentProjectsStatus || currentProjectsStatus.length === 0) {
      projectSwitchListGroup.innerHTML = '<div style="color:#8b949e;font-size:13px;padding:12px;">No projects configured yet. Please add projects in the Control Center.</div>';
      return;
    }

    currentProjectsStatus.forEach(proj => {
      const isCurrent = proj.id === currentSessionId;
      const btn = document.createElement('div');
      btn.className = 'agent-item-btn' + (isCurrent ? ' active' : '');

      const foundAgent = currentAgents.find(a => a.id === (proj.active_agent || proj.agent));
      const agentLabel = foundAgent ? foundAgent.name : (proj.active_agent || proj.agent || 'claude');
      const autoText = proj.auto_approve ? ' ⚡Auto-Approve' : '';
      const isRunning = proj.is_running || proj.running;
      const runBadge = isRunning
        ? `<span class="proj-run-badge running">● Running in Background (PID:${proj.pid || '-'})</span>`
        : `<span class="proj-run-badge idle">○ Standby (Click to Start)</span>`;
      const currentTag = isCurrent ? `<span style="color:#58a6ff;font-size:12px;margin-left:6px;">[Current Session]</span>` : '';

      btn.innerHTML = `
        <div class="agent-item-title">📂 ${proj.name} ${runBadge} ${currentTag}</div>
        <div class="agent-item-desc" style="margin-top:2px;">🤖 ${agentLabel}${autoText}</div>
        <div class="agent-item-desc" style="font-family:monospace;color:#8b949e;word-break:break-all;">📁 ${proj.work_dir}</div>
      `;

      btn.onclick = async function () {
        if (isCurrent) {
          closeProjectSwitchModal();
          return;
        }
        await switchProjectSession(proj);
      };
      projectSwitchListGroup.appendChild(btn);
    });
  }

  async function switchProjectSession(proj) {
    try {
      const res = await fetch('/api/projects/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: proj.id })
      });
      const resData = await res.json();
      if (!resData.ok) {
        alert('Failed to switch project: ' + (resData.message || 'Unknown error'));
        return;
      }

      currentSessionId = proj.id;
      currentProjectName = proj.name;
      sessionTitle.textContent = proj.name;
      currentActiveAgent = proj.active_agent || proj.agent || currentActiveAgent;
      currentAutoApprove = !!proj.auto_approve;
      if (modalAutoApprove) modalAutoApprove.checked = currentAutoApprove;
      updateAgentUI();
      closeProjectSwitchModal();

      // 同步更新浏览器地址栏参数（不刷新页面），方便后续重连或刷新保持当前项目
      try {
        const newUrl = new URL(window.location.href);
        newUrl.searchParams.set('session', proj.id);
        window.history.replaceState({}, '', newUrl.toString());
      } catch (e) {}

      // 清空当前本地屏幕缓冲与增量游标并重连到新项目的 WebSocket 会话（原项目后台会话保持运行）
      if (reconnectTimer) clearTimeout(reconnectTimer);
      stopHeartbeat();
      lastPtySeq = 0;
      pendingWriteQueue = [];
      chatEvents = [];
      hasMoreHistory = false;
      isLoadingMoreHistory = false;
      renderChatMessages(false);
      updateAgentStateUI({ status: 'idle' });
      term.reset();
      term.clear();
      lastCols = 0;
      lastRows = 0;

      if (ws) {
        try {
          ws.onclose = null;
          ws.onerror = null;
          ws.close();
        } catch (e) {}
        ws = null;
      }
      isConnecting = false;
      connect();
      term.focus();
    } catch (err) {
      alert('切换项目网络异常: ' + err.message);
    }
  }

  if (btnSwitchProject) {
    btnSwitchProject.addEventListener('click', async function () {
      await fetchAgentInfo();
      renderProjectSwitchList();
      if (projectSwitchModal) projectSwitchModal.style.display = 'flex';
    });
  }

  // 客户端项目管理弹窗 (More -> 导入 CLI 会话 / 新建 / 编辑 / 删除 / Deploy 配置)
  const btnOpenProjectManageFromSwitch = document.getElementById('btnOpenProjectManageFromSwitch');
  const termProjectManageModal = document.getElementById('termProjectManageModal');
  const btnCloseTermProjectManageModal = document.getElementById('btnCloseTermProjectManageModal');
  const btnTermImportProjects = document.getElementById('btnTermImportProjects');
  const btnTermAddProject = document.getElementById('btnTermAddProject');
  const termProjectsManageList = document.getElementById('termProjectsManageList');

  const termProjManager = window.TimProjectManager ? window.TimProjectManager.create({
    getDict: function () { return TERM_I18N[currentUiLang] || TERM_I18N.en; },
    getAgents: function () { return currentAgents; },
    getExistingProjects: function () { return currentConfigProjects; },
    onUpdated: async function () {
      await fetchAgentInfo();
      renderProjectSwitchList();
      renderTermProjectManageList();
    }
  }) : null;

  function closeTermProjectManageModal() {
    if (termProjectManageModal) termProjectManageModal.style.display = 'none';
  }

  function renderTermProjectManageList() {
    if (!termProjectsManageList) return;
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
    termProjectsManageList.innerHTML = '';

    if (!currentProjectsStatus || currentProjectsStatus.length === 0) {
      termProjectsManageList.innerHTML = '<div style="color:#8b949e;font-size:13px;padding:16px;text-align:center;">No projects configured yet.</div>';
      return;
    }

    const totalCount = currentProjectsStatus.length;
    currentProjectsStatus.forEach(p => {
      const isActive = p.is_active || (currentActiveProjectId && p.id === currentActiveProjectId);
      const isCurrentTerm = p.id === currentSessionId;
      const isRunning = !!(p.is_running || p.running);
      const row = document.createElement('div');
      row.className = 'project-item-row' + (isActive || isCurrentTerm ? ' active-project' : '');

      const runBadgeClass = isRunning ? 'status-green' : 'status-gray';
      const runBadgeText = isRunning
        ? `${dict.status_running_badge || 'Running'} (PID: ${p.pid || '--'})`
        : (dict.badge_standby || 'Standby');
      const activeBadgeHtml = isActive
        ? `<span class="session-badge status-active-star">${dict.badge_active_recent || '⭐ Recent Active'}</span>`
        : '';
      const currentTermBadge = isCurrentTerm
        ? `<span class="session-badge status-blue">[Current]</span>`
        : '';
      const approveTag = p.auto_approve ? ' [⚡Auto]' : '';
      const deployAppsCount = (p.deploy_apps && p.deploy_apps.length) || p.deploy_apps_count || 0;
      const deployBadgeHtml = deployAppsCount > 0
        ? `<span class="session-badge status-green">🚀 Deploy: ${deployAppsCount}</span>`
        : '';

      row.innerHTML = `
        <div class="project-item-main">
          <div class="project-item-title-line">
            <span class="project-item-name">📂 ${escapeHtmlTerm(p.name || p.id)}</span>
            ${currentTermBadge}
            ${activeBadgeHtml}
            <span class="session-badge ${runBadgeClass}">${escapeHtmlTerm(runBadgeText)}</span>
            <span class="session-badge status-blue">🤖 ${escapeHtmlTerm((p.active_agent || p.agent || 'claude') + approveTag)}</span>
            ${deployBadgeHtml}
          </div>
          <div class="project-item-dir">📁 ${escapeHtmlTerm(p.work_dir || '')}</div>
        </div>
        <div class="project-item-actions">
          <button type="button" class="btn btn-sm btn-primary btn-term-proj-switch">${dict.btn_switch_open || '🚀 Switch'}</button>
          <button type="button" class="btn btn-sm btn-secondary btn-term-proj-activate">${dict.btn_set_active || '▶️ Activate'}</button>
          <button type="button" class="btn btn-sm btn-secondary btn-term-proj-restart">${dict.btn_restart_proj || '🔄 Restart'}</button>
          <button type="button" class="btn btn-sm btn-secondary btn-term-proj-edit">${dict.btn_edit_proj || '✏️ Edit'}</button>
          ${totalCount > 1 ? `<button type="button" class="btn btn-sm btn-danger btn-term-proj-del">${dict.btn_del_proj || '🗑️ Delete'}</button>` : ''}
        </div>
      `;

      row.querySelector('.btn-term-proj-switch').onclick = async function () {
        closeTermProjectManageModal();
        await switchProjectSession(p);
      };

      row.querySelector('.btn-term-proj-activate').onclick = async function () {
        try {
          const res = await fetch('/api/projects/select', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ project_id: p.id })
          });
          const resData = await res.json();
          if (resData.ok) {
            await fetchAgentInfo();
            renderTermProjectManageList();
            renderProjectSwitchList();
          } else {
            alert(resData.message || 'Error');
          }
        } catch (err) {
          alert((dict.net_error || 'Network error') + ': ' + err.message);
        }
      };

      row.querySelector('.btn-term-proj-restart').onclick = async function () {
        const approveText = p.auto_approve ? '[Auto-Approve]' : '[Standard]';
        if (!confirm(`Restart terminal session for project "${p.name}" (${approveText} [${p.agent || p.active_agent}])?`)) return;
        try {
          const res = await fetch('/api/sessions/restart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              project_id: p.id,
              agent: p.agent || p.active_agent,
              work_dir: p.work_dir,
              auto_approve: !!p.auto_approve
            })
          });
          const resData = await res.json();
          if (resData.ok) {
            await fetchAgentInfo();
            renderTermProjectManageList();
          } else {
            alert(resData.message || 'Error');
          }
        } catch (err) {
          alert((dict.net_error || 'Network error') + ': ' + err.message);
        }
      };

      row.querySelector('.btn-term-proj-edit').onclick = function () {
        if (termProjManager) termProjManager.openProjectModal(p, 'basic');
      };

      const btnDel = row.querySelector('.btn-term-proj-del');
      if (btnDel) {
        btnDel.onclick = async function () {
          if (!confirm(`${dict.confirm_del_proj || 'Delete project '}「${p.name}」?`)) return;
          try {
            const res = await fetch('/api/projects/delete', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: p.id })
            });
            if (!res.ok) {
              const errText = await res.text();
              throw new Error(errText || `HTTP ${res.status}`);
            }
            const resData = await res.json();
            if (resData.ok) {
              const deletedCurrent = p.id === currentSessionId;
              await fetchAgentInfo();
              renderTermProjectManageList();
              renderProjectSwitchList();
              if (deletedCurrent && currentProjectsStatus.length > 0) {
                const nextProj = currentProjectsStatus.find(item => item.id === resData.active_project_id) || currentProjectsStatus[0];
                if (nextProj) {
                  closeTermProjectManageModal();
                  await switchProjectSession(nextProj);
                }
              }
            } else {
              alert(resData.message || 'Error');
            }
          } catch (err) {
            alert((dict.net_error || 'Network error') + ': ' + err.message);
          }
        };
      }

      termProjectsManageList.appendChild(row);
    });
  }

  async function openTermProjectManageModal() {
    await fetchAgentInfo();
    renderTermProjectManageList();
    if (termProjectManageModal) termProjectManageModal.style.display = 'flex';
  }

  if (btnOpenProjectManageFromSwitch) {
    btnOpenProjectManageFromSwitch.addEventListener('click', function () {
      closeProjectSwitchModal();
      openTermProjectManageModal();
    });
  }
  if (btnCloseTermProjectManageModal) {
    btnCloseTermProjectManageModal.addEventListener('click', closeTermProjectManageModal);
  }
  if (termProjectManageModal) {
    termProjectManageModal.addEventListener('click', function (e) {
      if (e.target === termProjectManageModal) closeTermProjectManageModal();
    });
  }
  if (btnTermImportProjects) {
    btnTermImportProjects.addEventListener('click', function () {
      if (termProjManager) termProjManager.openImportModal();
    });
  }
  if (btnTermAddProject) {
    btnTermAddProject.addEventListener('click', function () {
      if (termProjManager) termProjManager.openProjectModal(null, 'basic');
    });
  }

  // 配色方案弹窗与实时切换
  const btnThemeModal = document.getElementById('btnThemeModal');
  const themeModal = document.getElementById('themeModal');
  const btnCloseThemeModal = document.getElementById('btnCloseThemeModal');
  const themeGrid = document.getElementById('themeGrid');

  function renderThemeList() {
    if (!themeGrid) return;
    themeGrid.innerHTML = '';
    Object.keys(THEMES).forEach(key => {
      const t = THEMES[key];
      const card = document.createElement('div');
      card.className = 'theme-card' + (t.id === currentThemeId ? ' active' : '');

      const dotsHtml = t.sample.map(color => `<span class="theme-color-dot" style="background-color: ${color};"></span>`).join('');
      card.innerHTML = `
        <div class="theme-preview-bar">${dotsHtml}</div>
        <div class="theme-card-name">${t.name}</div>
        <div class="theme-card-desc">${t.desc}</div>
      `;

      card.onclick = function () {
        applyTheme(t.id);
        renderThemeList();
        scheduleResize(false, 50);
        closeThemeModal();
      };
      themeGrid.appendChild(card);
    });
  }

  if (btnThemeModal) {
    btnThemeModal.addEventListener('click', function () {
      renderThemeList();
      themeModal.style.display = 'flex';
    });
  }

  function closeThemeModal() {
    if (themeModal) themeModal.style.display = 'none';
  }

  if (btnCloseThemeModal) {
    btnCloseThemeModal.addEventListener('click', closeThemeModal);
  }

  btnSwitchAgent.addEventListener('click', function () {
    renderAgentList();
    agentModal.style.display = 'flex';
  });

  function closeAgentModal() {
    agentModal.style.display = 'none';
  }

  btnCloseAgentModal.addEventListener('click', closeAgentModal);

  function renderAgentList() {
    agentListGroup.innerHTML = '';
    currentAgents.forEach(a => {
      const btn = document.createElement('div');
      btn.className = 'agent-item-btn' + (a.id === currentActiveAgent ? ' active' : '');
      const flagHint = a.auto_approve_flag ? `<span style="color: #e3b341; font-size: 11px;">(Auto-Approve flag: ${a.auto_approve_flag})</span>` : '';
      btn.innerHTML = `
        <div class="agent-item-title">${a.name} (${a.command || 'shell'}) ${flagHint}</div>
        <div class="agent-item-desc">${a.description}</div>
      `;
      btn.onclick = async function () {
        const autoApprove = modalAutoApprove.checked;
        const confirmText = autoApprove ? '[Auto-Approve Enabled]' : '[Standard Safe Mode]';
        if (!confirm(`Switch to [${a.name}] in ${confirmText} mode? The current terminal session will restart.`)) return;
        try {
          const res = await fetch('/api/sessions/restart', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              project_id: currentSessionId,
              agent: a.id,
              auto_approve: autoApprove
            })
          });
          const resData = await res.json();
          if (resData.ok) {
            currentActiveAgent = a.id;
            currentAutoApprove = autoApprove;
            updateAgentUI();
            closeAgentModal();
            term.clear();
            term.write('\x1b[2J\x1b[H');
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.close();
            }
          } else {
            alert('Switch failed: ' + (resData.message || 'Unknown error'));
          }
        } catch (err) {
          alert('Network error');
        }
      };
      agentListGroup.appendChild(btn);
    });
  }

  fetchAgentInfo();

  // Prompt 输入助手模态框
  const inputModal = document.getElementById('inputModal');
  const btnInputHelper = document.getElementById('btnInputHelper');
  const btnCloseModal = document.getElementById('btnCloseModal');
  const helperText = document.getElementById('helperText');
  const btnPasteClipboard = document.getElementById('btnPasteClipboard');
  const btnClearHelper = document.getElementById('btnClearHelper');
  const btnSendWithEnter = document.getElementById('btnSendWithEnter');
  const btnSendOnly = document.getElementById('btnSendOnly');

  btnInputHelper.addEventListener('click', function () {
    inputModal.style.display = 'flex';
    helperText.focus();
  });

  function closeInputModal() {
    inputModal.style.display = 'none';
  }

  btnCloseModal.addEventListener('click', closeInputModal);

  btnPasteClipboard.addEventListener('click', async function () {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        helperText.value += text;
      } else {
        alert('请在文本框内长按粘贴');
      }
    } catch (err) {
      alert('读取剪贴板受限，请直接在文本框长按粘贴');
    }
  });

  btnClearHelper.addEventListener('click', function () {
    helperText.value = '';
  });

  btnSendWithEnter.addEventListener('click', function () {
    const text = helperText.value;
    if (text) {
      sendPromptWithDelayedEnter(text);
      helperText.value = '';
      closeInputModal();
      term.focus();
    }
  });

  btnSendOnly.addEventListener('click', function () {
    const text = helperText.value;
    if (text) {
      sendInput(text);
      helperText.value = '';
      closeInputModal();
      term.focus();
    }
  });

  // 字体大小调节
  document.getElementById('btnZoomIn').addEventListener('click', function () {
    updateFontSize(fontSize + 2);
  });

  document.getElementById('btnZoomOut').addEventListener('click', function () {
    updateFontSize(fontSize - 2);
  });

  // 切换虚拟键盘显隐
  document.getElementById('btnToggleKeyboard').addEventListener('click', function () {
    mobileKeyboard.classList.toggle('collapsed');
    scheduleResize(true, 250);
  });

  // 全屏模式切换 (保留顶部工具栏，调用浏览器标准全屏扩展可视区域)
  const btnToggleFullscreen = document.getElementById('btnToggleFullscreen');

  function toggleBrowserFullscreen() {
    if (!document.fullscreenElement) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else if (document.documentElement.webkitRequestFullscreen) {
        document.documentElement.webkitRequestFullscreen();
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (document.webkitExitFullscreen) {
        document.webkitExitFullscreen();
      }
    }
    scheduleResize(true, 150);
  }

  if (btnToggleFullscreen) {
    btnToggleFullscreen.addEventListener('click', toggleBrowserFullscreen);
  }

  // 清除旧版本可能残留的 tim_immersive 缓存，确保顶栏绝对可见
  try {
    localStorage.removeItem('tim_immersive');
  } catch (e) {}

  // 手机端右上角齿轮：关于软件、版本检测与异步热更新弹窗
  const btnAboutModal = document.getElementById('btnAboutModal');
  const aboutUpdateDot = document.getElementById('aboutUpdateDot');
  const aboutModal = document.getElementById('aboutModal');
  const btnCloseAboutModal = document.getElementById('btnCloseAboutModal');
  const appVersionText = document.getElementById('appVersionText');
  const aboutVersionUpdatePill = document.getElementById('aboutVersionUpdatePill');
  const aboutUpdateBanner = document.getElementById('aboutUpdateBanner');
  const aboutUpdateTitle = document.getElementById('aboutUpdateTitle');
  const aboutUpdateMeta = document.getElementById('aboutUpdateMeta');
  const btnTriggerAboutUpdate = document.getElementById('btnTriggerAboutUpdate');
  const aboutUpdateProgressWrap = document.getElementById('aboutUpdateProgressWrap');
  const aboutUpdateProgressMsg = document.getElementById('aboutUpdateProgressMsg');
  const aboutUpdateProgressBar = document.getElementById('aboutUpdateProgressBar');
  const aboutUptime = document.getElementById('aboutUptime');
  const btnCheckUpdateTerminal = document.getElementById('btnCheckUpdateTerminal');

  let termReleaseInfo = null;
  let termUpdatePollTimer = null;
  let termRestartPollTimer = null;
  let termIsUpdating = false;

  function formatSizeMB(bytes) {
    if (!bytes || bytes <= 0) return '';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function stopTermUpdatePollers() {
    if (termUpdatePollTimer) {
      clearInterval(termUpdatePollTimer);
      termUpdatePollTimer = null;
    }
    if (termRestartPollTimer) {
      clearInterval(termRestartPollTimer);
      termRestartPollTimer = null;
    }
  }

  function renderAboutReleaseInfo(data) {
    if (!data || !data.ok) return;
    termReleaseInfo = data;
    if (appVersionText && data.current_version) {
      appVersionText.textContent = data.current_version;
    }
    if (data.has_update) {
      if (aboutUpdateDot) aboutUpdateDot.style.display = 'block';
      if (aboutVersionUpdatePill) {
        aboutVersionUpdatePill.style.display = 'inline-block';
        aboutVersionUpdatePill.textContent = `⬆️ ${data.latest_version}`;
      }
      if (aboutUpdateBanner) aboutUpdateBanner.style.display = 'block';
      if (aboutUpdateTitle) {
        aboutUpdateTitle.textContent = `New version ${data.latest_version} available`;
      }
      if (aboutUpdateMeta) {
        const parts = [];
        if (data.runtime_mode_label) parts.push(data.runtime_mode_label);
        if (data.asset_name) parts.push(data.asset_name + (data.asset_size > 0 ? ` (${formatSizeMB(data.asset_size)})` : ''));
        if (!data.can_self_update && data.update_disabled_reason) {
          parts.push('⚠️ ' + data.update_disabled_reason);
        }
        aboutUpdateMeta.textContent = parts.join(' · ');
      }
      if (btnCheckUpdateTerminal && !termIsUpdating) {
        btnCheckUpdateTerminal.disabled = false;
        btnCheckUpdateTerminal.textContent = `⬆️ Update (${data.latest_version})`;
      }
    } else {
      if (aboutUpdateDot) aboutUpdateDot.style.display = 'none';
      if (aboutVersionUpdatePill) aboutVersionUpdatePill.style.display = 'none';
      if (aboutUpdateBanner) aboutUpdateBanner.style.display = 'none';
    }
  }

  function waitForTermServerRestart(targetVersion) {
    stopTermUpdatePollers();
    termIsUpdating = true;
    if (aboutUpdateProgressWrap) aboutUpdateProgressWrap.style.display = 'block';
    if (aboutUpdateProgressBar) aboutUpdateProgressBar.style.width = '100%';
    if (aboutUpdateProgressMsg) {
      aboutUpdateProgressMsg.style.color = '#f0883e';
      aboutUpdateProgressMsg.textContent = `🔄 Server is restarting to ${targetVersion || 'new version'}...`;
    }
    if (btnCheckUpdateTerminal) {
      btnCheckUpdateTerminal.disabled = true;
      btnCheckUpdateTerminal.textContent = 'Restarting...';
    }
    if (btnTriggerAboutUpdate) btnTriggerAboutUpdate.disabled = true;

    let attempts = 0;
    termRestartPollTimer = setInterval(async () => {
      attempts++;
      try {
        const res = await fetch('/api/status?_t=' + Date.now(), { cache: 'no-store' });
        if (res.ok) {
          const stData = await res.json();
          if (stData && stData.version && (!targetVersion || stData.version === targetVersion || attempts >= 4)) {
            stopTermUpdatePollers();
            termIsUpdating = false;
            if (aboutUpdateProgressMsg) {
              aboutUpdateProgressMsg.style.color = '#3fb950';
              aboutUpdateProgressMsg.textContent = `✅ Upgraded to ${stData.version}! Reloading...`;
            }
            if (appVersionText) appVersionText.textContent = stData.version;
            if (aboutUpdateDot) aboutUpdateDot.style.display = 'none';
            setTimeout(() => window.location.reload(), 900);
          }
        }
      } catch (_) {
        // 等待重启恢复
      }
      if (attempts > 80) {
        stopTermUpdatePollers();
        termIsUpdating = false;
        if (aboutUpdateProgressMsg) {
          aboutUpdateProgressMsg.style.color = '#ff7b72';
          aboutUpdateProgressMsg.textContent = '⚠️ Restart timed out. Please refresh to reconnect.';
        }
        if (btnCheckUpdateTerminal) btnCheckUpdateTerminal.disabled = false;
        if (btnTriggerAboutUpdate) btnTriggerAboutUpdate.disabled = false;
      }
    }, 1500);
  }

  function applyTermUpdateStatus(st) {
    if (!st || !st.state) return;
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
    const origLabel = dict.btn_check_update || 'Check Updates';

    if (st.state === 'idle') {
      termIsUpdating = false;
      stopTermUpdatePollers();
      if (aboutUpdateProgressWrap) aboutUpdateProgressWrap.style.display = 'none';
      if (btnTriggerAboutUpdate) btnTriggerAboutUpdate.disabled = false;
      if (btnCheckUpdateTerminal) {
        btnCheckUpdateTerminal.disabled = false;
        btnCheckUpdateTerminal.textContent = (termReleaseInfo && termReleaseInfo.has_update)
          ? `⬆️ Update (${termReleaseInfo.latest_version})`
          : origLabel;
      }
      return;
    }

    if (st.state === 'failed') {
      termIsUpdating = false;
      stopTermUpdatePollers();
      if (aboutUpdateProgressWrap) aboutUpdateProgressWrap.style.display = 'block';
      if (aboutUpdateProgressMsg) {
        aboutUpdateProgressMsg.style.color = '#ff7b72';
        aboutUpdateProgressMsg.textContent = '❌ Update failed: ' + (st.error || st.message || 'Unknown error');
      }
      if (aboutUpdateProgressBar) aboutUpdateProgressBar.style.width = '0%';
      if (btnTriggerAboutUpdate) btnTriggerAboutUpdate.disabled = false;
      if (btnCheckUpdateTerminal) {
        btnCheckUpdateTerminal.disabled = false;
        btnCheckUpdateTerminal.textContent = (termReleaseInfo && termReleaseInfo.has_update)
          ? `⬆️ Update (${termReleaseInfo.latest_version})`
          : origLabel;
      }
      return;
    }

    termIsUpdating = true;
    if (aboutUpdateProgressWrap) aboutUpdateProgressWrap.style.display = 'block';
    if (btnTriggerAboutUpdate) btnTriggerAboutUpdate.disabled = true;
    if (btnCheckUpdateTerminal) btnCheckUpdateTerminal.disabled = true;

    let msg = st.message || 'Updating server...';
    let pct = typeof st.progress === 'number' ? st.progress : 10;
    if (st.state === 'checking') {
      pct = 5;
      msg = '🔍 Checking latest release...';
    } else if (st.state === 'downloading') {
      const sizeStr = st.total_bytes > 0 ? ` (${formatSizeMB(st.downloaded_bytes)}/${formatSizeMB(st.total_bytes)})` : '';
      msg = `⬇️ Downloading ${st.asset_name || ''} ${pct}%${sizeStr}`;
    } else if (st.state === 'verifying') {
      pct = 100;
      msg = '🔐 Verifying checksum, signature & startup check...';
    } else if (st.state === 'installing') {
      pct = 100;
      msg = `📦 Installing ${st.target_version || 'new version'}...`;
    } else if (st.state === 'restarting') {
      waitForTermServerRestart(st.target_version);
      return;
    }

    if (aboutUpdateProgressMsg) {
      aboutUpdateProgressMsg.style.color = '#58a6ff';
      aboutUpdateProgressMsg.textContent = msg;
    }
    if (aboutUpdateProgressBar) {
      aboutUpdateProgressBar.style.width = `${Math.max(5, Math.min(100, pct))}%`;
    }
    if (btnCheckUpdateTerminal) {
      btnCheckUpdateTerminal.textContent = st.state === 'downloading' ? `⬇️ ${pct}%` : 'Updating...';
    }
  }

  function startTermUpdateStatusPolling() {
    if (termUpdatePollTimer) return;
    termUpdatePollTimer = setInterval(async () => {
      try {
        const res = await fetch('/api/version/update/status?_t=' + Date.now(), { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.ok && data.status) {
          applyTermUpdateStatus(data.status);
        }
      } catch (_) {
        if (termIsUpdating) {
          waitForTermServerRestart(termReleaseInfo && termReleaseInfo.latest_version);
        }
      }
    }, 900);
  }

  async function checkTermUpdateSilent(force) {
    try {
      const res = await fetch('/api/version/check' + (force ? '?force=1' : ''));
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.ok) {
        renderAboutReleaseInfo(data);
      }
      return data;
    } catch (_) {
      return null;
    }
  }

  async function triggerTermServerUpdate(info) {
    if (termIsUpdating) {
      startTermUpdateStatusPolling();
      return;
    }
    const target = info || termReleaseInfo;
    if (!target || !target.has_update) return;

    if (!target.can_self_update) {
      const reason = target.update_disabled_reason || 'Auto-update is unavailable in current environment.';
      if (confirm(`⚠️ ${reason}\n\nOpen GitHub Releases to download ${target.latest_version} manually?`)) {
        window.open(target.html_url || 'https://github.com/tim-today/tim-agent/releases', '_blank');
      }
      return;
    }

    const sizeStr = target.asset_size > 0 ? ` (${formatSizeMB(target.asset_size)})` : '';
    const ok = confirm(
      `🚀 Upgrade Server to ${target.latest_version}?\n\n` +
      `Current: ${target.current_version} → ${target.latest_version}\n` +
      `Runtime: ${target.runtime_mode_label || target.runtime_os}\n` +
      `Package: ${target.asset_name}${sizeStr}\n\n` +
      `The server will verify integrity, replace itself and restart asynchronously.`
    );
    if (!ok) return;

    termIsUpdating = true;
    if (aboutUpdateProgressWrap) aboutUpdateProgressWrap.style.display = 'block';
    if (aboutUpdateProgressMsg) {
      aboutUpdateProgressMsg.style.color = '#58a6ff';
      aboutUpdateProgressMsg.textContent = '⏳ Starting async server upgrade...';
    }
    if (aboutUpdateProgressBar) aboutUpdateProgressBar.style.width = '5%';
    if (btnTriggerAboutUpdate) btnTriggerAboutUpdate.disabled = true;
    if (btnCheckUpdateTerminal) btnCheckUpdateTerminal.disabled = true;

    try {
      const res = await fetch('/api/version/update', { method: 'POST' });
      const data = await res.json();
      if (!data.ok) {
        applyTermUpdateStatus({ state: 'failed', error: data.message || 'Failed to start update' });
        return;
      }
      if (data.status) applyTermUpdateStatus(data.status);
      startTermUpdateStatusPolling();
    } catch (err) {
      applyTermUpdateStatus({ state: 'failed', error: err.message || 'Network error' });
    }
  }

  function openAboutModal() {
    if (aboutModal) {
      aboutModal.style.display = 'flex';
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      if (btnInstallPwaModal) {
        btnInstallPwaModal.style.display = 'block';
        if (isStandalone) {
          btnInstallPwaModal.textContent = '✓ 已作为本地应用运行';
          btnInstallPwaModal.disabled = true;
          btnInstallPwaModal.style.opacity = '0.7';
        } else {
          btnInstallPwaModal.disabled = false;
          btnInstallPwaModal.style.opacity = '1';
        }
      }
      fetch('/api/status')
        .then(res => res.json())
        .then(data => {
          if (appVersionText && data.version) {
            appVersionText.textContent = data.version;
          }
          if (aboutUptime && data.uptime) {
            aboutUptime.textContent = data.uptime;
          }
        })
        .catch(err => console.error('获取软件信息失败:', err));

      // 打开关于弹窗时自动刷新版本提示与热更新状态
      checkTermUpdateSilent(false);
      fetch('/api/version/update/status?_t=' + Date.now(), { cache: 'no-store' })
        .then(r => r.ok ? r.json() : null)
        .then(data => {
          if (data && data.ok && data.status && data.status.state && data.status.state !== 'idle') {
            applyTermUpdateStatus(data.status);
            if (data.status.state !== 'failed') {
              startTermUpdateStatusPolling();
            }
          }
        })
        .catch(() => {});
    }
  }

  function closeAboutModal() {
    if (aboutModal) {
      aboutModal.style.display = 'none';
    }
  }

  // 进入客户端后静默检查一次是否有服务端更新，在右上角齿轮展示红点提示
  setTimeout(() => { checkTermUpdateSilent(false); }, 1800);

  if (btnAboutModal) {
    btnAboutModal.addEventListener('click', openAboutModal);
  }
  if (btnCloseAboutModal) {
    btnCloseAboutModal.addEventListener('click', closeAboutModal);
  }
  if (aboutModal) {
    aboutModal.addEventListener('click', function (e) {
      if (e.target === aboutModal) closeAboutModal();
    });
  }
  if (aboutVersionUpdatePill) {
    aboutVersionUpdatePill.addEventListener('click', () => triggerTermServerUpdate(termReleaseInfo));
  }
  if (btnTriggerAboutUpdate) {
    btnTriggerAboutUpdate.addEventListener('click', () => triggerTermServerUpdate(termReleaseInfo));
  }

  if (btnCheckUpdateTerminal) {
    btnCheckUpdateTerminal.addEventListener('click', async function () {
      if (termIsUpdating) return;
      if (termReleaseInfo && termReleaseInfo.has_update) {
        await triggerTermServerUpdate(termReleaseInfo);
        return;
      }
      const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;
      const origLabel = dict.btn_check_update || 'Check Updates';
      btnCheckUpdateTerminal.disabled = true;
      btnCheckUpdateTerminal.textContent = 'Checking...';
      try {
        const data = await checkTermUpdateSilent(true);
        if (data && data.ok) {
          if (data.has_update) {
            btnCheckUpdateTerminal.disabled = false;
            btnCheckUpdateTerminal.textContent = `⬆️ Update (${data.latest_version})`;
            await triggerTermServerUpdate(data);
          } else {
            btnCheckUpdateTerminal.textContent = 'Up to date ✓';
            setTimeout(() => {
              btnCheckUpdateTerminal.textContent = origLabel;
              btnCheckUpdateTerminal.disabled = false;
            }, 2500);
          }
        } else {
          alert('Update check failed: ' + ((data && data.error) || 'Timeout'));
          btnCheckUpdateTerminal.textContent = origLabel;
          btnCheckUpdateTerminal.disabled = false;
        }
      } catch (err) {
        alert('Unable to reach GitHub release check service');
        btnCheckUpdateTerminal.textContent = origLabel;
        btnCheckUpdateTerminal.disabled = false;
      }
    });
  }

  // ========================================================
  // PWA (Progressive Web App) 支持与防陈旧缓存自动更新机制
  // 核心：Network-First 策略，自动版本检测与 Controller 更新热接管
  // ========================================================
  const btnInstallPwaTop = document.getElementById('btnInstallPwaTop');
  const btnInstallPwaModal = document.getElementById('btnInstallPwaModal');
  let deferredInstallPrompt = null;

  // 1. 监听浏览器 beforeinstallprompt 事件 (Chrome, Edge, Android 等)
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if (btnInstallPwaTop) btnInstallPwaTop.style.display = 'inline-flex';
    if (btnInstallPwaModal) {
      btnInstallPwaModal.style.display = 'block';
      btnInstallPwaModal.disabled = false;
      btnInstallPwaModal.style.opacity = '1';
    }
  });

  // 2. 监听 appinstalled 事件
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (btnInstallPwaTop) btnInstallPwaTop.style.display = 'none';
    if (btnInstallPwaModal) {
      btnInstallPwaModal.textContent = '✓ 已成功安装为本地应用';
      btnInstallPwaModal.disabled = true;
      btnInstallPwaModal.style.opacity = '0.7';
    }
    console.log('[PWA] 应用已成功安装到本地');
  });

  // 3. 点击安装应用处理
  async function triggerInstallPwa() {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (isStandalone) {
      alert('当前已作为本地 PWA 独立应用运行！');
      return;
    }

    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const { outcome } = await deferredInstallPrompt.userChoice;
      if (outcome === 'accepted') {
        if (btnInstallPwaTop) btnInstallPwaTop.style.display = 'none';
        if (btnInstallPwaModal) {
          btnInstallPwaModal.textContent = '✓ 已成功安装为本地应用';
          btnInstallPwaModal.disabled = true;
          btnInstallPwaModal.style.opacity = '0.7';
        }
      }
      deferredInstallPrompt = null;
    } else {
      // 针对未触发原生 prompt (如 Android 纯 HTTP 局域网访问或 iOS Safari) 给出精准指引
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
      const isAndroid = /Android/i.test(navigator.userAgent);
      const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;

      if (isIOS) {
        alert(dict.pwa_ios_tip || "iOS Install: Tap Safari Share button ⎋ at the bottom, then choose 'Add to Home Screen'!");
      } else if (isAndroid) {
        alert(
          '📱 Android Chrome Install Guide:\n' +
          '1. Tap the 3-dot menu "⋮" in the top-right corner of Chrome\n' +
          '2. Select "Add to Home screen" or "Install app"'
        );
      } else {
        alert(dict.pwa_installed_tip || "Open your browser menu and select 'Install App' or 'Add to Home Screen'.");
      }
    }
  }

  if (btnInstallPwaTop) {
    btnInstallPwaTop.addEventListener('click', triggerInstallPwa);
  }
  if (btnInstallPwaModal) {
    btnInstallPwaModal.addEventListener('click', triggerInstallPwa);
  }

  // 4. 注册 Service Worker 并设立防陈旧缓存自动更新监听
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' })
        .then(reg => {
          // 监听新 Service Worker 下载与准备阶段
          reg.onupdatefound = () => {
            const installingWorker = reg.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  console.log('[PWA] 检测到服务端新版本，通知 Service Worker 立即接管...');
                  installingWorker.postMessage({ action: 'skipWaiting' });
                }
              };
            }
          };
        })
        .catch(err => {
          console.warn('[PWA] ServiceWorker 注册异常 (非致命):', err);
        });

      // 当新版本 Service Worker 激活并取得控制权时，热刷新当前页面以无感同步最新版本
      let swRefreshing = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!swRefreshing) {
          swRefreshing = true;
          console.log('[PWA] 新版本 Controller 接管成功，正在刷新以保持最新版本一致...');
          window.location.reload();
        }
      });
    });

    // 页面切回前台时，主动触发一次 update() 检查服务端 Service Worker 字节变更
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        navigator.serviceWorker.getRegistration().then(reg => {
          if (reg) {
            reg.update().catch(() => {});
          }
        });
      }
    });
  }

  // ==================== 手机端图片/文件附件上传与提示词助手 ====================
  const btnOpenAttachModal = document.getElementById('btnOpenAttachModal');
  const attachModal = document.getElementById('attachModal');
  const btnCloseAttachModal = document.getElementById('btnCloseAttachModal');
  const attachFileInput = document.getElementById('attachFileInput');
  const attachDropzone = document.getElementById('attachDropzone');
  const attachFileList = document.getElementById('attachFileList');
  const attachPromptInput = document.getElementById('attachPromptInput');
  const attachPromptError = document.getElementById('attachPromptError');
  const btnAddMoreFiles = document.getElementById('btnAddMoreFiles');
  const btnClearAttachFiles = document.getElementById('btnClearAttachFiles');
  const btnSendAttachToTerm = document.getElementById('btnSendAttachToTerm');

  let attachedFiles = []; // 存储 { name, size, path }
  let isUploadingFiles = false;

  const ALLOWED_UPLOAD_EXTS = new Set([
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'ico', 'heic', 'heif', 'avif',
    'pdf',
    'doc', 'docx', 'rtf', 'odt', 'txt',
    'xls', 'xlsx', 'csv', 'tsv',
    'ppt', 'pptx'
  ]);

  function getFileIcon(filename) {
    const ext = (String(filename || '').split('.').pop() || '').toLowerCase();
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'heic', 'heif', 'avif'].includes(ext)) {
      return '🖼️';
    }
    if (['xls', 'xlsx', 'csv', 'tsv'].includes(ext)) {
      return '📊';
    }
    if (['pdf'].includes(ext)) {
      return '📑';
    }
    if (['doc', 'docx', 'rtf', 'odt', 'txt'].includes(ext)) {
      return '📝';
    }
    if (['ppt', 'pptx'].includes(ext)) {
      return '📽️';
    }
    return '📄';
  }

  function formatFileSize(bytes) {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  function renderAttachFileList() {
    if (!attachFileList) return;
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;

    if (attachedFiles.length === 0) {
      attachFileList.style.display = 'none';
      attachFileList.innerHTML = '';
      if (btnAddMoreFiles) btnAddMoreFiles.style.display = 'none';
      if (btnClearAttachFiles) btnClearAttachFiles.style.display = 'none';
      if (attachDropzone) attachDropzone.style.display = 'block';
      return;
    }

    attachFileList.style.display = 'flex';
    if (btnAddMoreFiles) btnAddMoreFiles.style.display = 'inline-block';
    if (btnClearAttachFiles) btnClearAttachFiles.style.display = 'inline-block';
    if (attachDropzone) attachDropzone.style.display = 'none';

    attachFileList.innerHTML = '';
    attachedFiles.forEach((file, index) => {
      const item = document.createElement('div');
      item.className = 'attach-file-item';

      const icon = getFileIcon(file.name);
      const titleToggle = dict.attach_click_toggle || 'Click to expand / collapse full path';
      const labelExpand = dict.attach_click_expand || 'Click to expand';
      const titleDel = dict.attach_btn_delete_file || 'Delete file';

      item.innerHTML = `
        <div class="attach-file-icon">${icon}</div>
        <div class="attach-file-info" title="${titleToggle}">
          <div class="attach-file-name">${escapeHtmlTerm(file.name)}</div>
          <div class="attach-file-meta">
            <span>${formatFileSize(file.size)}</span>
            <span>•</span>
            <span class="attach-expand-label" style="color:#a371f7;">${labelExpand}</span>
          </div>
          <div class="attach-file-path">${escapeHtmlTerm(file.path)}</div>
        </div>
        <button type="button" class="attach-file-del" title="${titleDel}" data-idx="${index}">✕</button>
      `;

      // 点击文件信息区域展开/折叠显示完整文件名与绝对路径
      const infoEl = item.querySelector('.attach-file-info');
      if (infoEl) {
        infoEl.addEventListener('click', function () {
          this.classList.toggle('expanded');
          const metaHint = this.querySelector('.attach-expand-label');
          if (metaHint) {
            metaHint.textContent = this.classList.contains('expanded')
              ? (dict.attach_click_collapse || 'Click to collapse')
              : (dict.attach_click_expand || 'Click to expand');
          }
        });
      }

      // 单条删除按钮
      const delBtn = item.querySelector('.attach-file-del');
      if (delBtn) {
        delBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          const idx = parseInt(this.getAttribute('data-idx'), 10);
          if (!isNaN(idx) && idx >= 0 && idx < attachedFiles.length) {
            attachedFiles.splice(idx, 1);
            renderAttachFileList();
          }
        });
      }

      attachFileList.appendChild(item);
    });
  }

  async function uploadFiles(files) {
    if (!files || files.length === 0 || isUploadingFiles) return;
    const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;

    // 前端严格校验：仅允许图片及常用办公文档，拦截代码文件、压缩包、视频等
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (!ALLOWED_UPLOAD_EXTS.has(ext)) {
        const tpl = dict.attach_err_format || '⚠️ Unsupported file: "{name}". Only images and office documents (PDF, Word, Excel, PPT, TXT) are allowed.';
        alert(tpl.replace('{name}', f.name));
        if (attachFileInput) attachFileInput.value = '';
        return;
      }
    }

    isUploadingFiles = true;

    const originalDropzoneHtml = attachDropzone ? attachDropzone.innerHTML : '';
    if (attachDropzone) {
      attachDropzone.innerHTML = `
        <div class="attach-dropzone-icon">⏳</div>
        <div class="attach-dropzone-title">${dict.attach_uploading_title || 'Securely uploading files...'}</div>
        <div class="attach-dropzone-hint">${dict.attach_uploading_hint || 'Please wait a moment'}</div>
      `;
    }
    if (btnAddMoreFiles) {
      btnAddMoreFiles.textContent = dict.attach_btn_uploading || '⏳ Uploading...';
      btnAddMoreFiles.disabled = true;
    }
    if (btnSendAttachToTerm) {
      btnSendAttachToTerm.disabled = true;
    }

    try {
      const formData = new FormData();
      for (let i = 0; i < files.length; i++) {
        formData.append('files', files[i]);
      }

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error((errJson && errJson.error) || ('HTTP ' + res.status));
      }

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Upload failed');
      }

      const newFiles = data.files || [];
      attachedFiles = attachedFiles.concat(newFiles);
      renderAttachFileList();
    } catch (err) {
      console.error('[Upload Error]', err);
      const prefix = dict.attach_err_upload_failed || '⚠️ Failed to upload file: ';
      alert(prefix + (err.message || 'Network error'));
    } finally {
      isUploadingFiles = false;
      if (attachDropzone) attachDropzone.innerHTML = originalDropzoneHtml;
      if (btnAddMoreFiles) {
        btnAddMoreFiles.textContent = dict.btn_add_more_files || '+ Add More Files';
        btnAddMoreFiles.disabled = false;
      }
      if (btnSendAttachToTerm) {
        btnSendAttachToTerm.disabled = false;
      }
      if (attachFileInput) {
        attachFileInput.value = ''; // 重置以便重复选择同名文件
      }
    }
  }

  function openAttachModal() {
    if (!attachModal) return;
    attachModal.style.display = 'flex';
    if (attachPromptError) attachPromptError.style.display = 'none';
    if (attachPromptInput) {
      attachPromptInput.classList.remove('has-error');
      if (attachedFiles.length > 0) {
        setTimeout(() => attachPromptInput.focus(), 150);
      }
    }
  }

  function closeAttachModal() {
    if (!attachModal) return;
    attachModal.style.display = 'none';
    if (attachPromptError) attachPromptError.style.display = 'none';
    if (attachPromptInput) attachPromptInput.classList.remove('has-error');
  }

  if (btnOpenAttachModal) {
    btnOpenAttachModal.addEventListener('click', function (e) {
      e.preventDefault();
      openAttachModal();
    });
  }

  if (btnCloseAttachModal) {
    btnCloseAttachModal.addEventListener('click', closeAttachModal);
  }

  if (attachModal) {
    attachModal.addEventListener('click', function (e) {
      if (e.target === attachModal) {
        closeAttachModal();
      }
    });
  }

  if (attachDropzone && attachFileInput) {
    attachDropzone.addEventListener('click', function () {
      attachFileInput.click();
    });

    // 拖拽支持 (兼容电脑与支持拖拽设备)
    ['dragenter', 'dragover'].forEach(eventName => {
      attachDropzone.addEventListener(eventName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        attachDropzone.classList.add('dragover');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      attachDropzone.addEventListener(eventName, function (e) {
        e.preventDefault();
        e.stopPropagation();
        attachDropzone.classList.remove('dragover');
      });
    });

    attachDropzone.addEventListener('drop', function (e) {
      const dt = e.dataTransfer;
      if (dt && dt.files && dt.files.length > 0) {
        uploadFiles(dt.files);
      }
    });
  }

  if (btnAddMoreFiles && attachFileInput) {
    btnAddMoreFiles.addEventListener('click', function () {
      attachFileInput.click();
    });
  }

  if (attachFileInput) {
    attachFileInput.addEventListener('change', function () {
      if (this.files && this.files.length > 0) {
        uploadFiles(this.files);
      }
    });
  }

  if (btnClearAttachFiles) {
    btnClearAttachFiles.addEventListener('click', function () {
      attachedFiles = [];
      renderAttachFileList();
      if (attachFileInput) attachFileInput.value = '';
    });
  }

  if (attachPromptInput) {
    attachPromptInput.addEventListener('input', function () {
      if (this.value.trim()) {
        this.classList.remove('has-error');
        if (attachPromptError) attachPromptError.style.display = 'none';
      }
    });

    // 支持快捷键 Cmd+Enter 或 Ctrl+Enter 快速发送
    attachPromptInput.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (btnSendAttachToTerm) btnSendAttachToTerm.click();
      }
    });
  }

  if (btnSendAttachToTerm) {
    btnSendAttachToTerm.addEventListener('click', function () {
      const dict = TERM_I18N[currentUiLang] || TERM_I18N.en;

      if (attachedFiles.length === 0) {
        alert(dict.attach_err_no_files || 'Please select at least one local image or office document to upload.');
        if (attachFileInput) attachFileInput.click();
        return;
      }

      const promptText = attachPromptInput ? attachPromptInput.value.trim() : '';
      if (!promptText) {
        if (attachPromptInput) {
          attachPromptInput.classList.add('has-error');
          attachPromptInput.focus();
        }
        if (attachPromptError) {
          attachPromptError.style.display = 'block';
        }
        return;
      }

      // 组合提示词: "Please read file: /path1, /path2\n\nPrompt"
      const prefix = dict.attach_prompt_prefix || 'Please read file: ';
      const paths = attachedFiles.map(f => f.path).join(', ');
      const combined = `${prefix}${paths}\n\n${promptText}`;

      // 发送到终端并延迟回车执行，防止 TUI 吞掉末尾回车
      sendPromptWithDelayedEnter(combined);
      if (viewMode === 'chat') {
        chatEvents.push({
          id: 'optimistic_' + Date.now(),
          kind: 'user',
          role: 'user',
          content: combined,
          status: 'done',
          ts: Date.now()
        });
        renderChatMessages(false);
        scrollChatToBottom(true);
      } else {
        term.focus();
      }

      // 清理状态并关闭模态框
      attachedFiles = [];
      renderAttachFileList();
      if (attachPromptInput) attachPromptInput.value = '';
      if (attachPromptError) attachPromptError.style.display = 'none';
      if (attachFileInput) attachFileInput.value = '';
      closeAttachModal();
    });
  }

  // 开始连接
  connect();
})();
