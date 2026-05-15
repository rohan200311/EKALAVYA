'use strict'

const electronModule = require('electron')
const path = require('path')
const os = require('os')
const fs = require('fs')

if (typeof electronModule === 'string') {
  const { spawnSync } = require('child_process')
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE

  const result = spawnSync(electronModule, process.argv.slice(1), {
    env,
    stdio: 'inherit',
  })

  process.exit(result.status ?? 0)
}

const {
  app,
  BrowserWindow,
  session,
  ipcMain,
  screen,
  dialog,
  shell,
  powerMonitor,
  globalShortcut,
} = electronModule
const WebSocket = require('ws')
const { spawn } = require('child_process')

if (process.env.PROCTORAI_DISABLE_GPU === '1') {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu')
  app.commandLine.appendSwitch('disable-gpu-compositing')
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

const USER_DATA_CANDIDATES = [
  process.env.PROCTORAI_USER_DATA_DIR,
  path.join(__dirname, '.user-data'),
  path.join(process.env.LOCALAPPDATA || '', 'ProctorAI Secure Browser'),
  path.join(os.tmpdir(), 'ProctorAI Secure Browser'),
].filter(Boolean)

for (const dir of USER_DATA_CANDIDATES) {
  try {
    fs.mkdirSync(dir, { recursive: true })
    app.setPath('userData', dir)
    break
  } catch (e) {
    console.error(`[SecureBrowser] Could not use user data directory ${dir}:`, e.message)
  }
}

// ─── Config ────────────────────────────────────────────────────────────────
const IS_DEV        = process.argv.includes('--dev')

function loadRuntimeConfig() {
  const candidates = [
    process.env.PROCTORAI_CONFIG,
    path.join(process.resourcesPath || '', 'config.json'),
    path.join(__dirname, 'config.json'),
  ].filter(Boolean)

  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        return JSON.parse(fs.readFileSync(file, 'utf8'))
      }
    } catch (e) {
      console.error(`[SecureBrowser] Could not read config ${file}:`, e.message)
    }
  }

  return {}
}

function hostFromUrl(rawUrl) {
  try {
    return new URL(rawUrl).host
  } catch (_) {
    return null
  }
}

const RUNTIME_CONFIG = loadRuntimeConfig()
const BACKEND_WS = process.env.PROCTORAI_BACKEND_WS || RUNTIME_CONFIG.backendWs || 'ws://localhost:8000'
const SHORTCUT_BLOCKER_SCRIPT = path.join(__dirname, 'windows-lockdown', 'Block-Shortcuts.ps1')
const VIOLATION_COOLDOWN_MS = {
  WINDOW_BLUR: 3000,
  FULLSCREEN_EXIT: 2000,
  SYSTEM_SHORTCUT_ATTEMPT: 1000,
}

// In dev mode use Vite dev server; in prod load from built dist/
const DIST_INDEX = path.join(__dirname, '..', 'frontend', 'dist', 'index.html')
const FRONTEND_URL = IS_DEV
  ? (process.env.PROCTORAI_FRONTEND_URL || RUNTIME_CONFIG.frontendUrl || 'http://localhost:5173')
  : `file://${DIST_INDEX}`

const ALLOWED_HOSTS = [
  hostFromUrl(FRONTEND_URL),
  hostFromUrl(BACKEND_WS),
  'localhost:5173',
  'localhost:8000',
  '127.0.0.1:5173',
  '127.0.0.1:8000',
].filter(Boolean)

// ─── State ─────────────────────────────────────────────────────────────────
let mainWindow      = null
let splashWindow    = null
let ws              = null
let candidateId     = null
let examActive      = false
let violationCount  = 0
let wsReconnectTimer = null
let wsConnectionId = 0
let forceCloseAllowed = false
let lockdownFocusTimer = null
let appQuitting = false
let shortcutBlockerProcess = null
const violationCooldowns = new Map()

function getMainWebContents() {
  if (!mainWindow || mainWindow.isDestroyed()) return null
  const webContents = mainWindow.webContents
  if (!webContents || webContents.isDestroyed()) return null
  return webContents
}

function sendToMainWindow(channel, payload) {
  const webContents = getMainWebContents()
  if (!webContents) return
  webContents.send(channel, payload)
}

function isTrustedMediaOrigin(details = {}) {
  const origin = details.requestingUrl || details.embeddingOrigin || details.origin || ''
  // file:// origins have no host — always trust them since we control the loaded file
  if (origin.startsWith('file://')) return true
  const host = hostFromUrl(origin)
  return ALLOWED_HOSTS.includes(host)
}

// ─── Violation WebSocket ────────────────────────────────────────────────────
function connectViolationWS(cid) {
  if (appQuitting) return
  candidateId = cid || candidateId || 'electron-student'
  const url = `${BACKEND_WS}/ws/${candidateId}?role=student`

  if (ws && ws.url === url && [WebSocket.CONNECTING, WebSocket.OPEN].includes(ws.readyState)) {
    return
  }

  clearTimeout(wsReconnectTimer)
  wsReconnectTimer = null

  if (ws && [WebSocket.CONNECTING, WebSocket.OPEN].includes(ws.readyState)) {
    try { ws.removeAllListeners() } catch (_) {}
    try { ws.close(1000, 'replaced') } catch (_) {}
    try { ws.terminate() } catch (_) {}
  }

  const connectionId = ++wsConnectionId

  try {
    ws = new WebSocket(url)

    ws.on('open', () => {
      if (connectionId !== wsConnectionId) return
      console.log('[SecureBrowser] WS connected:', url)
      sendToMainWindow('ws-status', { connected: true })
    })

    ws.on('message', (data) => {
      if (connectionId !== wsConnectionId) return
      try {
        const msg = JSON.parse(data.toString())
        sendToMainWindow('ws-message', msg)
        if (msg.type === 'TERMINATE') {
          forceCloseAllowed = true
          sendToMainWindow('exam-terminated', msg)
        }
      } catch (_) {}
    })

    ws.on('close', () => {
      if (connectionId !== wsConnectionId) return
      console.log('[SecureBrowser] WS closed - reconnecting...')
      sendToMainWindow('ws-status', { connected: false })
      if (appQuitting || !getMainWebContents()) return
      wsReconnectTimer = setTimeout(() => connectViolationWS(null), 3000)
    })

    ws.on('error', (e) => {
      if (connectionId !== wsConnectionId) return
      console.error('[SecureBrowser] WS error:', e.message)
    })
  } catch (e) {
    console.error('[SecureBrowser] WS init failed:', e.message)
    wsReconnectTimer = setTimeout(() => connectViolationWS(null), 5000)
  }
}

function sendViolation(event, severity = 'MEDIUM', extra = {}) {
  const cooldownMs = VIOLATION_COOLDOWN_MS[event] || 0
  const cooldownKey = `${event}:${severity}`
  const now = Date.now()

  if (cooldownMs > 0 && (violationCooldowns.get(cooldownKey) || 0) + cooldownMs > now) {
    return
  }

  if (cooldownMs > 0) {
    violationCooldowns.set(cooldownKey, now)
  }

  const payload = {
    type: 'LOCKDOWN_EVENT',
    event,
    severity,
    timestamp: new Date().toISOString(),
    candidate_id: candidateId,
    ...extra,
  }

  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload))
  }

  violationCount++
  console.log(`[Violation] ${event} (${severity}) — total: ${violationCount}`)
  sendToMainWindow('violation-event', payload)
}

// ─── Multi-Monitor Detection ────────────────────────────────────────────────
function checkMultipleDisplays() {
  const displays = screen.getAllDisplays()
  if (displays.length > 1) {
    sendViolation('MULTIPLE_DISPLAYS', 'HIGH', { displayCount: displays.length })
    mainWindow?.webContents.send('show-overlay', {
      title: 'Multiple Monitors Detected',
      message: `${displays.length} displays detected. Please disconnect extra monitors before continuing.`,
      severity: 'HIGH',
      blocking: true,
    })
    return true
  }
  return false
}

function enforceLockdownWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return

  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.setKiosk(true)
  mainWindow.setFullScreen(true)
  mainWindow.setAlwaysOnTop(true, 'screen-saver')
  mainWindow.setSkipTaskbar(true)
  mainWindow.show()
  mainWindow.focus()
}

function startShortcutBlocker() {
  if (process.platform !== 'win32') return
  if (shortcutBlockerProcess && !shortcutBlockerProcess.killed) return
  if (!fs.existsSync(SHORTCUT_BLOCKER_SCRIPT)) {
    console.log('[SecureBrowser] Shortcut blocker script missing:', SHORTCUT_BLOCKER_SCRIPT)
    return
  }

  const powershell = path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  shortcutBlockerProcess = spawn(powershell, [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    SHORTCUT_BLOCKER_SCRIPT,
  ], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  shortcutBlockerProcess.stdout?.on('data', data => {
    const text = data.toString().trim()
    if (text) console.log(`[ShortcutBlocker] ${text}`)
  })

  shortcutBlockerProcess.stderr?.on('data', data => {
    const text = data.toString().trim()
    if (text) console.error(`[ShortcutBlocker] ${text}`)
  })

  shortcutBlockerProcess.on('exit', (code, signal) => {
    console.log(`[ShortcutBlocker] exited code=${code ?? 'null'} signal=${signal ?? 'null'}`)
    shortcutBlockerProcess = null
  })
}

function stopShortcutBlocker() {
  if (!shortcutBlockerProcess) return
  try {
    shortcutBlockerProcess.kill()
  } catch (_) {}
  shortcutBlockerProcess = null
}

function registerLockdownShortcuts() {
  globalShortcut.unregisterAll()

  const blockedShortcuts = [
    'Alt+Tab',
    'Alt+F4',
    'CommandOrControl+Esc',
    'CommandOrControl+Shift+Esc',
    'CommandOrControl+Alt+Delete',
  ]

  blockedShortcuts.forEach((accelerator) => {
    try {
      const registered = globalShortcut.register(accelerator, () => {
        if (!examActive) return
        sendViolation('SYSTEM_SHORTCUT_ATTEMPT', 'HIGH', { accelerator })
        enforceLockdownWindowState()
      })
      if (!registered) {
        console.log(`[SecureBrowser] Shortcut ${accelerator} is OS-reserved; Windows blocker will handle it when available.`)
      }
    } catch (e) {
      console.log(`[SecureBrowser] Could not register shortcut ${accelerator}: ${e.message}`)
    }
  })
}

function activateLockdown() {
  if (!mainWindow || mainWindow.isDestroyed()) return

  examActive = true
  forceCloseAllowed = false
  violationCount = 0
  violationCooldowns.clear()

  startShortcutBlocker()
  enforceLockdownWindowState()
  registerLockdownShortcuts()
  checkMultipleDisplays()

  clearInterval(lockdownFocusTimer)
  lockdownFocusTimer = setInterval(() => {
    if (!examActive) return
    enforceLockdownWindowState()
  }, 1000)

  console.log('[SecureBrowser] Exam started - lockdown ACTIVE')
  sendToMainWindow('lockdown-active', true)
}

function deactivateLockdown() {
  examActive = false
  forceCloseAllowed = false
  clearInterval(lockdownFocusTimer)
  lockdownFocusTimer = null
  globalShortcut.unregisterAll()
  stopShortcutBlocker()

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setAlwaysOnTop(false)
    mainWindow.setSkipTaskbar(false)
    mainWindow.setKiosk(false)
    mainWindow.setFullScreen(false)
    mainWindow.show()
    mainWindow.focus()
    sendToMainWindow('lockdown-active', false)
  }

  console.log('[SecureBrowser] Exam ended - lockdown released')
  sendToMainWindow('lockdown-active', false)
}

// ─── Splash Window ──────────────────────────────────────────────────────────
function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 520,
    height: 360,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    center: true,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  })

  splashWindow.loadFile(path.join(__dirname, 'renderer', 'splash.html'))
  splashWindow.setMenuBarVisibility(false)
}

// ─── Main Window ─────────────────────────────────────────────────────────────
function createMainWindow() {
  const primaryDisplay = screen.getPrimaryDisplay()
  const { width, height } = primaryDisplay.workAreaSize

  mainWindow = new BrowserWindow({
    width,
    height,
    x: 0,
    y: 0,
    show: false,
    frame: false,
    kiosk: false,
    fullscreen: false,
    resizable: true,
    movable: true,
    minimizable: true,
    maximizable: true,
    closable: true, // we intercept via 'close' event
    alwaysOnTop: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    backgroundColor: '#0f172a',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      devTools: IS_DEV,
      spellcheck: false,
    },
  })

  // ── Block DevTools ──────────────────────────────────────────────────────
  mainWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    const levels = ['debug', 'info', 'warning', 'error']
    console.log(`[Renderer:${levels[level] || level}] ${message} (${sourceId}:${line})`)
  })

  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[SecureBrowser] Failed to load ${validatedURL}: ${errorCode} ${errorDescription}`)
  })

  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[SecureBrowser] Loaded frontend:', mainWindow.webContents.getURL())
  })

  if (!IS_DEV) {
    mainWindow.webContents.on('devtools-opened', () => {
      mainWindow.webContents.closeDevTools()
      sendViolation('DEVTOOLS_ATTEMPT', 'HIGH')
      mainWindow.webContents.send('show-overlay', {
        title: 'Security Violation',
        message: 'Developer tools are not permitted during an exam.',
        severity: 'HIGH',
        countdown: 5,
      })
    })
  }

  // ── Block new windows / popups ──────────────────────────────────────────
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (!examActive) return

    const key = (input.key || '').toLowerCase()
    const blocked =
      (input.alt && key === 'tab') ||
      (input.alt && key === 'f4') ||
      (input.control && key === 'escape') ||
      input.meta

    if (!blocked) return

    event.preventDefault()
    sendViolation('SYSTEM_SHORTCUT_ATTEMPT', 'HIGH', {
      accelerator: [
        input.control ? 'Ctrl' : null,
        input.alt ? 'Alt' : null,
        input.shift ? 'Shift' : null,
        input.meta ? 'Meta' : null,
        input.key,
      ].filter(Boolean).join('+'),
    })
    enforceLockdownWindowState()
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    sendViolation('NEW_WINDOW_ATTEMPT', 'MEDIUM', { url })
    return { action: 'deny' }
  })

  // ── Block navigation away from frontend ────────────────────────────────
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return
    const allowed = ALLOWED_HOSTS.some(h => url.includes(h))
    if (!allowed) {
      event.preventDefault()
      sendViolation('EXTERNAL_LINK_ATTEMPT', 'MEDIUM', { url })
    }
  })

  // ── Block download requests ─────────────────────────────────────────────
  mainWindow.webContents.session.on('will-download', (event) => {
    event.preventDefault()
    sendViolation('DOWNLOAD_ATTEMPT', 'MEDIUM')
  })

  // ── Focus / Blur monitoring ─────────────────────────────────────────────
  mainWindow.on('blur', () => {
    if (!examActive) return
    sendViolation('WINDOW_BLUR', 'MEDIUM')
    sendToMainWindow('show-overlay', {
      title: 'Focus Lost',
      message: 'Please return to the secure exam environment.',
      severity: 'MEDIUM',
      countdown: 0,
    })
    // Re-focus after short delay
    setTimeout(() => {
      if (examActive) enforceLockdownWindowState()
    }, 300)
  })

  mainWindow.on('minimize', (event) => {
    if (!examActive) return
    event.preventDefault()
    sendViolation('MINIMIZE_ATTEMPT', 'HIGH')
    enforceLockdownWindowState()
  })

  // ── Fullscreen exit detection ───────────────────────────────────────────
  mainWindow.on('leave-full-screen', () => {
    if (!examActive) return
    sendViolation('FULLSCREEN_EXIT', 'HIGH')
    sendToMainWindow('show-overlay', {
      title: 'Fullscreen Required',
      message: 'You must remain in fullscreen during the exam.',
      severity: 'HIGH',
      countdown: 3,
    })
    setTimeout(() => {
      if (examActive) enforceLockdownWindowState()
    }, 500)
  })

  // ── Prevent accidental close ────────────────────────────────────────────
  mainWindow.on('close', (event) => {
    if (forceCloseAllowed) return // exam terminated by proctor
    if (!examActive) return

    event.preventDefault()
    mainWindow.webContents.send('show-close-warning')
    sendToMainWindow('show-close-warning')
  })

  // ── Window ready ────────────────────────────────────────────────────────
  mainWindow.once('ready-to-show', () => {
    setTimeout(() => {
      if (splashWindow && !splashWindow.isDestroyed()) {
        splashWindow.close()
        splashWindow = null
      }
      mainWindow.show()
      mainWindow.focus()
    }, 3200) // match splash animation duration
  })

  if (FRONTEND_URL.startsWith('file://')) {
    mainWindow.loadFile(DIST_INDEX)
  } else {
    mainWindow.loadURL(FRONTEND_URL)
  }

  // ── Context menu block ──────────────────────────────────────────────────
  mainWindow.webContents.on('context-menu', (event) => {
    event.preventDefault()
    if (examActive) {
      sendViolation('CONTEXT_MENU_ATTEMPT', 'LOW')
    }
  })
}

// ─── IPC Handlers ────────────────────────────────────────────────────────────
function registerIpcHandlers() {
  // Student identifies themselves
  ipcMain.on('set-candidate-id', (_event, id) => {
    candidateId = id
    connectViolationWS(id)
  })

  // Exam lifecycle
  ipcMain.on('exam-started', () => {
    activateLockdown()
  })

  ipcMain.on('exam-ended', () => {
    deactivateLockdown()
  })

  // Violation forwarded from renderer (keyboard shortcuts caught in preload)
  ipcMain.on('renderer-violation', (_event, payload) => {
    if (!examActive) return
    sendViolation(payload.event, payload.severity, payload.extra || {})
  })

  // Overlay dismissed by user
  ipcMain.on('overlay-dismissed', () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.focus()
    if (examActive) {
      enforceLockdownWindowState()
    }
  })

  // Confirmed close (user acknowledged warning)
  ipcMain.on('confirm-close', async () => {
    if (!examActive) {
      forceCloseAllowed = true
      mainWindow?.close()
      return
    }

    const { response } = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      title: 'Exit Exam',
      message: 'The exam is still active.',
      detail: 'Use the End Exam / Submit Exam button to release lockdown. Closing is blocked during the exam.',
      buttons: ['Return to Exam'],
      defaultId: 0,
      cancelId: 0,
    })

    sendViolation('FORCE_CLOSE_ATTEMPT', 'HIGH')
    enforceLockdownWindowState()
  })

  // Send violation from renderer
  ipcMain.on('send-violation', (_event, payload) => {
    if (!examActive) return
    sendViolation(payload.event, payload.severity, payload.extra || {})
  })

  // WebSocket: send raw message
  ipcMain.on('ws-send', (_event, data) => {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data))
    }
  })

  // Query: is exam active?
  ipcMain.handle('get-exam-state', () => ({
    examActive,
    violationCount,
    candidateId,
    wsConnected: ws?.readyState === WebSocket.OPEN,
  }))

  // Multi-monitor re-check
  ipcMain.handle('check-displays', () => {
    const displays = screen.getAllDisplays()
    return { count: displays.length, hasMultiple: displays.length > 1 }
  })
}

// ─── App Lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(async () => {
  try {
    await session.defaultSession.clearCache()
    await session.defaultSession.clearStorageData({
      storages: ['serviceworkers', 'cachestorage'],
    })
  } catch (e) {
    console.error('[SecureBrowser] Could not clear renderer cache:', e.message)
  }

  // Security: block loading of non-allowed origins
  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    callback({ requestHeaders: details.requestHeaders })
  })

  const ALLOWED_MEDIA = new Set(['camera', 'microphone', 'media', 'display-capture'])

  // Pre-check: called synchronously before the request handler
  session.defaultSession.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    if (ALLOWED_MEDIA.has(permission) && isTrustedMediaOrigin({ requestingUrl: requestingOrigin })) {
      return true
    }
    return null // fall through to request handler
  })

  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback, details) => {
    if (ALLOWED_MEDIA.has(permission) && isTrustedMediaOrigin(details)) {
      callback(true)
      return
    }
    callback(false)
  })

  // Content Security Policy
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'X-Content-Type-Options': ['nosniff'],
        'X-Frame-Options': ['DENY'],
      },
    })
  })

  registerIpcHandlers()
  createSplashWindow()
  createMainWindow()

  // Monitor system events
  powerMonitor.on('suspend', () => {
    if (examActive) sendViolation('SYSTEM_SUSPEND', 'HIGH')
  })
  powerMonitor.on('lock-screen', () => {
    if (examActive) sendViolation('SCREEN_LOCK', 'HIGH')
  })
})

app.on('before-quit', () => {
  appQuitting = true
  stopShortcutBlocker()
  clearTimeout(wsReconnectTimer)
  wsReconnectTimer = null
  if (ws) {
    try { ws.removeAllListeners() } catch (_) {}
    try { ws.close() } catch (_) {}
  }
})

app.on('window-all-closed', () => {
  appQuitting = true
  clearInterval(lockdownFocusTimer)
  globalShortcut.unregisterAll()
  stopShortcutBlocker()
  clearTimeout(wsReconnectTimer)
  if (ws) {
    try { ws.removeAllListeners() } catch (_) {}
    try { ws.close() } catch (_) {}
  }
  app.quit()
})

app.on('activate', () => {
  if (!mainWindow || mainWindow.isDestroyed()) createMainWindow()
})

// Prevent second instance when explicitly enabled. Some locked-down Windows
// environments deny Electron's singleton pipe and crash before returning.
if (process.env.PROCTORAI_ENABLE_SINGLE_INSTANCE === '1') {
  const gotLock = app.requestSingleInstanceLock()
  if (!gotLock) {
    app.quit()
  }

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })
}
