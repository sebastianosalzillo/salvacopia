import sqlite3 from 'sqlite3'
import { open } from 'sqlite'
import path from 'path'
import crypto from 'crypto'

let db = null

/**
 * Initialize the SQLite database with schema and indexes.
 * @param {string} userDataPath - Electron app.getPath('userData')
 */
async function initDatabase(userDataPath) {
  const dbPath = path.join(userDataPath, 'salvacopia.db')
  
  db = await open({
    filename: dbPath,
    driver: sqlite3.Database
  })

  // Enable WAL mode for better concurrent read/write performance
  await db.exec('PRAGMA journal_mode = WAL;')
  await db.exec('PRAGMA foreign_keys = ON;')

  // Create main table
  await db.exec(`
    CREATE TABLE IF NOT EXISTS clipboard_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      content_type TEXT DEFAULT 'text',
      preview TEXT,
      hash TEXT UNIQUE,
      byte_size INTEGER DEFAULT 0,
      is_pinned INTEGER DEFAULT 0,
      is_favorite INTEGER DEFAULT 0,
      category TEXT DEFAULT '',
      image_path TEXT DEFAULT '',
      created_at DATETIME DEFAULT (datetime('now', 'localtime')),
      updated_at DATETIME DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_created_at ON clipboard_items(created_at);
    CREATE INDEX IF NOT EXISTS idx_content_type ON clipboard_items(content_type);
    CREATE INDEX IF NOT EXISTS idx_is_pinned ON clipboard_items(is_pinned);
    CREATE INDEX IF NOT EXISTS idx_is_favorite ON clipboard_items(is_favorite);
    CREATE INDEX IF NOT EXISTS idx_hash ON clipboard_items(hash);
  `)

  // Create FTS5 virtual table for full-text search
  await db.exec(`
    CREATE VIRTUAL TABLE IF NOT EXISTS clipboard_fts USING fts5(
      content, preview, category,
      content='clipboard_items',
      content_rowid='id'
    );
  `)

  // Triggers to keep FTS in sync
  await db.exec(`
    CREATE TRIGGER IF NOT EXISTS clipboard_ai AFTER INSERT ON clipboard_items BEGIN
      INSERT INTO clipboard_fts(rowid, content, preview, category)
      VALUES (new.id, new.content, new.preview, new.category);
    END;

    CREATE TRIGGER IF NOT EXISTS clipboard_ad AFTER DELETE ON clipboard_items BEGIN
      INSERT INTO clipboard_fts(clipboard_fts, rowid, content, preview, category)
      VALUES('delete', old.id, old.content, old.preview, old.category);
    END;

    CREATE TRIGGER IF NOT EXISTS clipboard_au AFTER UPDATE ON clipboard_items BEGIN
      INSERT INTO clipboard_fts(clipboard_fts, rowid, content, preview, category)
      VALUES('delete', old.id, old.content, old.preview, old.category);
      INSERT INTO clipboard_fts(rowid, content, preview, category)
      VALUES (new.id, new.content, new.preview, new.category);
    END;
  `)

  return db
}

/**
 * Generate SHA-256 hash of content for deduplication.
 */
function hashContent(content) {
  return crypto.createHash('sha256').update(content).digest('hex')
}

/**
 * Generate a truncated preview from content.
 */
function generatePreview(content, maxLength = 200) {
  if (!content) return ''
  return content.substring(0, maxLength).replace(/\s+/g, ' ').trim()
}

/**
 * Insert a new clipboard item. Returns the item or null if duplicate.
 */
async function insertItem(content, contentType = 'text', imagePath = '') {
  if (!db) return null;
  const hash = hashContent(content)
  const preview = generatePreview(content)
  const byteSize = Buffer.byteLength(content, 'utf8')

  // Check if this exact content already exists
  const existing = await db.get('SELECT id FROM clipboard_items WHERE hash = ?', [hash])
  if (existing) {
    // Update timestamp to bring it to the top
    await db.run(`
      UPDATE clipboard_items 
      SET updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `, [existing.id])
    return getItemById(existing.id)
  }

  const result = await db.run(`
    INSERT INTO clipboard_items (content, content_type, preview, hash, byte_size, image_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `, [content, contentType, preview, hash, byteSize, imagePath])
  
  return getItemById(result.lastID)
}

/**
 * Get a single item by ID.
 */
async function getItemById(id) {
  return db.get('SELECT * FROM clipboard_items WHERE id = ?', [id])
}

/**
 * Get items with pagination, filtering, and sorting.
 */
async function getItems({ limit = 50, offset = 0, contentType = null, pinnedOnly = false, favoritesOnly = false } = {}) {
  let query = 'SELECT * FROM clipboard_items WHERE 1=1'
  const params = []

  if (contentType) {
    query += ' AND content_type = ?'
    params.push(contentType)
  }
  if (pinnedOnly) {
    query += ' AND is_pinned = 1'
  }
  if (favoritesOnly) {
    query += ' AND is_favorite = 1'
  }

  query += ' ORDER BY is_pinned DESC, updated_at DESC LIMIT ? OFFSET ?'
  params.push(limit, offset)

  return db.all(query, params)
}

/**
 * Full-text search across clipboard content.
 */
async function searchItems(query, limit = 50) {
  if (!query || query.trim().length === 0) return []

  // Escape special FTS5 characters and add prefix matching
  const sanitized = query.replace(/['"]/g, '').trim()
  const searchTerm = sanitized.split(/\s+/).map(t => `"${t}"*`).join(' ')

  try {
    return await db.all(`
      SELECT ci.* FROM clipboard_items ci
      INNER JOIN clipboard_fts fts ON ci.id = fts.rowid
      WHERE clipboard_fts MATCH ?
      ORDER BY ci.is_pinned DESC, ci.updated_at DESC
      LIMIT ?
    `, [searchTerm, limit])
  } catch {
    // Fallback to LIKE search if FTS fails
    return await db.all(`
      SELECT * FROM clipboard_items
      WHERE content LIKE ? OR preview LIKE ?
      ORDER BY is_pinned DESC, updated_at DESC
      LIMIT ?
    `, [`%${sanitized}%`, `%${sanitized}%`, limit])
  }
}

/**
 * Delete an item by ID.
 */
async function deleteItem(id) {
  return db.run('DELETE FROM clipboard_items WHERE id = ?', [id])
}

/**
 * Delete multiple items by IDs.
 */
async function deleteItems(ids) {
  const placeholders = ids.map(() => '?').join(',')
  return db.run(`DELETE FROM clipboard_items WHERE id IN (${placeholders})`, ids)
}

/**
 * Toggle pin status.
 */
async function togglePin(id) {
  await db.run(`
    UPDATE clipboard_items 
    SET is_pinned = CASE WHEN is_pinned = 0 THEN 1 ELSE 0 END,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `, [id])
  return getItemById(id)
}

/**
 * Toggle favorite status.
 */
async function toggleFavorite(id) {
  await db.run(`
    UPDATE clipboard_items 
    SET is_favorite = CASE WHEN is_favorite = 0 THEN 1 ELSE 0 END,
        updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `, [id])
  return getItemById(id)
}

/**
 * Get statistics about the clipboard history.
 */
async function getStats() {
  const total = await db.get('SELECT COUNT(*) as count FROM clipboard_items')
  const byType = await db.all(`
    SELECT content_type, COUNT(*) as count 
    FROM clipboard_items 
    GROUP BY content_type
  `)
  const totalSize = await db.get('SELECT SUM(byte_size) as size FROM clipboard_items')
  const pinned = await db.get('SELECT COUNT(*) as count FROM clipboard_items WHERE is_pinned = 1')
  const favorites = await db.get('SELECT COUNT(*) as count FROM clipboard_items WHERE is_favorite = 1')

  return {
    totalItems: total.count,
    byType: byType.reduce((acc, row) => { acc[row.content_type] = row.count; return acc }, {}),
    totalSizeBytes: totalSize.size || 0,
    pinnedCount: pinned.count,
    favoritesCount: favorites.count
  }
}

/**
 * Export all items as JSON.
 */
async function exportAsJSON() {
  return db.all('SELECT * FROM clipboard_items ORDER BY created_at DESC')
}

/**
 * Clear all non-pinned items.
 */
async function clearHistory() {
  return db.run('DELETE FROM clipboard_items WHERE is_pinned = 0')
}

/**
 * Close the database connection.
 */
async function closeDatabase() {
  if (db) {
    await db.close()
    db = null
  }
}

export default {
  initDatabase,
  insertItem,
  getItemById,
  getItems,
  searchItems,
  deleteItem,
  deleteItems,
  togglePin,
  toggleFavorite,
  getStats,
  exportAsJSON,
  clearHistory,
  closeDatabase,
  hashContent
}
