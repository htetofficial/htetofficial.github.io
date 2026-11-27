// ===================================================================
// Htet Browser UI Script — Chromium Edition
// ===================================================================

document.addEventListener('DOMContentLoaded', async () => {
  // State
  let currentTabs = [];
  let currentActiveTabId = null;
  let currentLayout = 'horizontal';
  let activeModal = null;

  // DOM Elements
  const omniboxInput = document.getElementById('omnibox-input');
  const vOmniboxInput = document.getElementById('v-omnibox-input');
  const tabsList = document.getElementById('tabs-list');
  const vTabsList = document.getElementById('v-tabs-list');
  const btnBack = document.getElementById('btn-back');
  const btnForward = document.getElementById('btn-forward');
  const btnReload = document.getElementById('btn-reload');
  const btnHome = document.getElementById('btn-home');
  const btnStar = document.getElementById('btn-star');
  const btnNewTab = document.getElementById('btn-new-tab');
  const btnLayoutToggle = document.getElementById('btn-layout-toggle');
  const btnTabsOverview = document.getElementById('btn-tabs-overview');
  const btnDictHUD = document.getElementById('btn-dictionary-hud');
  const btnBookmarks = document.getElementById('btn-bookmarks');
  const btnHistory = document.getElementById('btn-history');
  const btnSettings = document.getElementById('btn-settings');

  // Vertical elements
  const vBtnBack = document.getElementById('v-btn-back');
  const vBtnForward = document.getElementById('v-btn-forward');
  const vBtnReload = document.getElementById('v-btn-reload');
  const vBtnHome = document.getElementById('v-btn-home');
  const vBtnNewTab = document.getElementById('v-btn-new-tab');
  const vBtnOverview = document.getElementById('v-btn-overview');
  const vBtnDict = document.getElementById('v-btn-dict');
  const vBtnLayout = document.getElementById('v-btn-layout');
  const vBtnSettings = document.getElementById('v-btn-settings');

  // Modals
  const modalOverview = document.getElementById('modal-tabs-overview');
  const modalDictionary = document.getElementById('modal-dictionary');
  const modalSettings = document.getElementById('modal-settings');
  const modalBookmarks = document.getElementById('modal-bookmarks');
  const modalHistory = document.getElementById('modal-history');
  const tabsGridContainer = document.getElementById('tabs-grid-container');
  const overviewTabsCount = document.getElementById('overview-tabs-count');
  const tabSearchInput = document.getElementById('tab-search-input');
  const dictSearchInput = document.getElementById('dict-search-input');
  const dictResultsContainer = document.getElementById('dict-results-container');
  const btnDictSearch = document.getElementById('btn-dict-search');
  const toast = document.getElementById('floating-toast');
  const toastMsg = document.getElementById('toast-message');

  // Load initial settings
  const settings = await window.htetAPI.getSettings();
  applyTheme(settings.theme || 'sakura');
  applyLayout(settings.layout || 'horizontal');
  if (document.getElementById('setting-layout-select')) {
    document.getElementById('setting-layout-select').value = settings.layout || 'horizontal';
  }
  if (document.getElementById('setting-search-select')) {
    document.getElementById('setting-search-select').value = settings.searchEngine || 'google';
  }
  if (document.getElementById('setting-zawgyi-toggle')) {
    document.getElementById('setting-zawgyi-toggle').checked = settings.zawgyiFix !== false;
  }
  if (document.getElementById('setting-touchid-toggle')) {
    document.getElementById('setting-touchid-toggle').checked = settings.touchIDAutoPrompt !== false;
  }
  if (document.getElementById('setting-popups-toggle')) {
    document.getElementById('setting-popups-toggle').checked = settings.allowPopups !== false;
  }
  if (document.getElementById('setting-autofill-toggle')) {
    document.getElementById('setting-autofill-toggle').checked = settings.autoFillPasswords !== false;
  }
  if (document.getElementById('setting-audio-icon-toggle')) {
    document.getElementById('setting-audio-icon-toggle').checked = settings.audioIndicator !== false;
  }
  if (document.getElementById('setting-discard-tabs-toggle')) {
    document.getElementById('setting-discard-tabs-toggle').checked = settings.autoDiscardTabs !== false;
  }
  if (document.getElementById('setting-perm-camera')) {
    document.getElementById('setting-perm-camera').value = settings.permCamera || 'ask';
  }
  if (document.getElementById('setting-perm-mic')) {
    document.getElementById('setting-perm-mic').value = settings.permMicrophone || 'ask';
  }
  if (document.getElementById('setting-perm-geo')) {
    document.getElementById('setting-perm-geo').value = settings.permGeolocation || 'ask';
  }

  // Toast Helper
  function showToast(message, duration = 2500) {
    toastMsg.textContent = message;
    toast.classList.remove('hidden');
    setTimeout(() => {
      toast.classList.add('hidden');
    }, duration);
  }

  // Theme & Layout apply
  function applyTheme(themeName) {
    document.documentElement.setAttribute('data-theme', themeName);
    document.querySelectorAll('.theme-card').forEach(card => {
      card.classList.toggle('active', card.dataset.theme === themeName);
    });
  }

  function applyLayout(mode) {
    currentLayout = mode;
    document.documentElement.setAttribute('data-layout', mode);
  }

  // Render Horizontal Tabs
  function renderTabs() {
    tabsList.innerHTML = '';
    vTabsList.innerHTML = '';

    currentTabs.forEach(tab => {
      // Horizontal Pill
      const pill = document.createElement('div');
      pill.className = `tab-pill ${tab.id === currentActiveTabId ? 'active' : ''}`;
      pill.dataset.id = tab.id;

      const favicon = document.createElement('img');
      favicon.className = 'tab-favicon';
      favicon.src = tab.favicon || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23f43f5e"><circle cx="12" cy="12" r="10"/></svg>';
      favicon.onerror = () => { favicon.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23f43f5e"><circle cx="12" cy="12" r="10"/></svg>'; };

      const title = document.createElement('span');
      title.className = 'tab-title';
      title.textContent = tab.title || 'စာမျက်နှာသစ်';

      const closeBtn = document.createElement('button');
      closeBtn.className = 'tab-close-btn';
      closeBtn.innerHTML = '✕';
      closeBtn.title = 'Close tab';
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.htetAPI.closeTab(tab.id);
      });

      pill.appendChild(favicon);
      pill.appendChild(title);
      pill.appendChild(closeBtn);

      pill.addEventListener('click', () => {
        window.htetAPI.switchTab(tab.id);
      });

      tabsList.appendChild(pill);

      // Vertical Pill
      const vPill = document.createElement('div');
      vPill.className = `v-tab-pill ${tab.id === currentActiveTabId ? 'active' : ''}`;
      vPill.dataset.id = tab.id;

      const vFavicon = favicon.cloneNode(true);
      const vTitle = title.cloneNode(true);
      const vCloseBtn = closeBtn.cloneNode(true);
      vCloseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.htetAPI.closeTab(tab.id);
      });

      vPill.appendChild(vFavicon);
      vPill.appendChild(vTitle);
      vPill.appendChild(vCloseBtn);

      vPill.addEventListener('click', () => {
        window.htetAPI.switchTab(tab.id);
      });

      vTabsList.appendChild(vPill);
    });
  }

  // Navigation state update
  function updateNavUI(state) {
    if (!state) return;
    omniboxInput.value = state.displayUrl || '';
    if (vOmniboxInput) vOmniboxInput.value = state.displayUrl || '';

    btnBack.disabled = !state.canGoBack;
    btnForward.disabled = !state.canGoForward;
    vBtnBack.disabled = !state.canGoBack;
    vBtnForward.disabled = !state.canGoForward;

    btnStar.classList.toggle('bookmarked', !!state.isBookmarked);
  }

  // Modals management
  function openModal(modalEl, name) {
    closeAllModals(false);
    activeModal = modalEl;
    modalEl.classList.remove('hidden');
    window.htetAPI.setModalState(true, name);

    if (modalEl === modalOverview) {
      renderTabsOverview();
    } else if (modalEl === modalDictionary) {
      setTimeout(() => dictSearchInput.focus(), 100);
    } else if (modalEl === modalBookmarks) {
      renderBookmarksModal();
    } else if (modalEl === modalHistory) {
      renderHistoryModal();
    }
  }

  function closeAllModals(notify = true) {
    document.querySelectorAll('.modal-backdrop').forEach(m => m.classList.add('hidden'));
    activeModal = null;
    if (notify) {
      window.htetAPI.setModalState(false);
    }
  }

  // Close buttons in modals
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeAllModals(true));
  });

  document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAllModals(true);
    });
  });

  // Omnibox submit
  function submitOmnibox(inputEl) {
    const text = inputEl.value.trim();
    if (text) {
      window.htetAPI.navigate(text);
      inputEl.blur();
    }
  }

  omniboxInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitOmnibox(omniboxInput);
  });
  vOmniboxInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitOmnibox(vOmniboxInput);
  });

  // Navigation button handlers
  btnBack.addEventListener('click', () => window.htetAPI.goBack());
  btnForward.addEventListener('click', () => window.htetAPI.goForward());
  btnReload.addEventListener('click', () => window.htetAPI.reload());
  btnHome.addEventListener('click', () => window.htetAPI.goHome());

  vBtnBack.addEventListener('click', () => window.htetAPI.goBack());
  vBtnForward.addEventListener('click', () => window.htetAPI.goForward());
  vBtnReload.addEventListener('click', () => window.htetAPI.reload());
  vBtnHome.addEventListener('click', () => window.htetAPI.goHome());

  // New tab
  btnNewTab.addEventListener('click', () => window.htetAPI.createTab('htet://startpage'));
  vBtnNewTab.addEventListener('click', () => window.htetAPI.createTab('htet://startpage'));

  // Layout toggle
  btnLayoutToggle.addEventListener('click', async () => {
    const newMode = currentLayout === 'horizontal' ? 'vertical' : 'horizontal';
    await window.htetAPI.toggleLayout(newMode);
    applyLayout(newMode);
  });
  vBtnLayout.addEventListener('click', async () => {
    await window.htetAPI.toggleLayout('horizontal');
    applyLayout('horizontal');
  });

  // Bookmark toggle
  btnStar.addEventListener('click', async () => {
    const activeTab = currentTabs.find(t => t.id === currentActiveTabId);
    if (!activeTab || !activeTab.url || activeTab.url === 'htet://startpage') return;

    const isMarked = await window.htetAPI.isBookmarked(activeTab.url);
    if (isMarked) {
      await window.htetAPI.removeBookmark(activeTab.url);
      btnStar.classList.remove('bookmarked');
      showToast('စာအုပ်မှတ် ဖယ်ရှားပြီးပါပြီ');
    } else {
      await window.htetAPI.addBookmark({ title: activeTab.title, url: activeTab.url });
      btnStar.classList.add('bookmarked');
      showToast('စာအုပ်မှတ် သိမ်းဆည်းပြီးပါပြီ 🌸');
    }
  });

  // Modal triggers
  btnTabsOverview.addEventListener('click', () => openModal(modalOverview, 'overview'));
  vBtnOverview.addEventListener('click', () => openModal(modalOverview, 'overview'));

  btnDictHUD.addEventListener('click', () => openModal(modalDictionary, 'dictionary'));
  vBtnDict.addEventListener('click', () => openModal(modalDictionary, 'dictionary'));

  btnSettings.addEventListener('click', () => openModal(modalSettings, 'settings'));
  vBtnSettings.addEventListener('click', () => openModal(modalSettings, 'settings'));

  btnBookmarks.addEventListener('click', () => openModal(modalBookmarks, 'bookmarks'));
  btnHistory.addEventListener('click', () => openModal(modalHistory, 'history'));

  // 1. All Tabs Overview
  function renderTabsOverview(filter = '') {
    tabsGridContainer.innerHTML = '';
    const filtered = currentTabs.filter(t => (t.title || '').toLowerCase().includes(filter.toLowerCase()) || (t.url || '').toLowerCase().includes(filter.toLowerCase()));

    overviewTabsCount.textContent = `Tab ${currentTabs.length} ခု ဖွင့်ထားပါသည်`;

    filtered.forEach(tab => {
      const card = document.createElement('div');
      card.className = `tab-grid-card ${tab.id === currentActiveTabId ? 'active-card' : ''}`;

      card.innerHTML = `
        <div class="card-header-row">
          <img class="tab-favicon" src="${tab.favicon || 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="%23f43f5e"><circle cx="12" cy="12" r="10"/></svg>'}" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'%23f43f5e\'><circle cx=\'12\' cy=\'12\' r=\'10\'/></svg>'">
          <span class="card-title">${tab.title || 'စာမျက်နှာသစ်'}</span>
          <button class="tab-close-btn" data-close-tab="${tab.id}">✕</button>
        </div>
        <div class="card-url">${tab.url === 'htet://startpage' ? 'ပင်မစာမျက်နှာ' : tab.url}</div>
        ${tab.id === currentActiveTabId ? '<span class="card-badge">Active</span>' : ''}
      `;

      card.addEventListener('click', (e) => {
        if (e.target.dataset.closeTab) {
          e.stopPropagation();
          window.htetAPI.closeTab(e.target.dataset.closeTab);
          return;
        }
        window.htetAPI.switchTab(tab.id);
        closeAllModals(true);
      });

      tabsGridContainer.appendChild(card);
    });
  }

  tabSearchInput.addEventListener('input', (e) => {
    renderTabsOverview(e.target.value);
  });

  document.getElementById('btn-overview-new-tab').addEventListener('click', () => {
    window.htetAPI.createTab('htet://startpage');
    closeAllModals(true);
  });

  // 2. Myanmar Dictionary HUD Search
  async function performDictSearch() {
    const q = dictSearchInput.value.trim();
    if (!q) return;
    dictResultsContainer.innerHTML = '<div class="dict-empty-state">ရှာဖွေနေပါသည်... 🌸</div>';

    const results = await window.htetAPI.searchDictionary(q);
    if (!results || results.length === 0) {
      dictResultsContainer.innerHTML = `<div class="dict-empty-state">"${q}" အတွက် အဘိဓာန်တွင် ရှာမတွေ့ပါ</div>`;
      return;
    }

    dictResultsContainer.innerHTML = '';
    results.forEach(item => {
      const entry = document.createElement('div');
      entry.className = 'dict-entry-card';
      entry.innerHTML = `
        <div class="dict-word-head">
          <span class="dict-word">${item.word}</span>
          ${item.pos ? `<span class="dict-pos">${item.pos}</span>` : ''}
        </div>
        <div class="dict-def">${item.definition || item.meaning || item.trans || ''}</div>
      `;
      dictResultsContainer.appendChild(entry);
    });
  }

  btnDictSearch.addEventListener('click', performDictSearch);
  dictSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') performDictSearch();
  });

  // 3. Settings Interactions
  document.querySelectorAll('.theme-card').forEach(card => {
    card.addEventListener('click', async () => {
      const theme = card.dataset.theme;
      applyTheme(theme);
      await window.htetAPI.saveSettings({ theme });
      showToast(`${card.querySelector('.theme-name').textContent} ရွေးချယ်ပြီးပါပြီ 🌸`);
    });
  });

  document.getElementById('setting-layout-select').addEventListener('change', async (e) => {
    const layout = e.target.value;
    applyLayout(layout);
    await window.htetAPI.saveSettings({ layout });
  });

  document.getElementById('setting-search-select').addEventListener('change', async (e) => {
    const searchEngine = e.target.value;
    await window.htetAPI.saveSettings({ searchEngine });
    showToast('ရှာဖွေရေးအင်ဂျင် ပြောင်းလဲပြီးပါပြီ');
  });

  document.getElementById('setting-zawgyi-toggle').addEventListener('change', async (e) => {
    const zawgyiFix = e.target.checked;
    await window.htetAPI.saveSettings({ zawgyiFix });
    showToast(zawgyiFix ? 'Zawgyi Auto Fixer ဖွင့်ထားပါသည်' : 'Zawgyi Auto Fixer ပိတ်ထားပါသည်');
  });

  document.getElementById('btn-clear-data').addEventListener('click', async () => {
    if (confirm('ကြည့်ရှုခဲ့သည့် မှတ်တမ်းအားလုံးကို ရှင်းလင်းလိုပါသလား?')) {
      await window.htetAPI.clearHistory();
      showToast('အချက်အလက်များ အောင်မြင်စွာ ရှင်းလင်းပြီးပါပြီ 🗑️');
    }
  });

  const touchidToggle = document.getElementById('setting-touchid-toggle');
  if (touchidToggle) {
    touchidToggle.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ touchIDAutoPrompt: e.target.checked });
      showToast(e.target.checked ? 'Touch ID Auto-Prompt ဖွင့်ထားပါသည်' : 'Touch ID Auto-Prompt ပိတ်ထားပါသည်');
    });
  }

  const popupsToggle = document.getElementById('setting-popups-toggle');
  if (popupsToggle) {
    popupsToggle.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ allowPopups: e.target.checked });
      showToast(e.target.checked ? 'Popup ဝင်းဒိုးများ ခွင့်ပြုထားပါသည်' : 'Popup ဝင်းဒိုးများ ပိတ်ထားပါသည်');
    });
  }

  const autofillToggle = document.getElementById('setting-autofill-toggle');
  if (autofillToggle) {
    autofillToggle.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ autoFillPasswords: e.target.checked });
      showToast(e.target.checked ? 'Password Auto-fill စနစ် ဖွင့်ထားပါသည်' : 'Password Auto-fill စနစ် ပိတ်ထားပါသည်');
    });
  }

  const audioIconToggle = document.getElementById('setting-audio-icon-toggle');
  if (audioIconToggle) {
    audioIconToggle.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ audioIndicator: e.target.checked });
      showToast('Tab Audio Indicator ပြောင်းလဲပြီးပါပြီ');
    });
  }

  const discardTabsToggle = document.getElementById('setting-discard-tabs-toggle');
  if (discardTabsToggle) {
    discardTabsToggle.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ autoDiscardTabs: e.target.checked });
      showToast('RAM Memory ချွေတာရေး စနစ် ပြောင်းလဲပြီးပါပြီ');
    });
  }

  const permCam = document.getElementById('setting-perm-camera');
  if (permCam) {
    permCam.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ permCamera: e.target.value });
      showToast('Camera Permission ပြောင်းလဲပြီးပါပြီ');
    });
  }

  const permMic = document.getElementById('setting-perm-mic');
  if (permMic) {
    permMic.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ permMicrophone: e.target.value });
      showToast('Microphone Permission ပြောင်းလဲပြီးပါပြီ');
    });
  }

  const permGeo = document.getElementById('setting-perm-geo');
  if (permGeo) {
    permGeo.addEventListener('change', async (e) => {
      await window.htetAPI.saveSettings({ permGeolocation: e.target.value });
      showToast('Location Permission ပြောင်းလဲပြီးပါပြီ');
    });
  }

  // Passkey Modal Elements & Handlers
  const modalPasskeyPrompt = document.getElementById('modal-passkey-prompt');
  const passkeyUserEmail = document.getElementById('passkey-user-email');
  const btnPasskeyTouchID = document.getElementById('btn-passkey-touchid');
  const btnPasskeyPassword = document.getElementById('btn-passkey-password');
  const btnPasskeyPhone = document.getElementById('btn-passkey-phone');
  const btnPasskeyTryAnother = document.getElementById('btn-passkey-try-another');

  if (btnPasskeyTouchID) {
    btnPasskeyTouchID.addEventListener('click', async () => {
      showToast('Touch ID စစ်ဆေးနေပါသည်...');
      const res = await window.htetAPI.triggerTouchID();
      if (res && res.success) {
        showToast('Touch ID အတည်ပြုမှု အောင်မြင်ပါသည်! 🌸');
        closeAllModals(true);
      } else {
        showToast(res?.error || 'Touch ID အတည်ပြုမှု မအောင်မြင်ပါ');
      }
    });
  }

  if (btnPasskeyPassword) {
    btnPasskeyPassword.addEventListener('click', async () => {
      showToast('Password ဖြင့် ဝင်ရန် ပြောင်းလဲနေပါသည်...');
      const ok = await window.htetAPI.switchAuthMethod('password');
      if (ok) {
        showToast('Password စာမျက်နှာသို့ ပြောင်းလဲပြီးပါပြီ 🔑');
      }
      closeAllModals(true);
    });
  }

  if (btnPasskeyPhone) {
    btnPasskeyPhone.addEventListener('click', async () => {
      showToast('ဖုန်းသို့ အတည်ပြုချက် ပို့ဆောင်နေပါသည်...');
      const ok = await window.htetAPI.switchAuthMethod('phone');
      if (ok) {
        showToast('ဖုန်းသို့ Google Prompt ပေးပို့ပြီးပါပြီ 📱');
      }
      closeAllModals(true);
    });
  }

  if (btnPasskeyTryAnother) {
    btnPasskeyTryAnother.addEventListener('click', async () => {
      await window.htetAPI.switchAuthMethod('try_another');
      closeAllModals(true);
    });
  }

  // 4. Bookmarks Modal
  async function renderBookmarksModal() {
    const container = document.getElementById('bookmarks-list-container');
    container.innerHTML = '';
    const bms = await window.htetAPI.getBookmarks();
    if (!bms || bms.length === 0) {
      container.innerHTML = '<div class="dict-empty-state">စာအုပ်မှတ်များ မရှိသေးပါ</div>';
      return;
    }
    bms.forEach(bm => {
      const row = document.createElement('div');
      row.className = 'list-item-row';
      row.innerHTML = `
        <div class="list-item-info">
          <span class="list-item-title">${bm.title || bm.url}</span>
          <span class="list-item-url">${bm.url}</span>
        </div>
        <button class="btn-text-danger" data-remove-url="${bm.url}">ဖျက်ရန်</button>
      `;
      row.addEventListener('click', (e) => {
        if (e.target.dataset.removeUrl) {
          e.stopPropagation();
          window.htetAPI.removeBookmark(bm.url).then(renderBookmarksModal);
          return;
        }
        window.htetAPI.navigate(bm.url);
        closeAllModals(true);
      });
      container.appendChild(row);
    });
  }

  // 5. History Modal
  async function renderHistoryModal() {
    const container = document.getElementById('history-list-container');
    container.innerHTML = '';
    const list = await window.htetAPI.getHistory();
    if (!list || list.length === 0) {
      container.innerHTML = '<div class="dict-empty-state">မှတ်တမ်းများ မရှိသေးပါ</div>';
      return;
    }
    list.slice(0, 100).forEach(item => {
      const row = document.createElement('div');
      row.className = 'list-item-row';
      const timeStr = item.timestamp ? new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
      row.innerHTML = `
        <div class="list-item-info">
          <span class="list-item-title">${item.title || item.url}</span>
          <span class="list-item-url">${item.url} • ${timeStr}</span>
        </div>
        <button class="btn-text-danger" data-remove-hist="${item.url}">ဖျက်</button>
      `;
      row.addEventListener('click', (e) => {
        if (e.target.dataset.removeHist) {
          e.stopPropagation();
          window.htetAPI.removeHistoryItem(item.url).then(renderHistoryModal);
          return;
        }
        window.htetAPI.navigate(item.url);
        closeAllModals(true);
      });
      container.appendChild(row);
    });
  }

  document.getElementById('btn-history-clear-all').addEventListener('click', async () => {
    await window.htetAPI.clearHistory();
    renderHistoryModal();
    showToast('သမိုင်းမှတ်တမ်း အားလုံး ရှင်းလင်းပြီးပါပြီ');
  });

  // Global Keyboard Shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllModals(true);
    }
  });

  // IPC Event Listeners from Main Process
  window.htetAPI.onTabCreated((tab) => {
    currentTabs.push(tab);
    renderTabs();
  });

  window.htetAPI.onTabUpdated((tab) => {
    const idx = currentTabs.findIndex(t => t.id === tab.id);
    if (idx !== -1) {
      currentTabs[idx] = tab;
      renderTabs();
    }
    if (activeModal === modalOverview) {
      renderTabsOverview(tabSearchInput.value);
    }
  });

  window.htetAPI.onTabClosed(({ id }) => {
    currentTabs = currentTabs.filter(t => t.id !== id);
    renderTabs();
    if (activeModal === modalOverview) {
      renderTabsOverview(tabSearchInput.value);
    }
  });

  window.htetAPI.onTabSwitched(({ id, nav }) => {
    currentActiveTabId = id;
    renderTabs();
    updateNavUI(nav);
  });

  window.htetAPI.onNavStateChanged((state) => {
    updateNavUI(state);
  });

  window.htetAPI.onLayoutChanged((mode) => {
    applyLayout(mode);
  });

  window.htetAPI.onTriggerAction((action) => {
    const actType = typeof action === 'string' ? action : action?.action;
    const actPayload = typeof action === 'object' ? action : {};

    if (actType === 'showPasskeyPrompt') {
      if (passkeyUserEmail && actPayload.email) {
        passkeyUserEmail.textContent = actPayload.email;
      }
      openModal(modalPasskeyPrompt, 'passkey');
      showToast('Passkey & Biometric အတည်ပြုချက် ရောက်ရှိပါသည် 🌸');
      return;
    }

    switch (actType) {
      case 'openTabOverview':
        openModal(modalOverview, 'overview');
        break;
      case 'openDictionary':
        openModal(modalDictionary, 'dictionary');
        break;
      case 'openSettings':
      case 'openAbout':
        openModal(modalSettings, 'settings');
        break;
      case 'openBookmarks':
        openModal(modalBookmarks, 'bookmarks');
        break;
      case 'openHistory':
        openModal(modalHistory, 'history');
        break;
      case 'toggleBookmark':
        btnStar.click();
        break;
    }
  });

  // Initialize tabs from backend
  currentTabs = await window.htetAPI.getTabs();
  renderTabs();
});
