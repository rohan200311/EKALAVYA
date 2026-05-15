'use strict'

const { contextBridge, ipcRenderer } = require('electron')

let lockdownActive = false

ipcRenderer.on('lockdown-active', (_event, active) => {
  lockdownActive = !!active
})

ipcRenderer.invoke('get-exam-state')
  .then((state) => { lockdownActive = !!state?.examActive })
  .catch(() => {})

function onIpc(channel, fn) {
  const listener = (_event, data) => fn(data)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

// ─── Blocked keyboard shortcuts ─────────────────────────────────────────────
const BLOCKED_KEYS = new Map([
  // DevTools
  ['f12',            { event: 'DEVTOOLS_ATTEMPT',   severity: 'HIGH' }],
  ['ctrl+shift+i',   { event: 'DEVTOOLS_ATTEMPT',   severity: 'HIGH' }],
  ['ctrl+shift+j',   { event: 'DEVTOOLS_ATTEMPT',   severity: 'HIGH' }],
  ['ctrl+shift+c',   { event: 'DEVTOOLS_ATTEMPT',   severity: 'HIGH' }],
  // Reload
  ['f5',             { event: 'REFRESH_ATTEMPT',    severity: 'MEDIUM' }],
  ['ctrl+r',         { event: 'REFRESH_ATTEMPT',    severity: 'MEDIUM' }],
  ['ctrl+shift+r',   { event: 'REFRESH_ATTEMPT',    severity: 'MEDIUM' }],
  // Navigation
  ['alt+left',       { event: 'NAVIGATE_BACK',      severity: 'MEDIUM' }],
  ['alt+right',      { event: 'NAVIGATE_FORWARD',   severity: 'MEDIUM' }],
  // New tab / window
  ['ctrl+t',         { event: 'NEW_TAB_ATTEMPT',    severity: 'MEDIUM' }],
  ['ctrl+n',         { event: 'NEW_WINDOW_ATTEMPT', severity: 'MEDIUM' }],
  ['ctrl+w',         { event: 'CLOSE_TAB_ATTEMPT',  severity: 'LOW' }],
  // Address bar / search
  ['ctrl+l',         { event: 'ADDRESS_BAR',        severity: 'LOW' }],
  ['ctrl+k',         { event: 'ADDRESS_BAR',        severity: 'LOW' }],
  // Clipboard
  ['ctrl+c',         { event: 'CLIPBOARD_ATTEMPT',  severity: 'LOW' }],
  ['ctrl+x',         { event: 'CLIPBOARD_ATTEMPT',  severity: 'LOW' }],
  ['ctrl+v',         { event: 'CLIPBOARD_ATTEMPT',  severity: 'LOW' }],
  ['ctrl+a',         { event: 'SELECT_ALL',         severity: 'LOW' }],
  // Find
  ['ctrl+f',         { event: 'FIND_ATTEMPT',       severity: 'LOW' }],
  // Save / print
  ['ctrl+s',         { event: 'SAVE_ATTEMPT',       severity: 'LOW' }],
  ['ctrl+p',         { event: 'PRINT_ATTEMPT',      severity: 'MEDIUM' }],
  // Zoom
  ['ctrl+=',         { event: 'ZOOM_ATTEMPT',       severity: 'LOW' }],
  ['ctrl+-',         { event: 'ZOOM_ATTEMPT',       severity: 'LOW' }],
  // System-level
  ['alt+tab',        { event: 'ALT_TAB_ATTEMPT',    severity: 'HIGH' }],
  ['alt+f4',         { event: 'ALT_F4_ATTEMPT',     severity: 'HIGH' }],
  ['ctrl+alt+delete',{ event: 'CTRL_ALT_DEL',       severity: 'HIGH' }],
  ['meta+meta',      { event: 'WINDOWS_KEY',        severity: 'HIGH' }],
  // Escape (prevent accidental fullscreen exit in some contexts)
])

function getKeyCombo(e) {
  const parts = []
  if (e.ctrlKey)  parts.push('ctrl')
  if (e.altKey)   parts.push('alt')
  if (e.shiftKey) parts.push('shift')
  if (e.metaKey)  parts.push('meta')
  const key = e.key === ' ' ? 'space' : e.key
  parts.push(key)
  return parts.join('+').toLowerCase()
}

// ─── Keyboard interceptor ────────────────────────────────────────────────────
window.addEventListener('keydown', (e) => {
  if (!lockdownActive) return

  const combo = getKeyCombo(e)
  const violation = BLOCKED_KEYS.get(combo)

  if (violation) {
    e.preventDefault()
    e.stopImmediatePropagation()
    ipcRenderer.send('renderer-violation', {
      event: violation.event,
      severity: violation.severity,
      extra: { combo },
    })
  }

  // Also block all F-keys individually
  if (/^F\d+$/.test(e.key) && e.key !== 'F5') {
    e.preventDefault()
  }
}, true)

// ─── Context menu block ──────────────────────────────────────────────────────
window.addEventListener('contextmenu', (e) => {
  if (!lockdownActive) return

  e.preventDefault()
  ipcRenderer.send('renderer-violation', {
    event: 'CONTEXT_MENU_ATTEMPT',
    severity: 'LOW',
    extra: {},
  })
}, true)

// ─── Clipboard intercept ─────────────────────────────────────────────────────
;['copy', 'cut', 'paste'].forEach(eventName => {
  window.addEventListener(eventName, (e) => {
    if (!lockdownActive) return

    e.preventDefault()
    ipcRenderer.send('renderer-violation', {
      event: 'CLIPBOARD_ATTEMPT',
      severity: 'LOW',
      extra: { action: eventName },
    })
  }, true)
})

// ─── Drag & Drop block ───────────────────────────────────────────────────────
window.addEventListener('dragover',  (e) => {
  if (lockdownActive) e.preventDefault()
}, true)
window.addEventListener('drop',      (e) => {
  if (!lockdownActive) return

  e.preventDefault()
  ipcRenderer.send('renderer-violation', {
    event: 'DRAG_DROP_ATTEMPT',
    severity: 'LOW',
    extra: {},
  })
}, true)

// ─── Visibility change (tab switch) ─────────────────────────────────────────
document.addEventListener('visibilitychange', () => {
  if (!lockdownActive) return

  if (document.visibilityState === 'hidden') {
    ipcRenderer.send('renderer-violation', {
      event: 'TAB_SWITCH',
      severity: 'MEDIUM',
      extra: {},
    })
  }
})

// ─── Window blur ─────────────────────────────────────────────────────────────
window.addEventListener('blur', () => {
  if (!lockdownActive) return

  ipcRenderer.send('renderer-violation', {
    event: 'WINDOW_BLUR',
    severity: 'MEDIUM',
    extra: {},
  })
})

// ─── Exposed secure API ──────────────────────────────────────────────────────
contextBridge.exposeInMainWorld('secureBrowser', {
  // Identity
  setCandidateId: (id) => ipcRenderer.send('set-candidate-id', id),

  // Exam lifecycle
  notifyExamStarted: () => ipcRenderer.send('exam-started'),
  notifyExamEnded:   () => ipcRenderer.send('exam-ended'),

  // Manual violation reporting
  sendViolation: (event, severity, extra) =>
    ipcRenderer.send('send-violation', { event, severity, extra }),

  // WebSocket passthrough (for frame data etc.)
  wsSend: (data) => ipcRenderer.send('ws-send', data),

  // Overlay control
  dismissOverlay: () => ipcRenderer.send('overlay-dismissed'),

  // Close confirmation
  confirmClose: () => ipcRenderer.send('confirm-close'),

  // State query
  getExamState: () => ipcRenderer.invoke('get-exam-state'),
  checkDisplays: () => ipcRenderer.invoke('check-displays'),

  // Event listeners
  onViolation:        (fn) => onIpc('violation-event', fn),
  onWsStatus:         (fn) => onIpc('ws-status', fn),
  onWsMessage:        (fn) => onIpc('ws-message', fn),
  onShowOverlay:      (fn) => onIpc('show-overlay', fn),
  onShowCloseWarning: (fn) => onIpc('show-close-warning', fn),
  onLockdownActive:   (fn) => onIpc('lockdown-active', fn),
  onExamTerminated:   (fn) => onIpc('exam-terminated', fn),

  // Environment detection
  isSecureBrowser: true,
  platform: process.platform,
})
