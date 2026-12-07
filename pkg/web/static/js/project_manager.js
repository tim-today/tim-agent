// 共享项目管理与本机 CLI 导入模块（供控制面板 Dashboard 与客户端 Terminal 共用）
(function (global) {
  'use strict';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeDirClient(dir) {
    if (!dir) return '';
    return dir.trim().replace(/[\\/]+$/, '');
  }

  function genShortId(prefix) {
    return (prefix || 'id') + '-' + Math.random().toString(36).substring(2, 7) + Date.now().toString(36).slice(-3);
  }

  function createDefaultEnv(envName) {
    return {
      id: genShortId('env'),
      env_name: envName || 'Production',
      method: 'ssh',
      host: '',
      port: 22,
      username: 'root',
      auth_type: 'password',
      password: '',
      has_password: false,
      ssh_key_path: '',
      ssh_key_content: '',
      has_ssh_key_content: false,
      remote_dir: '',
      custom_prompt: '',
      ignore_files: '.git\nnode_modules\n.DS_Store'
    };
  }

  function createDefaultDeployApp(appName, appType) {
    return {
      id: genShortId('app'),
      name: appName || 'Backend API',
      type: appType || 'backend_api',
      envs: [createDefaultEnv('Production')]
    };
  }

  function getAppTypeLabel(type) {
    switch (type) {
      case 'web_h5': return '🌐 Frontend Web / H5';
      case 'backend_api': return '⚙️ Backend API / Service';
      case 'android_apk': return '📱 Mobile APK / App Build';
      case 'docker': return '🐳 Docker Container';
      default: return '🔧 Custom Deploy';
    }
  }

  function create(options) {
    const opts = options || {};
    const getDict = opts.getDict || function () { return {}; };
    const getAgents = opts.getAgents || function () { return []; };
    const getExistingProjects = opts.getExistingProjects || function () { return []; };
    const onUpdated = opts.onUpdated || async function () {};

    const projectModal = document.getElementById('projectModal');
    const projectModalTitle = document.getElementById('projectModalTitle');
    const btnCloseProjectModal = document.getElementById('btnCloseProjectModal');
    const btnCancelProjectModal = document.getElementById('btnCancelProjectModal');
    const projectForm = document.getElementById('projectForm');
    const projIdInput = document.getElementById('projIdInput');
    const projNameInput = document.getElementById('projNameInput');
    const projWorkDirInput = document.getElementById('projWorkDirInput');
    const projAgentSelect = document.getElementById('projAgentSelect');
    const projAutoApproveCheck = document.getElementById('projAutoApproveCheck');
    const projSetActiveCheck = document.getElementById('projSetActiveCheck');
    const projErrorMsg = document.getElementById('projErrorMsg');
    const tabBtnBasic = document.getElementById('tabBtnBasic');
    const tabBtnDeploy = document.getElementById('tabBtnDeploy');
    const tabPaneBasic = document.getElementById('tabPaneBasic');
    const tabPaneDeploy = document.getElementById('tabPaneDeploy');
    const btnAddDeployApp = document.getElementById('btnAddDeployApp');
    const deployAppsContainer = document.getElementById('deployAppsContainer');

    const importProjectsModal = document.getElementById('importProjectsModal');
    const btnCloseImportModal = document.getElementById('btnCloseImportModal');
    const btnCancelImportModal = document.getElementById('btnCancelImportModal');
    const btnRefreshDiscover = document.getElementById('btnRefreshDiscover');
    const chkSelectAllImport = document.getElementById('chkSelectAllImport');
    const importProjectsList = document.getElementById('importProjectsList');
    const importProjectsMsg = document.getElementById('importProjectsMsg');
    const btnConfirmImport = document.getElementById('btnConfirmImport');

    let editingDeployApps = [];
    let editingAppIndex = -1;
    let discoveredProjectsCache = [];

    function syncAgentSelectOptions(selectedValue) {
      if (!projAgentSelect) return;
      const agents = getAgents() || [];
      if (agents.length === 0) return;
      const prevVal = selectedValue !== undefined ? selectedValue : projAgentSelect.value;
      projAgentSelect.innerHTML = '';
      agents.forEach(a => {
        const opt = document.createElement('option');
        opt.value = a.id;
        opt.textContent = a.name || a.id;
        projAgentSelect.appendChild(opt);
      });
      if (prevVal && agents.some(a => a.id === prevVal)) {
        projAgentSelect.value = prevVal;
      }
    }

    function switchProjectModalTab(tabName) {
      const isDeploy = tabName === 'deploy';
      if (tabBtnBasic) tabBtnBasic.classList.toggle('active', !isDeploy);
      if (tabBtnDeploy) tabBtnDeploy.classList.toggle('active', isDeploy);
      if (tabPaneBasic) tabPaneBasic.style.display = isDeploy ? 'none' : 'block';
      if (tabPaneDeploy) tabPaneDeploy.style.display = isDeploy ? 'block' : 'none';
    }

    async function testDeployEnvConnection(env, btnEl, statusEl, appId) {
      if (!btnEl) return;
      const origText = btnEl.textContent;
      btnEl.disabled = true;
      btnEl.textContent = '⏳ Testing...';
      if (statusEl) {
        statusEl.textContent = 'Testing connection...';
        statusEl.style.color = '#8b949e';
      }
      try {
        const payload = Object.assign({}, env, {
          project_id: projIdInput ? projIdInput.value.trim() : '',
          app_id: appId || ''
        });
        const res = await fetch('/api/projects/deploy-test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(errText || `HTTP ${res.status}`);
        }
        const data = await res.json();
        if (statusEl) {
          statusEl.textContent = data.message || (data.ok ? '✅ Connected' : '❌ Connection failed');
          statusEl.style.color = data.ok ? '#3fb950' : '#ff7b72';
        } else {
          alert(data.message || (data.ok ? '✅ Connected' : '❌ Connection failed'));
        }
      } catch (err) {
        if (statusEl) {
          statusEl.textContent = '❌ Request error: ' + err.message;
          statusEl.style.color = '#ff7b72';
        } else {
          alert('❌ Request error: ' + err.message);
        }
      } finally {
        btnEl.disabled = false;
        btnEl.textContent = origText;
      }
    }

    function renderDeployAppsEditor() {
      if (!deployAppsContainer) return;
      deployAppsContainer.innerHTML = '';

      if (tabBtnDeploy) {
        let totalEnvs = 0;
        editingDeployApps.forEach(a => { totalEnvs += (a.envs ? a.envs.length : 0); });
        tabBtnDeploy.textContent = editingDeployApps.length > 0
          ? `🚀 Deploy Config (${editingDeployApps.length} Apps / ${totalEnvs} Envs)`
          : '🚀 Deploy Config (Multi-App/Env)';
      }

      if (editingAppIndex < 0 || editingAppIndex >= editingDeployApps.length) {
        editingAppIndex = -1;
        if (!editingDeployApps || editingDeployApps.length === 0) {
          deployAppsContainer.innerHTML = '<div style="color:#8b949e;font-size:13px;padding:24px 0;text-align:center;">No deploy apps configured yet. Click "+ Add Deploy App" in the top-right corner.</div>';
          return;
        }

        editingDeployApps.forEach((app, appIdx) => {
          if (!Array.isArray(app.envs)) app.envs = [];
          const row = document.createElement('div');
          row.className = 'deploy-list-row';

          row.innerHTML = `
            <div class="deploy-list-info">
              <div class="deploy-list-title">
                <span>📦 ${escapeHtml(app.name || 'Unnamed App')}</span>
                <span class="session-badge status-blue">${escapeHtml(getAppTypeLabel(app.type))}</span>
              </div>
              <div class="deploy-list-envs"></div>
            </div>
            <div class="deploy-list-actions">
              <button type="button" class="btn btn-sm btn-secondary btn-edit-deploy-app">✏️ Edit</button>
              <button type="button" class="btn btn-sm btn-danger btn-del-deploy-app">🗑️ Delete</button>
            </div>
          `;

          const envsWrap = row.querySelector('.deploy-list-envs');
          if (app.envs.length === 0) {
            envsWrap.innerHTML = '<span style="color:#8b949e;font-size:12px;">No environments</span>';
          } else {
            app.envs.forEach(env => {
              const methodTag = (env.method || 'ssh').toUpperCase();
              const hostStr = env.method === 'local_cmd' ? 'Local' : (env.host ? `${env.host}:${env.port || 22}` : 'No Host');
              const pill = document.createElement('span');
              pill.className = 'deploy-env-pill';
              pill.innerHTML = `
                <span>${escapeHtml(env.env_name || 'Env')} (${escapeHtml(methodTag)}: ${escapeHtml(hostStr)})</span>
                <button type="button" class="btn-inline-test" title="Test connectivity & authentication">🔌 Test</button>
              `;
              const btnTest = pill.querySelector('.btn-inline-test');
              btnTest.addEventListener('click', function () {
                testDeployEnvConnection(env, btnTest, null, app.id);
              });
              envsWrap.appendChild(pill);
            });
          }

          row.querySelector('.btn-edit-deploy-app').addEventListener('click', function () {
            editingAppIndex = appIdx;
            renderDeployAppsEditor();
          });

          row.querySelector('.btn-del-deploy-app').addEventListener('click', function () {
            if (!confirm(`Delete deploy configuration "${app.name || 'Unnamed'}"?`)) return;
            editingDeployApps.splice(appIdx, 1);
            renderDeployAppsEditor();
          });

          deployAppsContainer.appendChild(row);
        });
        return;
      }

      const appIdx = editingAppIndex;
      const app = editingDeployApps[appIdx];
      if (!Array.isArray(app.envs)) app.envs = [];

      const card = document.createElement('div');
      card.className = 'deploy-app-card';

      card.innerHTML = `
        <div class="deploy-app-header">
          <div class="deploy-app-title-group">
            <span style="font-size:13px;font-weight:600;color:#58a6ff;">📦 App Name:</span>
            <input type="text" class="form-input app-name-input" placeholder="e.g. Frontend Web / Backend API / APK Build" value="${escapeHtml(app.name || '')}">
            <select class="form-select app-type-select">
              <option value="web_h5" ${app.type === 'web_h5' ? 'selected' : ''}>🌐 Frontend Web / H5</option>
              <option value="backend_api" ${(!app.type || app.type === 'backend_api') ? 'selected' : ''}>⚙️ Backend API / Service</option>
              <option value="android_apk" ${app.type === 'android_apk' ? 'selected' : ''}>📱 Mobile APK / App Build</option>
              <option value="docker" ${app.type === 'docker' ? 'selected' : ''}>🐳 Docker Container Service</option>
              <option value="custom" ${app.type === 'custom' ? 'selected' : ''}>🔧 Custom Build & Deploy</option>
            </select>
          </div>
          <div class="deploy-app-actions">
            <button type="button" class="btn btn-sm btn-primary btn-add-env">+ Add Env</button>
            <button type="button" class="btn btn-sm btn-secondary btn-back-list">✓ Back to List</button>
          </div>
        </div>
        <div class="deploy-envs-container"></div>
      `;

      card.querySelector('.app-name-input').addEventListener('input', function () {
        app.name = this.value;
      });
      card.querySelector('.app-type-select').addEventListener('change', function () {
        app.type = this.value;
      });
      card.querySelector('.btn-add-env').addEventListener('click', function () {
        const defaultNames = ['Production', 'Staging', 'Local Test', 'Pre-Release'];
        const nextName = defaultNames[app.envs.length] || `Env-${app.envs.length + 1}`;
        app.envs.push(createDefaultEnv(nextName));
        renderDeployAppsEditor();
      });
      card.querySelector('.btn-back-list').addEventListener('click', function () {
        editingAppIndex = -1;
        renderDeployAppsEditor();
      });

      const envsContainer = card.querySelector('.deploy-envs-container');
      app.envs.forEach((env, envIdx) => {
        const envBox = document.createElement('div');
        envBox.className = 'deploy-env-card';
        const isLocal = env.method === 'local_cmd';
        const isKeyAuth = env.auth_type === 'ssh_key';
        const defaultPort = env.method === 'sftp_ftp' ? 21 : 22;
        const hasSavedPwd = !!env.has_password;
        const hasSavedKey = !!env.has_ssh_key_content;
        const maskedBadgeStyle = 'display:inline-block;margin-left:6px;padding:1px 6px;border-radius:10px;font-size:10.5px;font-weight:600;background:rgba(46,160,67,0.16);color:#3fb950;border:1px solid rgba(46,160,67,0.4);vertical-align:middle;';
        const secretHintStyle = 'font-size:11px;margin-top:4px;line-height:1.4;';
        const pwdPlaceholder = hasSavedPwd
          ? '•••••••• (Saved — leave blank to keep current)'
          : 'Enter password or token';
        const keyPlaceholder = hasSavedKey
          ? '•••••••• (Private key saved in Vault — leave blank to keep current key, or paste a new key to replace)'
          : '-----BEGIN OPENSSH PRIVATE KEY-----\nPaste private key content directly here; stored securely in Vault with 0600 permissions...';
        const pwdHintText = env.password
          ? 'New password/token entered — will replace the saved value after saving.'
          : 'Saved password/token is hidden for security. Leave blank to keep existing value unchanged.';
        const keyHintText = (env.ssh_key_content || '').trim()
          ? 'New private key entered — will replace the saved key after saving.'
          : 'Saved private key is hidden for security. Leave blank to keep existing key unchanged.';

        envBox.innerHTML = `
          <div class="deploy-env-header">
            <div class="deploy-env-title">
              <span class="deploy-env-badge">Env ${envIdx + 1}</span>
              <input type="text" class="form-input env-name-input" style="width:140px;padding:4px 8px;font-size:12px;" placeholder="e.g. Production / Staging" value="${escapeHtml(env.env_name || '')}">
              <select class="form-select env-deploy-type-select" style="width:185px;padding:4px 8px;font-size:12px;">
                <option value="ssh" ${(!env.method || env.method === 'ssh') ? 'selected' : ''}>🖥️ SSH / SCP Remote Server</option>
                <option value="sftp_ftp" ${env.method === 'sftp_ftp' ? 'selected' : ''}>📁 FTP / SFTP Upload</option>
                <option value="local_cmd" ${env.method === 'local_cmd' ? 'selected' : ''}>💻 Local Build / Script Only</option>
              </select>
              <button type="button" class="btn btn-sm btn-secondary btn-test-env" style="padding:3px 9px;font-size:11.5px;">🔌 Test Connection</button>
              <span class="env-test-status" style="font-size:11.5px;"></span>
            </div>
            <button type="button" class="btn btn-sm btn-danger btn-del-env" style="padding:2px 8px;font-size:11px;">Delete Env</button>
          </div>

          <div class="deploy-env-grid">
            <div class="form-item env-remote-field" style="${isLocal ? 'display:none;' : ''}">
              <label>Server Host / IP:</label>
              <input type="text" class="form-input env-host" placeholder="e.g. 192.168.1.100" value="${escapeHtml(env.host || '')}">
            </div>
            <div class="form-item env-remote-field" style="${isLocal ? 'display:none;' : ''}">
              <label>Port:</label>
              <input type="number" class="form-input env-port" placeholder="${defaultPort}" value="${env.port || defaultPort}">
            </div>
            <div class="form-item env-remote-field" style="${isLocal ? 'display:none;' : ''}">
              <label>Username:</label>
              <input type="text" class="form-input env-username" placeholder="root / ubuntu" value="${escapeHtml(env.username || '')}">
            </div>

            <div class="form-item env-remote-field" style="${isLocal ? 'display:none;' : ''}">
              <label>Auth Method:</label>
              <select class="form-select env-auth-type">
                <option value="password" ${(!env.auth_type || env.auth_type === 'password') ? 'selected' : ''}>🔑 Password / Token</option>
                <option value="ssh_key" ${env.auth_type === 'ssh_key' ? 'selected' : ''}>📜 SSH Certificate / Private Key</option>
              </select>
            </div>
            <div class="form-item env-remote-field env-pwd-wrap" style="${(isLocal || isKeyAuth) ? 'display:none;' : ''}">
              <label>Server Password / Token:${hasSavedPwd ? `<span style="${maskedBadgeStyle}">🔒 Saved (Masked)</span>` : ''}</label>
              <input type="password" class="form-input env-password" autocomplete="new-password" placeholder="${escapeHtml(pwdPlaceholder)}" value="${escapeHtml(env.password || '')}">
              ${hasSavedPwd ? `<div class="env-pwd-hint" style="${secretHintStyle}color:${env.password ? '#d29922' : '#8b949e'};">${escapeHtml(pwdHintText)}</div>` : ''}
            </div>
            <div class="form-item env-remote-field env-key-wrap" style="${(isLocal || !isKeyAuth) ? 'display:none;' : ''}">
              <label>SSH Private Key File Path (Optional):</label>
              <input type="text" class="form-input env-ssh-key" placeholder="e.g. ~/.ssh/id_rsa (or paste key text below)" value="${escapeHtml(env.ssh_key_path || '')}">
            </div>
            <div class="form-item env-remote-field" style="${isLocal ? 'display:none;' : ''}">
              <label>Remote Target Directory:</label>
              <input type="text" class="form-input env-remote-dir" placeholder="e.g. /var/www/html" value="${escapeHtml(env.remote_dir || '')}">
            </div>

            <div class="form-item span-3 env-remote-field env-key-content-wrap" style="${(isLocal || !isKeyAuth) ? 'display:none;' : ''}">
              <label>SSH Private Key Text (Paste -----BEGIN ... PRIVATE KEY----- directly):${hasSavedKey ? `<span style="${maskedBadgeStyle}">🔒 Key Saved (Masked)</span>` : ''}</label>
              <textarea class="form-input env-ssh-key-content" rows="3" placeholder="${escapeHtml(keyPlaceholder)}">${escapeHtml(env.ssh_key_content || '')}</textarea>
              ${hasSavedKey ? `<div class="env-key-hint" style="${secretHintStyle}color:${(env.ssh_key_content || '').trim() ? '#d29922' : '#8b949e'};">${escapeHtml(keyHintText)}</div>` : ''}
            </div>

            <div class="form-item span-2">
              <label>Custom Deploy Prompt:</label>
              <textarea class="form-input env-custom-prompt" rows="3" placeholder="Enter custom instructions for this environment (e.g. run npm run build first, upload dist/, and reload nginx)...">${escapeHtml(env.custom_prompt || '')}</textarea>
            </div>
            <div class="form-item">
              <label>Ignore Files (one per line):</label>
              <textarea class="form-input env-ignore-files" rows="3" placeholder=".git&#10;node_modules&#10;.env">${escapeHtml(env.ignore_files || '')}</textarea>
            </div>
          </div>
        `;

        envBox.querySelector('.env-name-input').addEventListener('input', function () { env.env_name = this.value; });
        envBox.querySelector('.env-deploy-type-select').addEventListener('change', function () {
          env.method = this.value;
          if (this.value === 'sftp_ftp' && (!env.port || env.port === 22)) env.port = 21;
          if (this.value === 'ssh' && (!env.port || env.port === 21)) env.port = 22;
          renderDeployAppsEditor();
        });
        envBox.querySelector('.env-host').addEventListener('input', function () { env.host = this.value.trim(); });
        envBox.querySelector('.env-port').addEventListener('input', function () { env.port = parseInt(this.value, 10) || 22; });
        envBox.querySelector('.env-username').addEventListener('input', function () { env.username = this.value.trim(); });
        envBox.querySelector('.env-auth-type').addEventListener('change', function () {
          env.auth_type = this.value;
          renderDeployAppsEditor();
        });
        const pwdHintEl = envBox.querySelector('.env-pwd-hint');
        envBox.querySelector('.env-password').addEventListener('input', function () {
          env.password = this.value;
          if (pwdHintEl) {
            pwdHintEl.textContent = this.value
              ? 'New password/token entered — will replace the saved value after saving.'
              : 'Saved password/token is hidden for security. Leave blank to keep existing value unchanged.';
            pwdHintEl.style.color = this.value ? '#d29922' : '#8b949e';
          }
        });
        envBox.querySelector('.env-ssh-key').addEventListener('input', function () { env.ssh_key_path = this.value.trim(); });
        const keyHintEl = envBox.querySelector('.env-key-hint');
        envBox.querySelector('.env-ssh-key-content').addEventListener('input', function () {
          env.ssh_key_content = this.value;
          if (keyHintEl) {
            const hasNewKey = this.value.trim().length > 0;
            keyHintEl.textContent = hasNewKey
              ? 'New private key entered — will replace the saved key after saving.'
              : 'Saved private key is hidden for security. Leave blank to keep existing key unchanged.';
            keyHintEl.style.color = hasNewKey ? '#d29922' : '#8b949e';
          }
        });
        envBox.querySelector('.env-remote-dir').addEventListener('input', function () { env.remote_dir = this.value.trim(); });
        envBox.querySelector('.env-custom-prompt').addEventListener('input', function () { env.custom_prompt = this.value; });
        envBox.querySelector('.env-ignore-files').addEventListener('input', function () { env.ignore_files = this.value; });

        const btnTestEnv = envBox.querySelector('.btn-test-env');
        const statusSpan = envBox.querySelector('.env-test-status');
        btnTestEnv.addEventListener('click', function () {
          testDeployEnvConnection(env, btnTestEnv, statusSpan, app.id);
        });
        envBox.querySelector('.btn-del-env').addEventListener('click', function () {
          app.envs.splice(envIdx, 1);
          renderDeployAppsEditor();
        });

        envsContainer.appendChild(envBox);
      });

      deployAppsContainer.appendChild(card);
    }

    function openProjectModal(proj, defaultTab) {
      if (!projectModal) return;
      const dict = getDict() || {};
      if (projErrorMsg) {
        projErrorMsg.style.display = 'none';
        projErrorMsg.textContent = '';
      }

      let rawDeployApps = [];
      const existingProjects = getExistingProjects() || [];
      if (proj && proj.id) {
        if (Array.isArray(proj.deploy_apps)) {
          rawDeployApps = proj.deploy_apps;
        } else {
          const foundCfgProj = existingProjects.find(item => item.id === proj.id);
          if (foundCfgProj && Array.isArray(foundCfgProj.deploy_apps)) {
            rawDeployApps = foundCfgProj.deploy_apps;
          }
        }
      }
      editingDeployApps = JSON.parse(JSON.stringify(rawDeployApps || []));
      editingAppIndex = -1;
      renderDeployAppsEditor();

      const targetAgent = (proj && proj.id) ? (proj.agent || proj.active_agent || 'claude') : 'claude';
      syncAgentSelectOptions(targetAgent);

      if (proj && proj.id) {
        if (projectModalTitle) projectModalTitle.textContent = dict.modal_proj_edit_title || '✏️ Edit Project';
        if (projIdInput) projIdInput.value = proj.id;
        if (projNameInput) projNameInput.value = proj.name || '';
        if (projWorkDirInput) projWorkDirInput.value = proj.work_dir || '';
        if (projAgentSelect) projAgentSelect.value = targetAgent;
        if (projAutoApproveCheck) projAutoApproveCheck.checked = !!proj.auto_approve;
        if (projSetActiveCheck) projSetActiveCheck.checked = !!proj.is_active;
      } else {
        if (projectModalTitle) projectModalTitle.textContent = dict.modal_proj_add_title || '📂 Add New Project';
        if (projIdInput) projIdInput.value = '';
        if (projNameInput) projNameInput.value = '';
        if (projWorkDirInput) projWorkDirInput.value = '';
        if (projAgentSelect) projAgentSelect.value = 'claude';
        if (projAutoApproveCheck) projAutoApproveCheck.checked = false;
        if (projSetActiveCheck) projSetActiveCheck.checked = true;
      }
      switchProjectModalTab(defaultTab || 'basic');
      projectModal.style.display = 'flex';
      if ((!defaultTab || defaultTab === 'basic') && projNameInput) {
        projNameInput.focus();
      }
    }

    function closeProjectModal() {
      if (projectModal) projectModal.style.display = 'none';
    }

    function closeImportModal() {
      if (importProjectsModal) importProjectsModal.style.display = 'none';
      if (importProjectsMsg) importProjectsMsg.style.display = 'none';
    }

    function renderDiscoveredList() {
      if (!importProjectsList) return;
      const dict = getDict() || {};
      importProjectsList.innerHTML = '';

      discoveredProjectsCache.forEach((p, idx) => {
        const row = document.createElement('label');
        row.className = 'import-proj-item';

        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'import-proj-cb';
        cb.setAttribute('data-idx', String(idx));
        cb.checked = !p.exists;

        const info = document.createElement('div');
        info.className = 'import-proj-info';

        const statusBadge = p.exists
          ? `<span class="import-badge-merge">${escapeHtml(dict.import_badge_merge || '🔗 Exists (Merge)')}</span>`
          : `<span class="import-badge-new">${escapeHtml(dict.import_badge_new || '✨ New')}</span>`;
        const srcBadges = (p.sources || []).map(s => `<span class="import-badge-src">${escapeHtml(s)}</span>`).join('');
        const existHint = p.exists && p.existing_name && p.existing_name !== p.name
          ? ` <span style="font-size:11px;color:#8b949e;">(${escapeHtml(p.existing_name)})</span>`
          : '';

        info.innerHTML = `
          <div class="import-proj-title">
            <span>📁 ${escapeHtml(p.name)}</span>${existHint}
            ${statusBadge}
            ${srcBadges}
          </div>
          <div class="import-proj-dir">${escapeHtml(p.work_dir)}</div>
        `;

        row.appendChild(cb);
        row.appendChild(info);
        importProjectsList.appendChild(row);
      });
    }

    async function loadDiscoveredProjects() {
      if (!importProjectsList) return;
      const dict = getDict() || {};
      importProjectsList.innerHTML = `<div style="color:#8b949e;font-size:13px;padding:16px;text-align:center;">${dict.import_scanning || '⏳ Scanning local CLI histories...'}</div>`;
      if (importProjectsMsg) importProjectsMsg.style.display = 'none';
      if (chkSelectAllImport) chkSelectAllImport.checked = false;

      try {
        const res = await fetch('/api/projects/discover');
        if (!res.ok) {
          const errText = await res.text();
          throw new Error(errText || `HTTP ${res.status}`);
        }
        const data = await res.json();
        if (!data.ok || !Array.isArray(data.projects) || data.projects.length === 0) {
          discoveredProjectsCache = [];
          importProjectsList.innerHTML = `<div style="color:#8b949e;font-size:13px;padding:18px;text-align:center;">${dict.import_empty || 'No local CLI project directories found.'}</div>`;
          return;
        }
        discoveredProjectsCache = data.projects;
        renderDiscoveredList();
      } catch (e) {
        importProjectsList.innerHTML = `<div style="color:#ff7b72;font-size:13px;padding:16px;text-align:center;">${escapeHtml((dict.net_error || 'Network error') + (e.message ? ': ' + e.message : ''))}</div>`;
      }
    }

    function openImportModal() {
      if (!importProjectsModal) return;
      importProjectsModal.style.display = 'flex';
      loadDiscoveredProjects();
    }

    if (tabBtnBasic) {
      tabBtnBasic.addEventListener('click', function () {
        switchProjectModalTab('basic');
      });
    }
    if (tabBtnDeploy) {
      tabBtnDeploy.addEventListener('click', function () {
        editingAppIndex = -1;
        switchProjectModalTab('deploy');
        renderDeployAppsEditor();
      });
    }
    if (btnAddDeployApp) {
      btnAddDeployApp.addEventListener('click', function () {
        const presetNames = ['Frontend Web', 'Backend API', 'Mobile APK'];
        const presetTypes = ['web_h5', 'backend_api', 'android_apk'];
        const idx = editingDeployApps.length;
        const defaultName = presetNames[idx] || `App-${idx + 1}`;
        const defaultType = presetTypes[idx] || 'backend_api';
        editingDeployApps.push(createDefaultDeployApp(defaultName, defaultType));
        editingAppIndex = editingDeployApps.length - 1;
        switchProjectModalTab('deploy');
        renderDeployAppsEditor();
      });
    }
    if (btnCloseProjectModal) btnCloseProjectModal.addEventListener('click', closeProjectModal);
    if (btnCancelProjectModal) btnCancelProjectModal.addEventListener('click', closeProjectModal);
    if (projectModal) {
      projectModal.addEventListener('click', function (e) {
        if (e.target === projectModal) closeProjectModal();
      });
    }

    if (projectForm) {
      projectForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        const dict = getDict() || {};
        const id = projIdInput ? projIdInput.value.trim() : '';
        const name = projNameInput ? projNameInput.value.trim() : '';
        const workDir = projWorkDirInput ? projWorkDirInput.value.trim() : '';
        const agent = projAgentSelect ? projAgentSelect.value : 'claude';
        const autoApprove = projAutoApproveCheck ? projAutoApproveCheck.checked : false;
        const setActive = projSetActiveCheck ? projSetActiveCheck.checked : false;

        if (!name || !workDir) {
          switchProjectModalTab('basic');
          if (projErrorMsg) {
            projErrorMsg.textContent = '⚠️ Please enter both Project Name and Working Directory (WorkDir)';
            projErrorMsg.style.display = 'block';
          }
          return;
        }

        const normInputDir = normalizeDirClient(workDir);
        const existingProjects = getExistingProjects() || [];
        for (const item of existingProjects) {
          if (item.id !== id && normalizeDirClient(item.work_dir) === normInputDir) {
            switchProjectModalTab('basic');
            if (projErrorMsg) {
              projErrorMsg.textContent = `⚠️ ${dict.dup_workdir_err || 'Working directory already belongs to project: '}"${item.name}" (${item.work_dir})`;
              projErrorMsg.style.display = 'block';
            }
            return;
          }
        }

        try {
          const res = await fetch('/api/projects/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: id,
              name: name,
              work_dir: workDir,
              agent: agent,
              auto_approve: autoApprove,
              deploy_apps: editingDeployApps,
              set_active: setActive
            })
          });
          if (!res.ok) {
            const errText = await res.text();
            throw new Error(errText || `HTTP ${res.status}`);
          }
          const data = await res.json();
          if (data.ok) {
            closeProjectModal();
            await onUpdated('save', data);
          } else if (projErrorMsg) {
            projErrorMsg.textContent = '⚠️ ' + (data.message || 'Failed to save project');
            projErrorMsg.style.display = 'block';
          }
        } catch (err) {
          if (projErrorMsg) {
            projErrorMsg.textContent = (dict.net_error || 'Network error') + (err.message ? ': ' + err.message : '');
            projErrorMsg.style.display = 'block';
          }
        }
      });
    }

    if (btnCloseImportModal) btnCloseImportModal.addEventListener('click', closeImportModal);
    if (btnCancelImportModal) btnCancelImportModal.addEventListener('click', closeImportModal);
    if (btnRefreshDiscover) btnRefreshDiscover.addEventListener('click', loadDiscoveredProjects);
    if (importProjectsModal) {
      importProjectsModal.addEventListener('click', function (e) {
        if (e.target === importProjectsModal) closeImportModal();
      });
    }
    if (chkSelectAllImport) {
      chkSelectAllImport.addEventListener('change', function () {
        const checked = this.checked;
        document.querySelectorAll('.import-proj-cb').forEach(cb => {
          cb.checked = checked;
        });
      });
    }
    if (btnConfirmImport) {
      btnConfirmImport.addEventListener('click', async function () {
        const dict = getDict() || {};
        const selected = [];
        document.querySelectorAll('.import-proj-cb:checked').forEach(cb => {
          const idx = parseInt(cb.getAttribute('data-idx'), 10);
          if (!isNaN(idx) && discoveredProjectsCache[idx]) {
            const item = discoveredProjectsCache[idx];
            selected.push({
              name: item.name,
              work_dir: item.work_dir,
              agent: item.recommended_agent || 'claude'
            });
          }
        });

        if (selected.length === 0) {
          if (importProjectsMsg) {
            importProjectsMsg.textContent = dict.import_err_none || 'Please select at least one project to import.';
            importProjectsMsg.style.display = 'block';
          }
          return;
        }

        btnConfirmImport.disabled = true;
        try {
          const res = await fetch('/api/projects/import', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projects: selected })
          });
          if (!res.ok) {
            const errText = await res.text();
            throw new Error(errText || `HTTP ${res.status}`);
          }
          const data = await res.json();
          if (data.ok) {
            closeImportModal();
            await onUpdated('import', data);
            const tpl = dict.import_done_tpl || '✅ Imported: {added} added, {merged} merged!';
            alert(tpl.replace('{added}', data.added || 0).replace('{merged}', data.merged || 0));
          } else if (importProjectsMsg) {
            importProjectsMsg.textContent = '⚠️ ' + (data.message || 'Import failed');
            importProjectsMsg.style.display = 'block';
          }
        } catch (e) {
          if (importProjectsMsg) {
            importProjectsMsg.textContent = (dict.net_error || 'Network error') + (e.message ? ': ' + e.message : '');
            importProjectsMsg.style.display = 'block';
          }
        } finally {
          btnConfirmImport.disabled = false;
        }
      });
    }

    return {
      openProjectModal: openProjectModal,
      closeProjectModal: closeProjectModal,
      openImportModal: openImportModal,
      closeImportModal: closeImportModal
    };
  }

  global.TimProjectManager = {
    create: create,
    escapeHtml: escapeHtml
  };
})(window);
