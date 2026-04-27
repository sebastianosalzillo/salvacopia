import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('salvacopia', {
  // ─── Clipboard Items ───────────────────────────────────────────────────────────
  getItems: (filters) => ipcRenderer.invoke('get-items', filters),
  searchItems: (query) => ipcRenderer.invoke('search-items', query),
  deleteItem: (id) => ipcRenderer.invoke('delete-item', id),
  deleteItems: (ids) => ipcRenderer.invoke('delete-items', ids),
  togglePin: (id) => ipcRenderer.invoke('toggle-pin', id),
  toggleFavorite: (id) => ipcRenderer.invoke('toggle-favorite', id),
  copyToClipboard: (item) => ipcRenderer.invoke('copy-to-clipboard', item),

  // ─── Stats & Export ────────────────────────────────────────────────────────────
  getStats: () => ipcRenderer.invoke('get-stats'),
  exportHistory: (format) => ipcRenderer.invoke('export-history', format),
  clearHistory: () => ipcRenderer.invoke('clear-history'),

  // ─── Monitoring ────────────────────────────────────────────────────────────────
  toggleMonitoring: () => ipcRenderer.invoke('toggle-monitoring'),
  getMonitoringStatus: () => ipcRenderer.invoke('get-monitoring-status'),

  // ─── Images ────────────────────────────────────────────────────────────────────
  openImage: (imagePath) => ipcRenderer.invoke('open-image', imagePath),
  readImage: (imagePath) => ipcRenderer.invoke('read-image', imagePath),

  // ─── Events ────────────────────────────────────────────────────────────────────
  onNewItem: (callback) => {
    ipcRenderer.on('new-clipboard-item', (_event, item) => callback(item))
  },

  // ─── Window Controls ──────────────────────────────────────────────────────────
  minimizeWindow: () => ipcRenderer.send('window-minimize'),
  maximizeWindow: () => ipcRenderer.send('window-maximize'),
  closeWindow: () => ipcRenderer.send('window-close')
})
