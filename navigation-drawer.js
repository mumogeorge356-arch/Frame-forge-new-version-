(() => {
  'use strict';

  const PREFS_KEY = 'frameforge.navigation.v1';
  const TASKS_KEY = 'frameforge.tasks.v1';
  const EDITOR_KEY = 'frameforge.editor.v1';
  const ICONS = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    assistant: '<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l1 2.5 2 1-2 1-1 2.5-1-2.5-2-1 2-1z"/>',
    tasks: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M8 9h8M8 13h8M8 17h5M9 2v4m6-4v4"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/>',
    search: '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m16 16 4.5 4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    collapse: '<path d="m14 5-7 7 7 7"/>',
    expand: '<path d="m10 5 7 7-7 7"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    rename: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4z"/>',
    delete: '<path d="M4 7h16M10 11v6m4-6v6M5 7l1 14h12l1-14M9 7V4h6v3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    settings: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Zm8.3 4.7-1.8 1 .1 2-2 2-1.9-.8-1 .6-.5 2.1h-2.8l-.5-2.1-1-.6-1.9.8-2-2 .1-2-1.8-1v-2.8l1.8-1-.1-2 2-2 1.9.8 1-.6.5-2.1h2.8l.5 2.1 1 .6 1.9-.8 2 2-.1 2 1.8 1z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.6 1.3c-.8 1.1-2.2 1.4-2.2 3.2M12 17.5v.1"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 9h18"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ICONS.tasks}</svg>`;
  const navItems = [
    { label: 'Home', href: 'index.html', icon: 'home', keywords: 'home start' },
    { label: 'AI Assistant', href: 'index.html#story-command', icon: 'assistant', keywords: 'assistant ai composer new task' },
    { label: 'My Workspace', href: 'tasks.html', icon: 'tasks', keywords: 'tasks workspace saved history' },
    { label: 'Image Studio', href: 'image-studio.html', icon: 'image', keywords: 'image generate z-image turbo art picture' },
    { label: 'Edit Video', href: 'editor.html', icon: 'video', keywords: 'edit video editor studio' }
  ];
  let editorCloudProject = null;
  let selectedRenameId = null;
  let lastFocus = null;
  let searchOpen = false;
  let searchQuery = '';
  let rowsCache = [];

  function readPrefs() {
    try { return { desktopCollapsed: Boolean(JSON.parse(localStorage.getItem(PREFS_KEY) || '{}').desktopCollapsed) }; }
    catch { return { desktopCollapsed: false }; }
  }

  function titleOf(task) {
    const saved = typeof task.historyTitle === 'string' ? task.historyTitle.trim() : '';
    const raw = saved || String(task.text || 'Saved task').replace(/\s+/g, ' ').trim();
    return raw.length > 72 ? `${raw.slice(0, 69)}…` : (raw || 'Saved task');
  }

  function parseLocalEditor() {
    try {
      const value = JSON.parse(localStorage.getItem(EDITOR_KEY) || 'null');
      return value && typeof value === 'object' ? value : null;
    } catch { return null; }
  }

  function dateValue(value) {
    if (value && typeof value.toDate === 'function') return value.toDate().getTime();
    if (typeof value === 'number') return value;
    const parsed = Date.parse(value || '');
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatRecentDate(value) {
    const time = dateValue(value);
    return time ? new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Saved';
  }

  function taskRows() {
    if (window.FrameforgeTasks?.list) return window.FrameforgeTasks.list();
    try {
      const rows = JSON.parse(localStorage.getItem(TASKS_KEY) || '[]');
      return Array.isArray(rows) ? rows : [];
    } catch { return []; }
  }

  function recentItems() {
    const tasks = taskRows().filter(task => task && typeof task.id === 'string' && typeof task.text === 'string');
    const rows = tasks.map(task => ({
      kind: 'task', id: task.id, label: titleOf(task), href: `tasks.html#task-${encodeURIComponent(task.id)}`,
      detail: `${task.status === 'done' ? 'Done' : 'In progress'}${task.attachments?.length ? ` · ${task.attachments.length} file${task.attachments.length === 1 ? '' : 's'}` : ''} · ${formatRecentDate(task.createdAt)}`,
      time: dateValue(task.updatedAt) || dateValue(task.createdAt), task
    }));

    const editor = editorCloudProject || parseLocalEditor();
    if (editor && typeof editor === 'object' && (Array.isArray(editor.layers) || Array.isArray(editor.frames) || editor.project)) {
      const layers = Array.isArray(editor.layers) ? editor.layers : [];
      const files = layers.map(layer => layer?.fileName || layer?.name).filter(name => typeof name === 'string' && name.trim());
      const uniqueFiles = [...new Set(files)].slice(0, 2);
      rows.push({
        kind: 'editor', id: 'editor-workspace', label: 'Video editor workspace', href: 'editor.html',
        detail: `${layers.length} saved layer${layers.length === 1 ? '' : 's'}${uniqueFiles.length ? ` · ${uniqueFiles.join(', ')}` : ''} · source media stays on this device`,
        time: dateValue(editor.updatedAt), editor
      });
    }
    return rows.sort((a, b) => b.time - a.time);
  }

  function searchableTask(task) {
    const result = task.assistantResult || {};
    const mediaTerms = [
      ...(Array.isArray(task.attachments) ? task.attachments.map(file => `${file?.name || ''} ${file?.type || ''}`) : []),
      ...(Array.isArray(result.images) ? result.images.map(image => image?.tags || '') : []),
      ...(Array.isArray(result.videos) ? result.videos.map(video => video?.tags || '') : [])
    ].join(' ');
    return `${task.historyTitle || ''} ${task.text || ''} ${result.text || ''} ${mediaTerms}`.toLocaleLowerCase();
  }

  function setStatus(message, isError = false) {
    const status = document.getElementById('drawer-status');
    if (!status) return;
    status.textContent = message;
    status.classList.toggle('is-error', isError);
  }

  function renderRecent() {
    const list = document.getElementById('drawer-recent-list');
    const query = searchQuery.trim().toLocaleLowerCase();
    const seeAll = document.getElementById('drawer-see-all');
    if (!list) return;
    rowsCache = recentItems();
    const matched = rowsCache.filter(row => {
      if (!query) return true;
      if (row.kind === 'task') return searchableTask(row.task).includes(query);
      const layerTerms = (row.editor.layers || []).map(layer => `${layer?.name || ''} ${layer?.fileName || ''}`).join(' ');
      return `${row.label} ${row.detail} ${layerTerms}`.toLocaleLowerCase().includes(query);
    });

    const navList = document.getElementById('drawer-nav-list');
    navList?.querySelectorAll('[data-route-item]').forEach(link => {
      const item = navItems.find(row => row.href === link.getAttribute('href'));
      const terms = `${item?.label || ''} ${item?.keywords || ''}`.toLocaleLowerCase();
      link.hidden = Boolean(query) && !terms.includes(query);
    });

    list.replaceChildren();
    const shown = query ? matched : matched.slice(0, 5);
    shown.forEach(row => {
      const item = document.createElement('article');
      item.className = 'drawer-recent-item';
      const open = document.createElement('a');
      open.className = 'drawer-recent-open';
      open.href = row.href;
      open.dataset.drawerLink = 'true';
      open.setAttribute('aria-label', `Open ${row.label}`);
      open.title = row.label;
      open.innerHTML = icon(row.kind === 'editor' ? 'folder' : 'tasks');
      const copy = document.createElement('span');
      copy.className = 'drawer-recent-copy';
      const label = document.createElement('strong');
      label.textContent = row.label;
      const detail = document.createElement('small');
      detail.textContent = row.detail;
      copy.append(label, detail);
      open.append(copy);
      item.append(open);

      if (row.kind === 'task') {
        const menu = document.createElement('details');
        menu.className = 'drawer-item-actions';
        const summary = document.createElement('summary');
        summary.setAttribute('aria-label', `Actions for ${row.label}`);
        summary.title = 'Task actions';
        summary.innerHTML = icon('more');
        const actions = document.createElement('div');
        actions.className = 'drawer-actions-menu';
        const rename = document.createElement('button');
        rename.type = 'button';
        rename.dataset.drawerAction = 'rename';
        rename.dataset.taskId = row.id;
        rename.innerHTML = `${icon('rename')}<span>Rename</span>`;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.dataset.drawerAction = 'delete';
        remove.dataset.taskId = row.id;
        remove.className = 'is-danger';
        remove.innerHTML = `${icon('delete')}<span>Delete</span>`;
        actions.append(rename, remove);
        menu.append(summary, actions);
        item.append(menu);
      }
      list.append(item);
    });

    if (!shown.length) {
      const empty = document.createElement('p');
      empty.className = 'drawer-empty';
      empty.textContent = query ? 'No matching recent activity.' : 'No recent saved tasks yet.';
      list.append(empty);
    }
    if (seeAll) seeAll.hidden = Boolean(query);
  }

  function currentRoute() {
    const path = location.pathname.split('/').pop();
    return path || 'index.html';
  }

  function injectHeaderControl() {
    const topbar = document.querySelector('.topbar');
    if (!topbar || topbar.querySelector('[data-nav-toggle]')) return;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'nav-drawer-toggle';
    toggle.dataset.navToggle = 'true';
    toggle.setAttribute('aria-label', 'Open navigation');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
    toggle.addEventListener('click', openDrawer);
    topbar.prepend(toggle);
  }

  function openDrawer() {
    const drawer = document.getElementById('nav-drawer');
    const backdrop = document.getElementById('nav-drawer-backdrop');
    if (!drawer || !backdrop) return;
    lastFocus = document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement ? document.activeElement : document.querySelector('[data-nav-toggle]');
    backdrop.hidden = false;
    drawer.inert = false;
    drawer.setAttribute('aria-hidden', 'false');
    const shell = document.querySelector('.shell');
    if (shell) shell.inert = true;
    document.body.classList.add('nav-drawer-open');
    document.querySelector('[data-nav-toggle]')?.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => {
      drawer.classList.add('is-open');
      backdrop.classList.add('is-open');
      document.getElementById('drawer-close')?.focus();
    });
  }

  function closeDrawer(restoreFocus = true) {
    const drawer = document.getElementById('nav-drawer');
    const backdrop = document.getElementById('nav-drawer-backdrop');
    if (!drawer || !backdrop) return;
    drawer.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    const shell = document.querySelector('.shell');
    if (shell) shell.inert = false;
    document.body.classList.remove('nav-drawer-open');
    document.querySelector('[data-nav-toggle]')?.setAttribute('aria-expanded', 'false');
    window.setTimeout(() => { if (!drawer.classList.contains('is-open')) backdrop.hidden = true; }, 220);
    if (restoreFocus && lastFocus?.isConnected) lastFocus.focus();
  }

  function persistCollapsed(value) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify({ desktopCollapsed: value })); } catch {}
  }

  let suspendedByDialog = false;
  function suspendDrawerForDialog(dialog) {
    if (!dialog || !document.getElementById('nav-drawer')?.classList.contains('is-open')) return;
    suspendedByDialog = true;
    const drawer=document.getElementById('nav-drawer'),shell=document.querySelector('.shell');
    drawer.setAttribute('aria-modal','false');drawer.inert=true;
    if(shell)shell.inert=false;
    document.body.classList.remove('nav-drawer-open');
  }
  function restoreDrawerAfterDialog() {
    if(!suspendedByDialog)return;suspendedByDialog=false;
    const drawer=document.getElementById('nav-drawer'),shell=document.querySelector('.shell');
    if(!drawer?.classList.contains('is-open'))return;
    if(shell)shell.inert=true;drawer.inert=false;drawer.setAttribute('aria-modal','true');document.body.classList.add('nav-drawer-open');
    const target=lastFocus?.isConnected&&drawer.contains(lastFocus)?lastFocus:document.getElementById('drawer-close');target?.focus();
  }
  function showRename(taskId) {
    const task = taskRows().find(row => row.id === taskId);
    const dialog = document.getElementById('drawer-rename-dialog');
    const input = document.getElementById('drawer-rename-input');
    if (!task || !dialog || !input) return;
    selectedRenameId = taskId;
    input.value = typeof task.historyTitle === 'string' ? task.historyTitle : '';
    suspendDrawerForDialog(dialog);
    dialog.showModal();
    input.focus();
    input.select();
  }

  async function performDelete(taskId) {
    const task = taskRows().find(row => row.id === taskId);
    if (!task) return;
    const label = titleOf(task);
    if (!window.confirm(`Delete “${label}” from your saved tasks? This removes the task and its saved attachment copies from this device.`)) return;
    try {
      const result = await window.FrameforgeTasks?.deleteHistory(taskId);
      if (!result) throw new Error('Task actions are still loading. Try again in a moment.');
      renderRecent();
      if (result.syncError) setStatus(`Deleted on this device, but cloud deletion failed: ${result.syncError}`, true);
      else if (result.localOnly) setStatus('Deleted on this device only; this task is not in the synced account list.');
      else setStatus('Task deleted.');
    } catch (error) {
      renderRecent();
      setStatus(error.message || 'The task could not be deleted.', true);
    }
  }

  function mount() {
    const backdrop = document.createElement('button');
    backdrop.type = 'button';
    backdrop.id = 'nav-drawer-backdrop';
    backdrop.className = 'nav-drawer-backdrop';
    backdrop.hidden = true;
    backdrop.setAttribute('aria-label', 'Close navigation');
    backdrop.addEventListener('click', () => closeDrawer());

    const drawer = document.createElement('aside');
    drawer.id = 'nav-drawer';
    drawer.className = 'nav-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-modal', 'true');
    drawer.setAttribute('aria-label', 'FrameForge Studio navigation');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    drawer.innerHTML = `
      <div class="drawer-header">
        <a class="drawer-brand" href="index.html" data-drawer-link aria-label="FrameForge Studio home"><img src="brand-logo.svg" alt=""><span class="drawer-label">FrameForge Studio</span></a>
        <div class="drawer-header-actions">
          <button type="button" class="drawer-icon-button drawer-collapse" id="drawer-collapse" aria-label="Collapse navigation" title="Collapse to icons">${icon('collapse')}</button>
          <button type="button" class="drawer-icon-button" id="drawer-close" aria-label="Close navigation">${icon('close')}</button>
        </div>
      </div>
      <div class="drawer-primary-actions">
        <button type="button" class="drawer-search-trigger" id="drawer-search-trigger" aria-label="Search saved tasks and tools" aria-expanded="false" aria-controls="drawer-search-area" aria-keyshortcuts="/">${icon('search')}<span class="drawer-label">Search</span><kbd>/</kbd></button>
        <a class="drawer-new-task" href="index.html#story-command" data-drawer-link aria-label="New task">${icon('plus')}<span class="drawer-label">New task</span></a>
      </div>
      <div class="drawer-search-area" id="drawer-search-area" hidden><label class="sr-only" for="drawer-search-input">Search saved tasks, file names, assistant results, and tools</label><input id="drawer-search-input" type="search" placeholder="Search tasks, files, tools…" autocomplete="off"><p class="drawer-search-note">Search uses saved task records and available attachment metadata.</p></div>
      <div class="drawer-scroll">
        <nav class="drawer-navigation" aria-label="Main navigation"><h2 class="drawer-section-title drawer-label">Navigate</h2><div id="drawer-nav-list"></div></nav>
        <section class="drawer-recent-section" aria-labelledby="drawer-recent-heading"><div class="drawer-section-heading"><h2 id="drawer-recent-heading" class="drawer-section-title drawer-label">Recent activity</h2><a id="drawer-see-all" href="tasks.html" data-drawer-link>See all</a></div><div id="drawer-recent-list" class="drawer-recent-list"></div><p class="drawer-history-note">Independent chat transcripts and separate image/video generation histories are not stored here.</p></section>
      </div>
      <div class="drawer-footer">
        <a class="drawer-profile" href="index.html#account-controls" data-drawer-link aria-label="Account and sign-in" title="Account and sign-in"><span class="drawer-avatar">${icon('user')}</span><span class="drawer-profile-copy"><strong id="drawer-profile-name">Guest</strong><small>Account &amp; sign-in</small></span></a>
        <button type="button" class="drawer-footer-action" data-drawer-action="settings" aria-label="Settings">${icon('settings')}<span class="drawer-label">Settings</span></button>
        <button type="button" class="drawer-footer-action" data-drawer-action="help" aria-label="Help and support">${icon('help')}<span class="drawer-label">Help &amp; support</span></button>
        <p class="drawer-status" id="drawer-status" role="status" aria-live="polite"></p>
      </div>`;

    const help = document.createElement('dialog');
    help.id = 'drawer-help-dialog';
    help.className = 'drawer-dialog';
    help.setAttribute('aria-labelledby', 'drawer-help-title');
    help.innerHTML = `<form method="dialog" class="drawer-dialog-form"><div class="drawer-dialog-heading"><div><span class="eyebrow">FrameForge Studio</span><h2 id="drawer-help-title">Help &amp; support</h2></div><button class="drawer-icon-button" aria-label="Close help">${icon('close')}</button></div><p>Start a task from Home, review saved items on Tasks, or open Edit Video for the local video workspace.</p><ul><li>Tasks and assistant responses are saved in the existing task list. Sign in on Home to sync your own task records.</li><li>Attached file data and editor source media stay on this device. Re-select source media when reopening the editor.</li><li>This app does not currently store independent chat transcripts or separate image/video generation histories.</li></ul><p>There is no separate support-ticket destination in this build. Use the in-app task status and existing account/sync controls for troubleshooting.</p><div class="drawer-dialog-actions"><a href="tasks.html" data-drawer-link>Open Tasks</a><a href="editor.html" data-drawer-link>Open Edit Video</a><button class="drawer-dialog-secondary">Close</button></div></form>`;

    const rename = document.createElement('dialog');
    rename.id = 'drawer-rename-dialog';
    rename.className = 'drawer-dialog drawer-rename-dialog';
    rename.setAttribute('aria-labelledby', 'drawer-rename-title');
    rename.innerHTML = `<form id="drawer-rename-form" class="drawer-dialog-form"><div class="drawer-dialog-heading"><div><span class="eyebrow">Saved task</span><h2 id="drawer-rename-title">Rename activity</h2></div><button type="button" class="drawer-icon-button" data-close-rename aria-label="Close rename dialog">${icon('close')}</button></div><label for="drawer-rename-input">Short title</label><input id="drawer-rename-input" maxlength="80" required placeholder="Add a short title"><p class="drawer-search-note">This changes only the task’s display title, not its saved task text.</p><div class="drawer-dialog-actions"><button type="button" class="drawer-dialog-secondary" data-close-rename>Cancel</button><button type="submit" class="drawer-dialog-primary">Save title</button></div></form>`;

    document.body.append(backdrop, drawer, help, rename);
    const topbar = document.querySelector('.topbar');
    if (topbar) {
      const routeList = drawer.querySelector('#drawer-nav-list');
      navItems.forEach(item => {
        const link = document.createElement('a');
        link.className = 'drawer-nav-link';
        link.href = item.href;
        link.dataset.routeItem = 'true';
        link.dataset.drawerLink = 'true';
        link.setAttribute('aria-label', item.label);
        link.title = item.label;
        const glyph = document.createElement('span');
        glyph.className = 'drawer-nav-icon';
        glyph.innerHTML = icon(item.icon);
        const text = document.createElement('span');
        text.className = 'drawer-label';
        text.textContent = item.label;
        link.append(glyph, text);
        const current = currentRoute();
        const isActive = (current === 'index.html' && item.label === 'Home') || (current === 'tasks.html' && item.label === 'My Workspace') || (current === 'editor.html' && item.label === 'Edit Video');
        if (isActive) { link.classList.add('active'); link.setAttribute('aria-current', 'page'); }
        routeList.append(link);
      });
    }

    injectHeaderControl();
    document.body.classList.add('has-navigation-drawer');
    if (readPrefs().desktopCollapsed) drawer.classList.add('is-collapsed');
    renderRecent();
    updateProfile();
    bindInteractions();
    if (location.hash === '#open-settings' && currentRoute() === 'index.html') {
      window.setTimeout(() => {
        document.getElementById('settings-button')?.click();
        history.replaceState(null, '', `${location.pathname}${location.search}`);
      }, 0);
    }
  }

  function updateProfile() {
    const profile = document.getElementById('drawer-profile-name');
    if (!profile) return;
    const email = window.FrameforgeFirebase?.user?.email;
    let displayName = '';
    try { displayName = localStorage.getItem('frameforge.username') || ''; } catch {}
    profile.textContent = email || displayName || 'Guest';
  }

  function bindInteractions() {
    const drawer = document.getElementById('nav-drawer');
    const collapse = document.getElementById('drawer-collapse');
    const searchButton = document.getElementById('drawer-search-trigger');
    const searchArea = document.getElementById('drawer-search-area');
    const searchInput = document.getElementById('drawer-search-input');

    document.getElementById('drawer-close')?.addEventListener('click', () => closeDrawer());
    collapse?.addEventListener('click', () => {
      const compact = !drawer.classList.contains('is-collapsed');
      drawer.classList.toggle('is-collapsed', compact);
      collapse.innerHTML = icon(compact ? 'expand' : 'collapse');
      collapse.setAttribute('aria-label', compact ? 'Expand navigation' : 'Collapse navigation');
      collapse.title = compact ? 'Expand navigation' : 'Collapse to icons';
      persistCollapsed(compact);
    });
    if (drawer?.classList.contains('is-collapsed') && collapse) {
      collapse.innerHTML = icon('expand');
      collapse.setAttribute('aria-label', 'Expand navigation');
      collapse.title = 'Expand navigation';
    }

    searchButton?.addEventListener('click', () => {
      searchOpen = !searchOpen;
      searchArea.hidden = !searchOpen;
      searchButton.setAttribute('aria-expanded', String(searchOpen));
      drawer.classList.toggle('search-expanded', searchOpen);
      if (searchOpen) searchInput.focus();
      else { searchInput.value = ''; searchQuery = ''; renderRecent(); }
    });
    searchInput?.addEventListener('input', () => { searchQuery = searchInput.value; renderRecent(); });

    drawer?.addEventListener('click', async event => {
      const action = event.target.closest('[data-drawer-action]');
      if (action) {
        event.preventDefault();
        const operation = action.dataset.drawerAction;
        if (operation === 'rename') {
          action.closest('details')?.removeAttribute('open');
          showRename(action.dataset.taskId);
        } else if (operation === 'delete') {
          action.closest('details')?.removeAttribute('open');
          await performDelete(action.dataset.taskId);
        } else if (operation === 'settings') {
          closeDrawer(false);
          if (currentRoute() === 'index.html' && document.getElementById('settings-button')) document.getElementById('settings-button').click();
          else location.href = 'index.html#open-settings';
        } else if (operation === 'help') {
          const dialog=document.getElementById('drawer-help-dialog'); suspendDrawerForDialog(dialog); dialog?.showModal();
        }
        return;
      }
      const link = event.target.closest('[data-drawer-link]');
      if (link) closeDrawer(false);
    });

    document.getElementById('drawer-rename-form')?.addEventListener('submit', async event => {
      event.preventDefault();
      const input = document.getElementById('drawer-rename-input');
      try {
        const result = await window.FrameforgeTasks?.renameHistory(selectedRenameId, input.value);
        if (!result) throw new Error('Task actions are still loading. Try again in a moment.');
        document.getElementById('drawer-rename-dialog')?.close();
        renderRecent();
        if (result.syncError) setStatus(`Title saved on this device, but cloud sync failed: ${result.syncError}`, true);
        else if (result.localOnly) setStatus('Title saved on this device only; this task is not in the synced account list.');
        else setStatus('Task title updated.');
      } catch (error) { setStatus(error.message || 'The title could not be saved.', true); }
    });
    document.querySelectorAll('[data-close-rename]').forEach(button => button.addEventListener('click', () => document.getElementById('drawer-rename-dialog')?.close()));

    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && drawer?.classList.contains('is-open') && !document.querySelector('dialog[open]')) { closeDrawer(); return; }
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
        event.preventDefault();
        if (!drawer?.classList.contains('is-open')) openDrawer();
        if (!searchOpen) searchButton?.click();
        else searchInput?.focus();
        requestAnimationFrame(() => searchInput?.focus());
      }
      if (event.key === 'Tab' && drawer?.classList.contains('is-open') && !document.querySelector('dialog[open]')) {
        const focusable = [...drawer.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),summary,[tabindex]:not([tabindex="-1"])')].filter(el => !el.hidden && el.getClientRects().length > 0 && (!el.closest('details:not([open])') || (el.matches('summary') && el.parentElement?.tagName === 'DETAILS')));
        if (!focusable.length) { event.preventDefault(); document.getElementById('drawer-close')?.focus(); return; }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    window.addEventListener('frameforge-cloud-tasks', renderRecent);
    window.addEventListener('frameforge-tasks-updated', renderRecent);
    window.addEventListener('frameforge-editor-project', event => { editorCloudProject = event.detail || null; renderRecent(); });
    window.addEventListener('frameforge-auth-state', updateProfile);
    window.addEventListener('frameforge-settings-saved', updateProfile);

    ['drawer-help-dialog','drawer-rename-dialog'].forEach(id=>document.getElementById(id)?.addEventListener('close',()=>restoreDrawerAfterDialog()));
    document.getElementById('drawer-help-dialog')?.addEventListener('click', event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
      if (event.target.closest('[data-drawer-link]')) event.currentTarget.close();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
