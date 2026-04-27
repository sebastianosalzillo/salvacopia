import { app, BrowserWindow, ipcMain, globalShortcut, clipboard, shell, dialog } from 'electron'
import path from 'path'
import fs from 'fs'
import database from './database'
import ClipboardMonitor from './clipboard-monitor'
import TrayManager from './tray'

let mainWindow = null
let clipboardMonitor = null
let trayManager = null

/**
 * Create the main application window.
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 460,
    height: 720,
    minWidth: 380,
    minHeight: 500,
    frame: false,
    transparent: false,
    resizable: true,
    skipTaskbar: false,
    backgroundColor: '#0a0a1a',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    },
    icon: path.join(__dirname, '../../resources/icon.png'),
    show: false
  })

  // Load the renderer
  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }

  // Show window when ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show()
  })

  // Minimize to tray instead of closing
  mainWindow.on('close', (event) => {
    if (!mainWindow.forceQuit) {
      event.preventDefault()
      mainWindow.hide()
    }
  })

  // Custom title bar controls
  ipcMain.on('window-minimize', () => mainWindow.minimize())
  ipcMain.on('window-maximize', () => {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  })
  ipcMain.on('window-close', () => mainWindow.hide())
}

/**
 * Set up all IPC handlers for renderer communication.
 */
function setupIPC() {
  // Get clipboard items with filters
  ipcMain.handle('get-items', (_event, filters) => {
    return database.getItems(filters)
  })

  // Search items
  ipcMain.handle('search-items', (_event, query) => {
    return database.searchItems(query)
  })

  // Delete an item
  ipcMain.handle('delete-item', (_event, id) => {
    return database.deleteItem(id)
  })

  // Delete multiple items
  ipcMain.handle('delete-items', (_event, ids) => {
    return database.deleteItems(ids)
  })

  // Toggle pin
  ipcMain.handle('toggle-pin', (_event, id) => {
    return database.togglePin(id)
  })

  // Toggle favorite
  ipcMain.handle('toggle-favorite', (_event, id) => {
    return database.toggleFavorite(id)
  })

  // Copy item back to clipboard
  ipcMain.handle('copy-to-clipboard', (_event, item) => {
    try {
      if (item.content_type === 'image' && item.image_path) {
        const { nativeImage } = require('electron')
        const img = nativeImage.createFromPath(item.content)
        clipboard.writeImage(img)
      } else {
        clipboard.writeText(item.content)
      }
      // Update the monitor's last hash to prevent re-capturing
      if (clipboardMonitor) {
        const crypto = require('crypto')
        clipboardMonitor.lastHash = crypto.createHash('sha256').update(item.content).digest('hex')
      }
      return true
    } catch (err) {
      console.error('Failed to copy to clipboard:', err)
      return false
    }
  })

  // Get statistics
  ipcMain.handle('get-stats', () => {
    return database.getStats()
  })

  // Export history
  ipcMain.handle('export-history', async (_event, format) => {
    const { filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Esporta Cronologia',
      defaultPath: `salvacopia_export_${Date.now()}.${format}`,
      filters: [
        { name: format.toUpperCase(), extensions: [format] }
      ]
    })

    if (!filePath) return false

    const items = database.exportAsJSON()

    if (format === 'json') {
      fs.writeFileSync(filePath, JSON.stringify(items, null, 2))
    } else if (format === 'csv') {
      const header = 'id,content_type,preview,created_at,is_pinned,is_favorite,category\n'
      const rows = items.map(item =>
        `${item.id},"${(item.content_type || '')}","${(item.preview || '').replace(/"/g, '""')}","${item.created_at}",${item.is_pinned},${item.is_favorite},"${item.category || ''}"`
      ).join('\n')
      fs.writeFileSync(filePath, header + rows)
    }

    return true
  })

  // Clear history
  ipcMain.handle('clear-history', () => {
    return database.clearHistory()
  })

  // Pause/resume monitoring
  ipcMain.handle('toggle-monitoring', () => {
    if (clipboardMonitor.isMonitoring) {
      clipboardMonitor.pause()
    } else {
      clipboardMonitor.resume()
    }
    return clipboardMonitor.isMonitoring
  })

  // Get monitoring status
  ipcMain.handle('get-monitoring-status', () => {
    return clipboardMonitor.isMonitoring
  })

  // Open image in system viewer
  ipcMain.handle('open-image', (_event, imagePath) => {
    shell.openPath(imagePath)
  })

  // Read image file as base64 for renderer display
  ipcMain.handle('read-image', (_event, imagePath) => {
    try {
      if (fs.existsSync(imagePath)) {
        const buffer = fs.readFileSync(imagePath)
        return `data:image/png;base64,${buffer.toString('base64')}`
      }
    } catch {
      // Ignore
    }
    return null
  })
}

/**
 * Register global keyboard shortcut.
 */
function registerShortcuts() {
  globalShortcut.register('CommandOrControl+Shift+V', () => {
    if (mainWindow.isVisible()) {
      mainWindow.hide()
    } else {
      mainWindow.show()
      mainWindow.focus()
    }
  })
}

// ─── App Lifecycle ──────────────────────────────────────────────────────────────

app.whenReady().then(async () => {
  // Initialize database
  await database.initDatabase(app.getPath('userData'))

  // Create window
  createWindow()

  // Set up IPC
  setupIPC()

  // Initialize clipboard monitor
  clipboardMonitor = new ClipboardMonitor(database, app.getPath('userData'))
  clipboardMonitor.onChange((item) => {
    // Notify renderer of new clipboard item
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('new-clipboard-item', item)
    }
  })
  clipboardMonitor.start()

  // Create system tray
  trayManager = new TrayManager(mainWindow, clipboardMonitor)
  trayManager.create()

  // Register global shortcuts
  registerShortcuts()
})

app.on('window-all-closed', () => {
  // On Windows, don't quit when all windows are closed (we have tray)
})

app.on('before-quit', () => {
  mainWindow.forceQuit = true
  if (clipboardMonitor) clipboardMonitor.stop()
  if (trayManager) trayManager.destroy()
  database.closeDatabase()
  globalShortcut.unregisterAll()
})

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow()
  } else {
    mainWindow.show()
  }
})
