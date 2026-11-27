const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('htetAPI', {
  // Tab Management
  createTab: (url) => ipcRenderer.invoke('tab:create', url),
  switchTab: (id) => ipcRenderer.invoke('tab:switch', id),
  closeTab: (id) => ipcRenderer.invoke('tab:close', id),
  duplicateTab: (id) => ipcRenderer.invoke('tab:duplicate', id),
  reopenClosedTab: () => ipcRenderer.invoke('tab:reopen'),
  getTabs: () => ipcRenderer.invoke('tab:getAll'),

  // Navigation
  navigate: (url) => ipcRenderer.invoke('nav:navigate', url),
  goBack: () => ipcRenderer.invoke('nav:back'),
  goForward: () => ipcRenderer.invoke('nav:forward'),
  reload: () => ipcRenderer.invoke('nav:reload'),
  stop: () => ipcRenderer.invoke('nav:stop'),
  goHome: () => ipcRenderer.invoke('nav:home'),

  // Window & Layout
  toggleLayout: (mode) => ipcRenderer.invoke('ui:toggleLayout', mode),
  setModalState: (isOpen, modalName) => ipcRenderer.invoke('ui:setModalState', { isOpen, modalName }),
  openDevTools: () => ipcRenderer.invoke('ui:openDevTools'),

  // Bookmarks
  getBookmarks: () => ipcRenderer.invoke('bookmarks:get'),
  addBookmark: (bookmark) => ipcRenderer.invoke('bookmarks:add', bookmark),
  removeBookmark: (url) => ipcRenderer.invoke('bookmarks:remove', url),
  isBookmarked: (url) => ipcRenderer.invoke('bookmarks:check', url),

  // History
  getHistory: () => ipcRenderer.invoke('history:get'),
  clearHistory: () => ipcRenderer.invoke('history:clear'),
  removeHistoryItem: (url) => ipcRenderer.invoke('history:remove', url),

  // Settings
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),

  // Myanmar Quotes & Dictionary
  getRandomQuote: () => ipcRenderer.invoke('data:getRandomQuote'),
  searchDictionary: (query) => ipcRenderer.invoke('data:searchDictionary', query),

  // Biometrics & Authentication
  triggerTouchID: () => ipcRenderer.invoke('auth:touchID'),
  switchAuthMethod: (method) => ipcRenderer.invoke('auth:switchMethod', method), // 'password' | 'phone' | 'try_another'


  // Events from Main process
  onTabCreated: (cb) => ipcRenderer.on('tab:created', (_, data) => cb(data)),
  onTabUpdated: (cb) => ipcRenderer.on('tab:updated', (_, data) => cb(data)),
  onTabClosed: (cb) => ipcRenderer.on('tab:closed', (_, data) => cb(data)),
  onTabSwitched: (cb) => ipcRenderer.on('tab:switched', (_, data) => cb(data)),
  onNavStateChanged: (cb) => ipcRenderer.on('nav:stateChanged', (_, data) => cb(data)),
  onLayoutChanged: (cb) => ipcRenderer.on('ui:layoutChanged', (_, data) => cb(data)),
  onTriggerAction: (cb) => ipcRenderer.on('action:trigger', (_, action) => cb(action))
});
