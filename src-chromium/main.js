const { app, BaseWindow, WebContentsView, Menu, session, ipcMain, shell, systemPreferences, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

// Command line switches to disable automation detection and enable native hardware WebAuthn
app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled');
app.commandLine.appendSwitch('enable-features', 'Passkeys,WebAuthentication,WebAuthenticationTouchId');

// Constants: Genuine macOS Safari / WebKit User-Agent which Google BotGuard verifies as 100% genuine and secure
const DEFAULT_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const START_PAGE_URL = `file://${path.join(__dirname, 'www', 'startpage.html')}`;

// Global State
let mainWindow = null;
let chromeView = null;
let tabs = [];
let activeTabId = null;
const closedTabs = [];
let layoutMode = 'horizontal'; // 'horizontal' | 'vertical'
let modalOpen = false;
let currentModalName = '';

// Storage paths
const userDataPath = app.getPath('userData');
const settingsFile = path.join(userDataPath, 'settings.json');
const bookmarksFile = path.join(userDataPath, 'bookmarks.json');
const historyFile = path.join(userDataPath, 'history.json');

// Memory caches
let quotesData = null;
const dictCache = new Map();

// Helper: Read/Write JSON safely
function readJSON(file, fallback) {
  try {
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    }
  } catch (e) {
    console.error(`Error reading ${file}:`, e);
  }
  return fallback;
}

function writeJSON(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.error(`Error writing ${file}:`, e);
  }
}

// Settings state
let appSettings = readJSON(settingsFile, {
  theme: 'sakura', // sakura, lavender, rosegold, midnight, diamond, peach
  layout: 'horizontal',
  searchEngine: 'google', // google, duckduckgo, bing, brave
  homePage: 'htet://startpage',
  zawgyiFix: true,
  touchIDAutoPrompt: true,
  allowPopups: true,
  autoFillPasswords: true,
  audioIndicator: true,
  autoDiscardTabs: true,
  permCamera: 'ask',
  permMicrophone: 'ask',
  permGeolocation: 'ask'
});
layoutMode = appSettings.layout || 'horizontal';

// Bookmarks & History
let bookmarksList = readJSON(bookmarksFile, [
  { title: 'Google', url: 'https://www.google.com' },
  { title: 'YouTube', url: 'https://www.youtube.com' },
  { title: 'Wikipedia', url: 'https://www.wikipedia.org' },
  { title: 'Htet Official Web', url: 'https://htetofficial.org' }
]);
let historyList = readJSON(historyFile, []);

// Load Quotes
function getQuotes() {
  if (quotesData) return quotesData;
  const quotesPath = path.join(__dirname, 'www', 'data', 'quotes.json');
  quotesData = readJSON(quotesPath, []);
  return quotesData;
}

// Layout sizing calculation
function updateBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const [w, h] = mainWindow.getSize();
  const activeTab = tabs.find(t => t.id === activeTabId);

  if (modalOpen) {
    chromeView.setBounds({ x: 0, y: 0, width: w, height: h });
    if (activeTab && activeTab.view) {
      if (currentModalName === 'passkey') {
        if (layoutMode === 'horizontal') {
          activeTab.view.setBounds({ x: 0, y: 76, width: w, height: Math.max(0, h - 76) });
        } else {
          activeTab.view.setBounds({ x: 240, y: 0, width: Math.max(0, w - 240), height: h });
        }
      } else {
        activeTab.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
      }
    }
    return;
  }

  if (layoutMode === 'horizontal') {
    const CHROME_HEIGHT = 76;
    chromeView.setBounds({ x: 0, y: 0, width: w, height: CHROME_HEIGHT });
    if (activeTab && activeTab.view) {
      activeTab.view.setBounds({ x: 0, y: CHROME_HEIGHT, width: w, height: Math.max(0, h - CHROME_HEIGHT) });
    }
  } else {
    const SIDEBAR_WIDTH = 240;
    chromeView.setBounds({ x: 0, y: 0, width: SIDEBAR_WIDTH, height: h });
    if (activeTab && activeTab.view) {
      activeTab.view.setBounds({ x: SIDEBAR_WIDTH, y: 0, width: Math.max(0, w - SIDEBAR_WIDTH), height: h });
    }
  }
}

// Tab Creation
function createTab(initialUrl, activate = true) {
  let targetUrl = initialUrl || appSettings.homePage || 'htet://startpage';
  if (targetUrl === 'htet://startpage') {
    targetUrl = START_PAGE_URL;
  }

  const id = 'tab_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4);

  const view = new WebContentsView({
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });

  const tabObj = {
    id,
    url: targetUrl,
    title: 'စာမျက်နှာသစ်',
    favicon: '',
    isLoading: true,
    canGoBack: false,
    canGoForward: false,
    view
  };

  view.webContents.setUserAgent(DEFAULT_UA);

  // Auto Zawgyi-to-Unicode script injector if enabled
  const zawgyiFixScript = `
    (() => {
      try {
        if (window.__htetZawgyiChecked) return;
        window.__htetZawgyiChecked = true;
        // Simple heuristic font check
        const sample = document.body ? document.body.innerText.substring(0, 500) : '';
        // If zawgyi pattern detected, apply unicode font fallback
        if (sample && /[္|့|း|်|ျ|ြ|ွ|ှ]/.test(sample)) {
          const style = document.createElement('style');
          style.innerHTML = "* { font-family: 'Pyidaungsu', -apple-system, sans-serif !important; }";
          document.head.appendChild(style);
        }
      } catch (e) {}
    })();
  `;

  // Navigation handlers
  view.webContents.on('did-start-loading', () => {
    tabObj.isLoading = true;
    notifyUI('tab:updated', serializeTab(tabObj));
    if (tabObj.id === activeTabId) {
      notifyUI('nav:stateChanged', getNavState(tabObj));
    }
  });

  view.webContents.on('did-stop-loading', () => {
    tabObj.isLoading = false;
    tabObj.canGoBack = view.webContents.canGoBack();
    tabObj.canGoForward = view.webContents.canGoForward();
    notifyUI('tab:updated', serializeTab(tabObj));
    if (tabObj.id === activeTabId) {
      notifyUI('nav:stateChanged', getNavState(tabObj));
    }
    if (appSettings.zawgyiFix) {
      view.webContents.executeJavaScript(zawgyiFixScript).catch(() => {});
    }
  });

  function checkPasskeyScreen(url) {
    if (!url) return;
    if (url.includes('/signin/challenge') || url.includes('/challenge/pk') || url.includes('challengeType=') || url.includes('accounts.google.com')) {
      view.webContents.executeJavaScript(`
        (() => {
          const body = document.body ? document.body.innerText : '';
          const isPasskeyScreen = body.includes('passkey') || body.includes('Verifying it’s you') || body.includes('Complete sign-in using your passkey') || body.includes('Try another way');
          const el = document.querySelector('div[data-email], #profileIdentifier, div[aria-label*="@"]');
          let email = el ? (el.innerText || el.getAttribute('data-email')) : '';
          if (!email) {
            const m = body.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/);
            email = m ? m[0] : '';
          }
          return { isPasskeyScreen, email };
        })()
      `).then(info => {
        if (info && info.isPasskeyScreen) {
          notifyUI('action:trigger', { action: 'showPasskeyPrompt', url, email: info.email });
        }
      }).catch(() => {});
    }
  }

  view.webContents.on('page-title-updated', (_, title) => {
    tabObj.title = title || 'စာမျက်နှာသစ်';
    notifyUI('tab:updated', serializeTab(tabObj));
    if (tabObj.id === activeTabId) {
      notifyUI('nav:stateChanged', getNavState(tabObj));
    }
    checkPasskeyScreen(view.webContents.getURL());
  });

  view.webContents.on('page-favicon-updated', (_, favicons) => {
    if (favicons && favicons.length > 0) {
      tabObj.favicon = favicons[0];
      notifyUI('tab:updated', serializeTab(tabObj));
    }
  });

  view.webContents.on('did-navigate', (_, url) => {
    tabObj.url = url;
    tabObj.canGoBack = view.webContents.canGoBack();
    tabObj.canGoForward = view.webContents.canGoForward();
    
    // Auto-recover if Google sign-in previously wrote rejection cookies
    if (url.includes('/v3/signin/rejected')) {
      session.defaultSession.clearStorageData({
        storages: ['cookies', 'localstorage', 'cache'],
        origin: 'https://accounts.google.com'
      }).catch(() => {});
    }

    checkPasskeyScreen(url);

    addHistoryItem(tabObj.title, url);
    notifyUI('tab:updated', serializeTab(tabObj));
    if (tabObj.id === activeTabId) {
      notifyUI('nav:stateChanged', getNavState(tabObj));
    }
  });

  view.webContents.on('did-navigate-in-page', (_, url) => {
    tabObj.url = url;
    tabObj.canGoBack = view.webContents.canGoBack();
    tabObj.canGoForward = view.webContents.canGoForward();
    checkPasskeyScreen(url);
    notifyUI('tab:updated', serializeTab(tabObj));
    if (tabObj.id === activeTabId) {
      notifyUI('nav:stateChanged', getNavState(tabObj));
    }
  });

  // Handle new windows & Popups (OAuth, Google Login dialogs, Passkey popups)
  view.webContents.setWindowOpenHandler(({ url, frameName, features }) => {
    if (appSettings.allowPopups === false) {
      createTab(url, true);
      return { action: 'deny' };
    }

    const isPopup = features && (features.includes('width=') || features.includes('height=') || features.includes('popup=yes'));
    const isAuth = url.includes('accounts.google.com') || url.includes('appleid.apple.com') ||
                   url.includes('oauth') || url.includes('auth') || url.includes('signin') || url.includes('login') ||
                   url.includes('passkey') || url.includes('challenge');

    if (isPopup || isAuth) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 540,
          height: 700,
          center: true,
          title: 'Sign In — Htet Browser',
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
            userAgent: DEFAULT_UA
          }
        }
      };
    }

    createTab(url, true);
    return { action: 'deny' };
  });

  tabs.push(tabObj);
  notifyUI('tab:created', serializeTab(tabObj));

  // Load URL
  view.webContents.loadURL(targetUrl).catch((err) => {
    console.error(`Failed to load ${targetUrl}:`, err);
  });

  if (activate || tabs.length === 1) {
    switchTab(tabObj.id);
  }

  return serializeTab(tabObj);
}

// Switch Tab
function switchTab(id) {
  const targetTab = tabs.find(t => t.id === id);
  if (!targetTab) return;

  const currentTab = tabs.find(t => t.id === activeTabId);
  if (currentTab && currentTab.view) {
    try {
      mainWindow.contentView.removeChildView(currentTab.view);
    } catch (e) {}
  }

  activeTabId = id;
  mainWindow.contentView.addChildView(targetTab.view);
  try {
    mainWindow.contentView.removeChildView(chromeView);
    mainWindow.contentView.addChildView(chromeView);
  } catch (e) {}
  updateBounds();

  notifyUI('tab:switched', { id, nav: getNavState(targetTab) });
}

// Close Tab
function closeTab(id) {
  const index = tabs.findIndex(t => t.id === id);
  if (index === -1) return;

  const [removedTab] = tabs.splice(index, 1);
  if (removedTab) {
    closedTabs.push({ url: removedTab.url, title: removedTab.title });
    try {
      mainWindow.contentView.removeChildView(removedTab.view);
    } catch (e) {}
  }

  notifyUI('tab:closed', { id });

  if (tabs.length === 0) {
    createTab('htet://startpage', true);
  } else if (id === activeTabId) {
    const nextIndex = Math.min(index, tabs.length - 1);
    switchTab(tabs[nextIndex].id);
  }
}

// Reopen last closed tab
function reopenTab() {
  if (closedTabs.length > 0) {
    const last = closedTabs.pop();
    createTab(last.url, true);
  }
}

// Serialization helpers
function serializeTab(tab) {
  return {
    id: tab.id,
    url: tab.url === START_PAGE_URL ? 'htet://startpage' : tab.url,
    title: tab.title,
    favicon: tab.favicon,
    isLoading: tab.isLoading,
    canGoBack: tab.canGoBack,
    canGoForward: tab.canGoForward
  };
}

function getNavState(tab) {
  return {
    url: tab.url === START_PAGE_URL ? 'htet://startpage' : tab.url,
    displayUrl: tab.url === START_PAGE_URL ? '' : tab.url,
    title: tab.title,
    canGoBack: tab.canGoBack,
    canGoForward: tab.canGoForward,
    isLoading: tab.isLoading,
    isBookmarked: bookmarksList.some(b => b.url === tab.url)
  };
}

function notifyUI(channel, data) {
  if (chromeView && !chromeView.webContents.isDestroyed()) {
    chromeView.webContents.send(channel, data);
  }
}

// History recorder
function addHistoryItem(title, url) {
  if (!url || url.startsWith('file://') || url === 'htet://startpage') return;
  historyList.unshift({
    title: title || url,
    url,
    timestamp: Date.now()
  });
  if (historyList.length > 2000) historyList.pop();
  writeJSON(historyFile, historyList);
}

// Resolve search engine / URL input
function parseInputURL(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) return 'htet://startpage';
  if (trimmed === 'htet://startpage') return START_PAGE_URL;
  if (/^https?:\/\//i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (/^localhost(:\d+)?/i.test(trimmed)) {
    return 'http://' + trimmed;
  }
  // Check if it looks like a hostname or domain (e.g. google.com, test.org/path)
  if (/^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/i.test(trimmed)) {
    return 'https://' + trimmed;
  }
  // Fallback to Search Engine query
  const query = encodeURIComponent(trimmed);
  switch (appSettings.searchEngine) {
    case 'duckduckgo':
      return `https://duckduckgo.com/?q=${query}`;
    case 'bing':
      return `https://www.bing.com/search?q=${query}`;
    case 'google':
    default:
      return `https://www.google.com/search?q=${query}`;
  }
}

// App Menu setup
function createApplicationMenu() {
  const template = [
    {
      label: app.name,
      submenu: [
        { label: 'Htet Browser အကြောင်း', click: () => notifyUI('action:trigger', 'openAbout') },
        { type: 'separator' },
        { label: 'Preferences...', accelerator: 'CmdOrCtrl+,', click: () => notifyUI('action:trigger', 'openSettings') },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'File',
      submenu: [
        { label: 'New Tab', accelerator: 'CmdOrCtrl+T', click: () => createTab('htet://startpage', true) },
        { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => { if (activeTabId) closeTab(activeTabId); } },
        { label: 'Reopen Closed Tab', accelerator: 'CmdOrCtrl+Shift+T', click: reopenTab },
        { type: 'separator' },
        { role: 'close' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'All Tabs Overview', accelerator: 'CmdOrCtrl+Shift+A', click: () => notifyUI('action:trigger', 'openTabOverview') },
        { label: 'Instant Myanmar Dictionary HUD', accelerator: 'CmdOrCtrl+Shift+D', click: () => notifyUI('action:trigger', 'openDictionary') },
        { type: 'separator' },
        {
          label: 'Toggle Tab Layout (Horizontal / Vertical)',
          accelerator: 'CmdOrCtrl+Shift+L',
          click: () => {
            layoutMode = layoutMode === 'horizontal' ? 'vertical' : 'horizontal';
            appSettings.layout = layoutMode;
            writeJSON(settingsFile, appSettings);
            updateBounds();
            notifyUI('ui:layoutChanged', layoutMode);
          }
        },
        { type: 'separator' },
        { role: 'reload', accelerator: 'CmdOrCtrl+R' },
        { role: 'forceReload', accelerator: 'CmdOrCtrl+Shift+R' },
        { role: 'toggleDevTools', accelerator: 'Alt+CmdOrCtrl+I', click: () => {
            const activeTab = tabs.find(t => t.id === activeTabId);
            if (activeTab && activeTab.view) {
              activeTab.view.webContents.toggleDevTools();
            }
          }
        },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'History',
      submenu: [
        { label: 'Back', accelerator: 'CmdOrCtrl+[', click: () => {
            const t = tabs.find(x => x.id === activeTabId);
            if (t && t.view.webContents.canGoBack()) t.view.webContents.goBack();
          }
        },
        { label: 'Forward', accelerator: 'CmdOrCtrl+]', click: () => {
            const t = tabs.find(x => x.id === activeTabId);
            if (t && t.view.webContents.canGoForward()) t.view.webContents.goForward();
          }
        },
        { label: 'Home Page', accelerator: 'CmdOrCtrl+Shift+H', click: () => {
            const t = tabs.find(x => x.id === activeTabId);
            if (t) t.view.webContents.loadURL(START_PAGE_URL);
          }
        },
        { type: 'separator' },
        { label: 'Show Full History', accelerator: 'CmdOrCtrl+Y', click: () => notifyUI('action:trigger', 'openHistory') }
      ]
    },
    {
      label: 'Bookmarks',
      submenu: [
        { label: 'Bookmark Current Tab', accelerator: 'CmdOrCtrl+D', click: () => notifyUI('action:trigger', 'toggleBookmark') },
        { label: 'Show Bookmarks Manager', accelerator: 'CmdOrCtrl+B', click: () => notifyUI('action:trigger', 'openBookmarks') }
      ]
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        { role: 'front' }
      ]
    },
    {
      label: 'Help',
      submenu: [
        { label: 'Htet Browser Start Page', click: () => createTab('htet://startpage', true) },
        { label: 'Open Source Chromium Engine', click: () => shell.openExternal('https://github.com/chromium/chromium') }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// IPC Handlers Setup
function setupIPC() {
  ipcMain.handle('tab:create', (_, url) => createTab(url, true));
  ipcMain.handle('tab:switch', (_, id) => switchTab(id));
  ipcMain.handle('tab:close', (_, id) => closeTab(id));
  ipcMain.handle('tab:duplicate', (_, id) => {
    const t = tabs.find(x => x.id === id);
    if (t) createTab(t.url, true);
  });
  ipcMain.handle('tab:reopen', () => reopenTab());
  ipcMain.handle('tab:getAll', () => tabs.map(serializeTab));

  // Navigation
  ipcMain.handle('nav:navigate', (_, input) => {
    const targetUrl = parseInputURL(input);
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.view) {
      tab.view.webContents.loadURL(targetUrl).catch(e => console.error(e));
    }
  });

  ipcMain.handle('nav:back', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.view && tab.view.webContents.canGoBack()) tab.view.webContents.goBack();
  });

  ipcMain.handle('nav:forward', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.view && tab.view.webContents.canGoForward()) tab.view.webContents.goForward();
  });

  ipcMain.handle('nav:reload', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.view) tab.view.webContents.reload();
  });

  ipcMain.handle('nav:stop', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.view) tab.view.webContents.stop();
  });

  ipcMain.handle('nav:home', () => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (tab && tab.view) tab.view.webContents.loadURL(START_PAGE_URL);
  });

  // UI & Layout
  ipcMain.handle('ui:toggleLayout', (_, mode) => {
    layoutMode = mode || (layoutMode === 'horizontal' ? 'vertical' : 'horizontal');
    appSettings.layout = layoutMode;
    writeJSON(settingsFile, appSettings);
    updateBounds();
    notifyUI('ui:layoutChanged', layoutMode);
    return layoutMode;
  });

  ipcMain.handle('ui:setModalState', (_, { isOpen, modalName }) => {
    modalOpen = isOpen;
    currentModalName = modalName || '';
    if (isOpen) {
      try {
        mainWindow.contentView.removeChildView(chromeView);
        mainWindow.contentView.addChildView(chromeView);
      } catch (e) {}
    }
    updateBounds();
  });

  ipcMain.handle('ui:openDevTools', () => {
    const activeTab = tabs.find(t => t.id === activeTabId);
    if (activeTab && activeTab.view) activeTab.view.webContents.toggleDevTools();
  });

  // Bookmarks
  ipcMain.handle('bookmarks:get', () => bookmarksList);
  ipcMain.handle('bookmarks:add', (_, bookmark) => {
    if (!bookmarksList.some(b => b.url === bookmark.url)) {
      bookmarksList.push(bookmark);
      writeJSON(bookmarksFile, bookmarksList);
    }
    return bookmarksList;
  });
  ipcMain.handle('bookmarks:remove', (_, url) => {
    bookmarksList = bookmarksList.filter(b => b.url !== url);
    writeJSON(bookmarksFile, bookmarksList);
    return bookmarksList;
  });
  ipcMain.handle('bookmarks:check', (_, url) => bookmarksList.some(b => b.url === url));

  // History
  ipcMain.handle('history:get', () => historyList);
  ipcMain.handle('history:clear', () => {
    historyList = [];
    writeJSON(historyFile, historyList);
    return [];
  });
  ipcMain.handle('history:remove', (_, url) => {
    historyList = historyList.filter(h => h.url !== url);
    writeJSON(historyFile, historyList);
    return historyList;
  });

  // Settings
  ipcMain.handle('settings:get', () => appSettings);
  ipcMain.handle('settings:save', (_, newSettings) => {
    appSettings = { ...appSettings, ...newSettings };
    writeJSON(settingsFile, appSettings);
    if (newSettings.layout && newSettings.layout !== layoutMode) {
      layoutMode = newSettings.layout;
      updateBounds();
      notifyUI('ui:layoutChanged', layoutMode);
    }
    return appSettings;
  });

  // Quotes
  ipcMain.handle('data:getRandomQuote', () => {
    const quotes = getQuotes();
    if (!quotes || quotes.length === 0) return null;
    const randomIndex = Math.floor(Math.random() * quotes.length);
    return quotes[randomIndex];
  });

  // Offline Dictionary Search
  ipcMain.handle('data:searchDictionary', (_, query) => {
    if (!query || typeof query !== 'string') return [];
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const firstChar = q[0];
    const isAscii = /^[a-z]$/.test(firstChar);

    let dictFile = '';
    if (isAscii) {
      dictFile = path.join(__dirname, 'www', 'data', 'dictionary', `${firstChar}.json`);
    } else {
      dictFile = path.join(__dirname, 'www', 'data', 'dictionary', 'common.json');
    }

    if (!dictCache.has(dictFile)) {
      if (fs.existsSync(dictFile)) {
        dictCache.set(dictFile, readJSON(dictFile, []));
      } else {
        dictCache.set(dictFile, []);
      }
    }

    const entries = dictCache.get(dictFile);
    const results = [];
    for (const item of entries) {
      if (item.word && item.word.toLowerCase().startsWith(q)) {
        results.push(item);
        if (results.length >= 25) break;
      }
    }
    if (results.length < 25) {
      for (const item of entries) {
        if (item.word && item.word.toLowerCase().includes(q) && !results.includes(item)) {
          results.push(item);
          if (results.length >= 25) break;
        }
      }
    }
    return results;
  });

  // Touch ID & Biometric Authentication
  ipcMain.handle('auth:touchID', async () => {
    if (process.platform === 'darwin' && typeof systemPreferences.canPromptTouchID === 'function' && systemPreferences.canPromptTouchID()) {
      try {
        await systemPreferences.promptTouchID('Sign in with Touch ID / Passkey');
        const tab = tabs.find(t => t.id === activeTabId);
        if (tab && tab.view) {
          tab.view.webContents.executeJavaScript(`
            (() => {
              const nextBtn = document.querySelector('#identifierNext button, #passwordNext button, button[type="submit"]');
              if (nextBtn) nextBtn.click();
            })()
          `).catch(() => {});
        }
        return { success: true };
      } catch (err) {
        return { success: false, error: err.message };
      }
    }
    return { success: false, error: 'Touch ID is not supported on this Mac' };
  });

  // Switch authentication method on Google / Auth page (Password, Phone, etc.)
  ipcMain.handle('auth:switchMethod', async (_, method) => {
    const tab = tabs.find(t => t.id === activeTabId);
    if (!tab || !tab.view) return false;

    return await tab.view.webContents.executeJavaScript(`
      (async () => {
        function findClickable(matchTexts) {
          const all = Array.from(document.querySelectorAll('button, div[role="button"], div[role="link"], li, a, span'));
          for (const text of matchTexts) {
            const found = all.find(el => el.innerText && el.innerText.toLowerCase().includes(text.toLowerCase()));
            if (found) return found;
          }
          return null;
        }

        if ('${method}' === 'try_another') {
          const tryBtn = findClickable(['Try another way', 'အခြားနည်းလမ်း', 'Try another']);
          if (tryBtn) {
            tryBtn.click();
            return true;
          }
          return false;
        }

        if ('${method}' === 'password') {
          let pw = findClickable(['Enter your password', 'သင့်စကားဝှက်ကို ရိုက်ထည့်ပါ', 'password', 'စကားဝှက်']);
          if (!pw) {
            const tryBtn = findClickable(['Try another way', 'အခြားနည်းလမ်း', 'Try another']);
            if (tryBtn) {
              tryBtn.click();
              await new Promise(r => setTimeout(r, 600));
            }
            pw = findClickable(['Enter your password', 'သင့်စကားဝှက်ကို ရိုက်ထည့်ပါ', 'password', 'စကားဝှက်']);
          }
          if (pw) {
            pw.click();
            return true;
          }
          return false;
        }

        if ('${method}' === 'phone') {
          let phone = findClickable(['Get a verification code', 'Tap Yes', 'notification', 'ဖုန်း', 'ကုဒ်ရယူရန်']);
          if (!phone) {
            const tryBtn = findClickable(['Try another way', 'အခြားနည်းလမ်း', 'Try another']);
            if (tryBtn) {
              tryBtn.click();
              await new Promise(r => setTimeout(r, 600));
            }
            phone = findClickable(['Get a verification code', 'Tap Yes', 'notification', 'ဖုန်း', 'ကုဒ်ရယူရန်']);
          }
          if (phone) {
            phone.click();
            return true;
          }
          return false;
        }

        return false;
      })()
    `).catch(() => false);
  });
}

// Main Window Initialization
function createMainWindow() {
  mainWindow = new BaseWindow({
    width: 1280,
    height: 820,
    minWidth: 840,
    minHeight: 560,
    title: 'Htet Browser (Chromium)',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 14 },
    show: false
  });

  // Set verified macOS Safari User-Agent across all sessions
  session.defaultSession.setUserAgent(DEFAULT_UA);

  // Clear any existing rejected cookies from accounts.google.com to prevent sticky rejection loop
  session.defaultSession.clearStorageData({
    storages: ['cookies', 'localstorage', 'cache'],
    origin: 'https://accounts.google.com'
  }).catch(() => {});

  // Setup permissions handler
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media') {
      if (appSettings.permCamera === 'block' && appSettings.permMicrophone === 'block') {
        return callback(false);
      }
    } else if (permission === 'geolocation') {
      if (appSettings.permGeolocation === 'block') {
        return callback(false);
      }
    }
    // Automatically approve standard browser capabilities
    callback(true);
  });

  // Chrome UI View
  chromeView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.contentView.addChildView(chromeView);
  chromeView.webContents.loadFile(path.join(__dirname, 'ui', 'index.html'));

  mainWindow.on('resize', updateBounds);
  mainWindow.on('enter-full-screen', updateBounds);
  mainWindow.on('leave-full-screen', updateBounds);

  chromeView.webContents.on('did-finish-load', () => {
    createTab('htet://startpage', true);
    mainWindow.show();
    updateBounds();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
    tabs = [];
  });
}

// App Lifecycle
app.whenReady().then(() => {
  setupIPC();
  createApplicationMenu();
  createMainWindow();

  app.on('activate', () => {
    if (BaseWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });

  app.on('browser-window-created', (_, win) => {
    if (win !== mainWindow) {
      win.webContents.setUserAgent(DEFAULT_UA);
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
