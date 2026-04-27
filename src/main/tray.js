import { Tray, Menu, nativeImage } from 'electron'
import path from 'path'

class TrayManager {
  constructor(mainWindow, monitor) {
    this.tray = null
    this.mainWindow = mainWindow
    this.monitor = monitor
  }

  /**
   * Create the system tray icon and menu.
   */
  create() {
    // Create a simple 16x16 tray icon programmatically
    const icon = this._createTrayIcon()
    this.tray = new Tray(icon)
    this.tray.setToolTip('SalvaCopia — Clipboard History')

    this._updateContextMenu()

    // Double-click to show/hide window
    this.tray.on('double-click', () => {
      this._toggleWindow()
    })

    // Single click to show window
    this.tray.on('click', () => {
      this._toggleWindow()
    })
  }

  /**
   * Update the context menu (call when monitoring state changes).
   */
  _updateContextMenu() {
    const isMonitoring = this.monitor.isMonitoring

    const contextMenu = Menu.buildFromTemplate([
      {
        label: 'Mostra SalvaCopia',
        click: () => this._toggleWindow()
      },
      { type: 'separator' },
      {
        label: isMonitoring ? '⏸ Pausa Monitoraggio' : '▶ Riprendi Monitoraggio',
        click: () => {
          if (isMonitoring) {
            this.monitor.pause()
          } else {
            this.monitor.resume()
          }
          this._updateContextMenu()
        }
      },
      { type: 'separator' },
      {
        label: 'Esci',
        click: () => {
          this.mainWindow.forceQuit = true
          require('electron').app.quit()
        }
      }
    ])

    this.tray.setContextMenu(contextMenu)
  }

  /**
   * Toggle window visibility.
   */
  _toggleWindow() {
    if (this.mainWindow.isVisible()) {
      this.mainWindow.hide()
    } else {
      this.mainWindow.show()
      this.mainWindow.focus()
    }
  }

  /**
   * Create a tray icon programmatically (clipboard icon).
   */
  _createTrayIcon() {
    // Create a 32x32 icon with a clipboard design
    const size = 32
    const canvas = Buffer.alloc(size * size * 4) // RGBA

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const offset = (y * size + x) * 4

        // Clipboard shape: rounded rectangle with clip at top
        const inBoard = x >= 6 && x <= 25 && y >= 6 && y <= 28
        const inClip = x >= 11 && x <= 20 && y >= 3 && y <= 9
        const inClipInner = x >= 13 && x <= 18 && y >= 3 && y <= 6

        // Lines on the clipboard
        const isLine = inBoard && !inClip &&
          ((y === 13 && x >= 10 && x <= 22) ||
           (y === 17 && x >= 10 && x <= 20) ||
           (y === 21 && x >= 10 && x <= 22) ||
           (y === 25 && x >= 10 && x <= 18))

        if (isLine) {
          // Cyan accent for lines
          canvas[offset] = 100     // R
          canvas[offset + 1] = 220 // G
          canvas[offset + 2] = 255 // B
          canvas[offset + 3] = 255 // A
        } else if (inClipInner) {
          // Transparent inner clip
          canvas[offset] = 0
          canvas[offset + 1] = 0
          canvas[offset + 2] = 0
          canvas[offset + 3] = 0
        } else if (inClip) {
          // Clip top part
          canvas[offset] = 180     // R
          canvas[offset + 1] = 140 // G
          canvas[offset + 2] = 255 // B
          canvas[offset + 3] = 255 // A
        } else if (inBoard) {
          // Board background
          canvas[offset] = 120     // R
          canvas[offset + 1] = 90  // G
          canvas[offset + 2] = 200 // B
          canvas[offset + 3] = 255 // A
        } else {
          // Transparent
          canvas[offset] = 0
          canvas[offset + 1] = 0
          canvas[offset + 2] = 0
          canvas[offset + 3] = 0
        }
      }
    }

    return nativeImage.createFromBuffer(canvas, { width: size, height: size })
  }

  /**
   * Destroy the tray icon.
   */
  destroy() {
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}

export default TrayManager
