/* ═══════════════════════════════════════════════════════════════════════════════
   SalvaCopia — Main Application Script
   ═══════════════════════════════════════════════════════════════════════════════ */

// ─── State ────────────────────────────────────────────────────────────────────
const state = {
  items: [],
  currentFilter: 'all',
  searchQuery: '',
  selectedItem: null,
  contextItem: null,
  isLoading: false,
  offset: 0,
  limit: 50,
  hasMore: true
}

// ─── DOM References ─────────────────────────────────────────────────────────────
const $ = (sel) => document.querySelector(sel)
const $$ = (sel) => document.querySelectorAll(sel)

const dom = {
  searchInput: $('#search-input'),
  searchClear: $('#search-clear'),
  filterBar: $('#filter-bar'),
  clipboardList: $('#clipboard-list'),
  emptyState: $('#empty-state'),
  detailOverlay: $('#detail-overlay'),
  detailPanel: $('#detail-panel'),
  detailTitle: $('#detail-title'),
  detailMeta: $('#detail-meta'),
  detailContent: $('#detail-content'),
  detailClose: $('#detail-close'),
  detailCopy: $('#detail-copy'),
  detailPin: $('#detail-pin'),
  detailFav: $('#detail-fav'),
  detailDelete: $('#detail-delete'),
  contextMenu: $('#context-menu'),
  statsCount: $('#stats-count'),
  statsSize: $('#stats-size'),
  statsExport: $('#stats-export'),
  statsStatus: $('#stats-status'),
  statusDot: $('#status-dot'),
  statusText: $('#status-text'),
  toast: $('#toast'),
  btnMinimize: $('#btn-minimize'),
  btnMaximize: $('#btn-maximize'),
  btnClose: $('#btn-close')
}

// ─── Initialization ─────────────────────────────────────────────────────────────
async function init() {
  setupWindowControls()
  setupSearch()
  setupFilters()
  setupContextMenu()
  setupDetailPanel()
  setupStatsBar()
  setupScrollLoading()
  setupClipboardListener()

  await loadItems()
  await updateStats()
}

// ─── Window Controls ────────────────────────────────────────────────────────────
function setupWindowControls() {
  dom.btnMinimize.addEventListener('click', () => window.salvacopia.minimizeWindow())
  dom.btnMaximize.addEventListener('click', () => window.salvacopia.maximizeWindow())
  dom.btnClose.addEventListener('click', () => window.salvacopia.closeWindow())
}

// ─── Search ─────────────────────────────────────────────────────────────────────
function setupSearch() {
  let debounceTimer = null

  dom.searchInput.addEventListener('input', (e) => {
    const query = e.target.value.trim()
    dom.searchClear.style.display = query ? 'flex' : 'none'

    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(async () => {
      state.searchQuery = query
      state.offset = 0
      state.items = []
      state.hasMore = true
      await loadItems()
    }, 300)
  })

  dom.searchClear.addEventListener('click', async () => {
    dom.searchInput.value = ''
    dom.searchClear.style.display = 'none'
    state.searchQuery = ''
    state.offset = 0
    state.items = []
    state.hasMore = true
    await loadItems()
    dom.searchInput.focus()
  })

  // Keyboard shortcut: Ctrl+F to focus search
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'f') {
      e.preventDefault()
      dom.searchInput.focus()
      dom.searchInput.select()
    }
    if (e.key === 'Escape') {
      closeDetailPanel()
      closeContextMenu()
    }
  })
}

// ─── Filters ────────────────────────────────────────────────────────────────────
function setupFilters() {
  dom.filterBar.addEventListener('click', async (e) => {
    const btn = e.target.closest('.filter-btn')
    if (!btn) return

    // Update active state
    $$('.filter-btn').forEach(b => b.classList.remove('active'))
    btn.classList.add('active')

    state.currentFilter = btn.dataset.filter
    state.offset = 0
    state.items = []
    state.hasMore = true
    await loadItems()
  })
}

// ─── Load Items ─────────────────────────────────────────────────────────────────
async function loadItems() {
  if (state.isLoading) return
  state.isLoading = true

  try {
    let items

    if (state.searchQuery) {
      items = await window.salvacopia.searchItems(state.searchQuery)
      state.hasMore = false // Search returns all results
    } else {
      const filters = {
        limit: state.limit,
        offset: state.offset
      }

      if (state.currentFilter === 'pinned') {
        filters.pinnedOnly = true
      } else if (state.currentFilter === 'favorite') {
        filters.favoritesOnly = true
      } else if (state.currentFilter !== 'all') {
        filters.contentType = state.currentFilter
      }

      items = await window.salvacopia.getItems(filters)
      state.hasMore = items.length === state.limit
    }

    if (state.offset === 0) {
      state.items = items
    } else {
      state.items = [...state.items, ...items]
    }

    renderItems()
  } catch (err) {
    console.error('Failed to load items:', err)
  } finally {
    state.isLoading = false
  }
}

// ─── Render Items ───────────────────────────────────────────────────────────────
function renderItems() {
  // Remove existing cards (keep empty state)
  dom.clipboardList.querySelectorAll('.clip-card').forEach(c => c.remove())

  if (state.items.length === 0) {
    dom.emptyState.style.display = 'flex'
    return
  }

  dom.emptyState.style.display = 'none'

  const fragment = document.createDocumentFragment()

  state.items.forEach((item, index) => {
    const card = createCard(item, index)
    fragment.appendChild(card)
  })

  dom.clipboardList.appendChild(fragment)
}

// ─── Create Card Element ────────────────────────────────────────────────────────
function createCard(item, index) {
  const card = document.createElement('div')
  card.className = 'clip-card'
  card.dataset.id = item.id

  if (item.is_pinned) card.classList.add('clip-card--pinned')
  if (item.is_favorite) card.classList.add('clip-card--favorite')

  // Stagger animation
  card.style.animationDelay = `${Math.min(index * 30, 300)}ms`

  const typeInfo = getTypeInfo(item.content_type)
  const timeAgo = formatTimeAgo(item.updated_at || item.created_at)
  const sizeStr = formatSize(item.byte_size)

  // Build preview based on type
  let previewHTML = ''
  if (item.content_type === 'image') {
    previewHTML = `<div class="clip-card-preview clip-card-preview--image"><div class="skeleton" style="width:100%;height:60px;" data-image-path="${escapeHtml(item.content)}"></div></div>`
  } else if (item.content_type === 'code') {
    previewHTML = `<div class="clip-card-preview clip-card-preview--code">${escapeHtml(item.preview || '')}</div>`
  } else if (item.content_type === 'link') {
    previewHTML = `<div class="clip-card-preview clip-card-preview--link">${escapeHtml(item.preview || '')}</div>`
  } else {
    previewHTML = `<div class="clip-card-preview">${escapeHtml(item.preview || '')}</div>`
  }

  card.innerHTML = `
    <div class="clip-card-header">
      <div class="clip-card-type">
        <span class="clip-type-icon">${typeInfo.icon}</span>
        <span class="clip-type-label">${typeInfo.label}</span>
      </div>
      <div class="clip-card-badges">
        ${item.is_pinned ? '<span title="Fissato">📌</span>' : ''}
        ${item.is_favorite ? '<span title="Preferito">❤️</span>' : ''}
      </div>
    </div>
    ${previewHTML}
    <div class="clip-card-footer">
      <span class="clip-card-time">${timeAgo}</span>
      <span class="clip-card-size">${sizeStr}</span>
    </div>
  `

  // Click to copy
  card.addEventListener('click', async (e) => {
    if (e.button !== 0) return
    const success = await window.salvacopia.copyToClipboard(item)
    if (success) {
      showToast('📋 Copiato negli appunti!')
      card.classList.add('clip-card--copied')
      setTimeout(() => card.classList.remove('clip-card--copied'), 500)
    }
  })

  // Double click to open detail
  card.addEventListener('dblclick', () => {
    openDetailPanel(item)
  })

  // Right click for context menu
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    state.contextItem = item
    showContextMenu(e.clientX, e.clientY)
  })

  // Load image thumbnail if needed
  if (item.content_type === 'image') {
    loadImageThumbnail(card, item.content)
  }

  return card
}

// ─── Load Image Thumbnail ───────────────────────────────────────────────────────
async function loadImageThumbnail(card, imagePath) {
  try {
    const base64 = await window.salvacopia.readImage(imagePath)
    if (base64) {
      const skeleton = card.querySelector('.skeleton')
      if (skeleton) {
        const img = document.createElement('img')
        img.src = base64
        img.alt = 'Clipboard image'
        skeleton.replaceWith(img)
      }
    }
  } catch {
    // Ignore image load errors
  }
}

// ─── Context Menu ───────────────────────────────────────────────────────────────
function setupContextMenu() {
  dom.contextMenu.querySelectorAll('.context-item').forEach(btn => {
    btn.addEventListener('click', async () => {
      const action = btn.dataset.action
      if (!state.contextItem) return

      switch (action) {
        case 'copy':
          await window.salvacopia.copyToClipboard(state.contextItem)
          showToast('📋 Copiato negli appunti!')
          break
        case 'pin':
          await window.salvacopia.togglePin(state.contextItem.id)
          await refreshItems()
          break
        case 'favorite':
          await window.salvacopia.toggleFavorite(state.contextItem.id)
          await refreshItems()
          break
        case 'delete':
          await window.salvacopia.deleteItem(state.contextItem.id)
          await refreshItems()
          await updateStats()
          showToast('🗑️ Elemento eliminato')
          break
      }

      closeContextMenu()
    })
  })

  // Close context menu on click outside
  document.addEventListener('click', () => closeContextMenu())
  document.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('.clip-card')) {
      closeContextMenu()
    }
  })
}

function showContextMenu(x, y) {
  dom.contextMenu.style.display = 'block'
  dom.contextMenu.style.left = `${Math.min(x, window.innerWidth - 200)}px`
  dom.contextMenu.style.top = `${Math.min(y, window.innerHeight - 180)}px`
}

function closeContextMenu() {
  dom.contextMenu.style.display = 'none'
  state.contextItem = null
}

// ─── Detail Panel ───────────────────────────────────────────────────────────────
function setupDetailPanel() {
  dom.detailClose.addEventListener('click', closeDetailPanel)
  dom.detailOverlay.addEventListener('click', (e) => {
    if (e.target === dom.detailOverlay) closeDetailPanel()
  })

  dom.detailCopy.addEventListener('click', async () => {
    if (!state.selectedItem) return
    await window.salvacopia.copyToClipboard(state.selectedItem)
    showToast('📋 Copiato negli appunti!')
  })

  dom.detailPin.addEventListener('click', async () => {
    if (!state.selectedItem) return
    const updated = await window.salvacopia.togglePin(state.selectedItem.id)
    state.selectedItem = updated
    await refreshItems()
  })

  dom.detailFav.addEventListener('click', async () => {
    if (!state.selectedItem) return
    const updated = await window.salvacopia.toggleFavorite(state.selectedItem.id)
    state.selectedItem = updated
    await refreshItems()
  })

  dom.detailDelete.addEventListener('click', async () => {
    if (!state.selectedItem) return
    await window.salvacopia.deleteItem(state.selectedItem.id)
    closeDetailPanel()
    await refreshItems()
    await updateStats()
    showToast('🗑️ Elemento eliminato')
  })
}

async function openDetailPanel(item) {
  state.selectedItem = item
  const typeInfo = getTypeInfo(item.content_type)

  dom.detailTitle.textContent = `${typeInfo.icon} ${typeInfo.label}`

  // Meta info
  dom.detailMeta.innerHTML = `
    <span class="detail-meta-item">📅 ${formatDate(item.created_at)}</span>
    <span class="detail-meta-item">📦 ${formatSize(item.byte_size)}</span>
    <span class="detail-meta-item">🏷️ ${item.content_type}</span>
    ${item.is_pinned ? '<span class="detail-meta-item">📌 Fissato</span>' : ''}
    ${item.is_favorite ? '<span class="detail-meta-item">❤️ Preferito</span>' : ''}
  `

  // Content
  if (item.content_type === 'image') {
    const base64 = await window.salvacopia.readImage(item.content)
    dom.detailContent.className = 'detail-content'
    dom.detailContent.innerHTML = base64 ? `<img src="${base64}" alt="Clipboard image">` : 'Immagine non disponibile'
  } else if (item.content_type === 'code') {
    dom.detailContent.className = 'detail-content detail-content--code'
    dom.detailContent.textContent = item.content
  } else {
    dom.detailContent.className = 'detail-content'
    dom.detailContent.textContent = item.content
  }

  // Update button labels
  dom.detailPin.textContent = item.is_pinned ? '📌 Sfissa' : '📌 Fissa'
  dom.detailFav.textContent = item.is_favorite ? '💔 Rimuovi' : '❤️ Preferito'

  dom.detailOverlay.classList.add('open')
}

function closeDetailPanel() {
  dom.detailOverlay.classList.remove('open')
  state.selectedItem = null
}

// ─── Stats Bar ──────────────────────────────────────────────────────────────────
function setupStatsBar() {
  // Export button
  dom.statsExport.addEventListener('click', async () => {
    const success = await window.salvacopia.exportHistory('json')
    if (success) showToast('📁 Cronologia esportata!')
  })

  // Toggle monitoring
  dom.statsStatus.addEventListener('click', async () => {
    const isActive = await window.salvacopia.toggleMonitoring()
    updateMonitoringUI(isActive)
  })
}

async function updateStats() {
  try {
    const stats = await window.salvacopia.getStats()
    dom.statsCount.textContent = `${stats.totalItems.toLocaleString()} elementi`
    dom.statsSize.textContent = formatSize(stats.totalSizeBytes)
  } catch {
    // Ignore
  }
}

function updateMonitoringUI(isActive) {
  dom.statusDot.className = isActive ? 'status-dot status-dot--active' : 'status-dot status-dot--paused'
  dom.statusText.textContent = isActive ? 'Attivo' : 'In pausa'
}

// ─── Scroll Loading ─────────────────────────────────────────────────────────────
function setupScrollLoading() {
  dom.clipboardList.addEventListener('scroll', async () => {
    const { scrollTop, scrollHeight, clientHeight } = dom.clipboardList
    if (scrollTop + clientHeight >= scrollHeight - 100 && state.hasMore && !state.isLoading) {
      state.offset += state.limit
      await loadItems()
    }
  })
}

// ─── Clipboard Listener (real-time updates) ─────────────────────────────────────
function setupClipboardListener() {
  window.salvacopia.onNewItem((item) => {
    // Prepend new item to the list
    state.items.unshift(item)

    // Render the new card at the top
    const existingCards = dom.clipboardList.querySelectorAll('.clip-card')
    const card = createCard(item, 0)

    if (existingCards.length > 0) {
      dom.clipboardList.insertBefore(card, existingCards[0])
    } else {
      dom.emptyState.style.display = 'none'
      dom.clipboardList.appendChild(card)
    }

    updateStats()
  })
}

// ─── Refresh Items ──────────────────────────────────────────────────────────────
async function refreshItems() {
  state.offset = 0
  state.items = []
  state.hasMore = true
  await loadItems()
}

// ─── Utility: Type Info ─────────────────────────────────────────────────────────
function getTypeInfo(type) {
  const types = {
    text: { icon: '📝', label: 'Testo' },
    code: { icon: '💻', label: 'Codice' },
    link: { icon: '🔗', label: 'Link' },
    image: { icon: '🖼️', label: 'Immagine' },
    html: { icon: '🌐', label: 'HTML' },
    rtf: { icon: '📄', label: 'RTF' },
    file: { icon: '📁', label: 'File' }
  }
  return types[type] || { icon: '📋', label: type || 'Altro' }
}

// ─── Utility: Time Ago ─────────────────────────────────────────────────────────
function formatTimeAgo(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr.replace(' ', 'T'))
  const now = new Date()
  const diff = Math.floor((now - date) / 1000)

  if (diff < 5) return 'adesso'
  if (diff < 60) return `${diff}s fa`
  if (diff < 3600) return `${Math.floor(diff / 60)}m fa`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h fa`
  if (diff < 604800) return `${Math.floor(diff / 86400)}g fa`
  return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })
}

// ─── Utility: Format Date ───────────────────────────────────────────────────────
function formatDate(dateStr) {
  if (!dateStr) return ''
  const date = new Date(dateStr.replace(' ', 'T'))
  return date.toLocaleString('it-IT', {
    day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  })
}

// ─── Utility: Format Size ───────────────────────────────────────────────────────
function formatSize(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`
}

// ─── Utility: Escape HTML ───────────────────────────────────────────────────────
function escapeHtml(text) {
  if (!text) return ''
  const div = document.createElement('div')
  div.textContent = text
  return div.innerHTML
}

// ─── Utility: Toast ─────────────────────────────────────────────────────────────
let toastTimer = null
function showToast(message) {
  dom.toast.textContent = message
  dom.toast.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    dom.toast.classList.remove('show')
  }, 2000)
}

// ─── Start ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', init)
