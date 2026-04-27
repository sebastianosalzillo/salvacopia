import { clipboard, nativeImage } from 'electron'
import path from 'path'
import fs from 'fs'
import crypto from 'crypto'

class ClipboardMonitor {
  constructor(database, userDataPath) {
    this.db = database
    this.userDataPath = userDataPath
    this.intervalId = null
    this.lastHash = null
    this.isPaused = false
    this.pollInterval = 500 // ms
    this.onChangeCallback = null
    this.imagesDir = path.join(userDataPath, 'clipboard_images')

    // Ensure images directory exists
    if (!fs.existsSync(this.imagesDir)) {
      fs.mkdirSync(this.imagesDir, { recursive: true })
    }
  }

  /**
   * Start monitoring the clipboard.
   */
  start() {
    if (this.intervalId) return

    // Capture initial clipboard state to avoid saving what's already there
    this.lastHash = this._getCurrentHash()

    this.intervalId = setInterval(async () => {
      if (this.isPaused) return
      await this._check()
    }, this.pollInterval)
  }

  /**
   * Stop monitoring the clipboard.
   */
  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId)
      this.intervalId = null
    }
  }

  /**
   * Pause monitoring (keeps interval alive but skips checks).
   */
  pause() {
    this.isPaused = true
  }

  /**
   * Resume monitoring.
   */
  resume() {
    this.isPaused = false
  }

  /**
   * Register a callback for clipboard changes.
   * @param {function} callback - Called with the new clipboard item
   */
  onChange(callback) {
    this.onChangeCallback = callback
  }

  /**
   * Check clipboard for changes.
   */
  async _check() {
    if (this._isChecking) return
    this._isChecking = true
    try {
      // Check for image first
      const image = clipboard.readImage()
      if (!image.isEmpty()) {
        const pngBuffer = image.toPNG()
        const hash = crypto.createHash('sha256').update(pngBuffer).digest('hex')

        if (hash !== this.lastHash) {
          this.lastHash = hash
          await this._saveImage(pngBuffer, hash)
          this._isChecking = false
          return
        }
      }

      // Check for text content
      const text = clipboard.readText()
      if (text && text.trim().length > 0) {
        const hash = crypto.createHash('sha256').update(text).digest('hex')

        if (hash !== this.lastHash) {
          this.lastHash = hash

          // Determine content type
          const html = clipboard.readHTML()
          const rtf = clipboard.readRTF()

          let contentType = 'text'
          let content = text

          if (html && html.trim().length > 0 && html !== text) {
            contentType = 'html'
          } else if (rtf && rtf.trim().length > 0) {
            contentType = 'rtf'
          }

          // Check if it's a file path
          if (this._isFilePath(text)) {
            contentType = 'file'
          }

          // Check if it looks like code
          if (this._looksLikeCode(text)) {
            contentType = 'code'
          }

          // Check if it's a URL
          if (this._isURL(text)) {
            contentType = 'link'
          }

          const item = await this.db.insertItem(content, contentType)
          if (item && this.onChangeCallback) {
            this.onChangeCallback(item)
          }
        }
      }
    } catch (err) {
      console.error('[ClipboardMonitor] Error checking clipboard:', err.message)
    } finally {
      this._isChecking = false
    }
  }

  /**
   * Save an image from the clipboard.
   */
  async _saveImage(pngBuffer, hash) {
    const filename = `clip_${Date.now()}_${hash.substring(0, 8)}.png`
    const imagePath = path.join(this.imagesDir, filename)

    fs.writeFileSync(imagePath, pngBuffer)

    const base64Preview = `data:image/png;base64,${pngBuffer.toString('base64').substring(0, 500)}`
    const item = await this.db.insertItem(imagePath, 'image', imagePath)

    if (item && this.onChangeCallback) {
      this.onChangeCallback(item)
    }
  }

  /**
   * Get the current clipboard hash.
   */
  _getCurrentHash() {
    try {
      const image = clipboard.readImage()
      if (!image.isEmpty()) {
        return crypto.createHash('sha256').update(image.toPNG()).digest('hex')
      }
      const text = clipboard.readText()
      if (text) {
        return crypto.createHash('sha256').update(text).digest('hex')
      }
    } catch {
      // Ignore errors during initial hash
    }
    return null
  }

  /**
   * Check if a string looks like a file path.
   */
  _isFilePath(text) {
    const trimmed = text.trim()
    // Windows paths
    if (/^[A-Z]:\\/.test(trimmed)) return true
    // Unix paths
    if (/^\/[a-zA-Z]/.test(trimmed) && !trimmed.includes(' ')) return true
    return false
  }

  /**
   * Check if a string looks like a URL.
   */
  _isURL(text) {
    const trimmed = text.trim()
    return /^https?:\/\/\S+$/.test(trimmed) || /^www\.\S+$/.test(trimmed)
  }

  /**
   * Heuristic check if text looks like code.
   */
  _looksLikeCode(text) {
    const codeIndicators = [
      /^(import|export|const|let|var|function|class|def|pub fn|async|await)\s/m,
      /[{}\[\]];?\s*$/m,
      /=>\s*{/,
      /\bif\s*\(.+\)\s*{/,
      /\bfor\s*\(.+\)\s*{/,
      /^\s*(\/\/|#|\/\*|\*)/m
    ]
    const matches = codeIndicators.filter(re => re.test(text)).length
    // Need at least 2 indicators and multi-line
    return matches >= 2 && text.split('\n').length > 2
  }

  get isRunning() {
    return this.intervalId !== null
  }

  get isMonitoring() {
    return this.isRunning && !this.isPaused
  }
}

export default ClipboardMonitor
