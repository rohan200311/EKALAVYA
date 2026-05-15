# ProctorAI Secure Browser

A production-style Electron-based secure exam browser that integrates with the ProctorAI React + FastAPI platform.

## Quick Start

### Prerequisites
- Node.js 18+
- ProctorAI Backend running on `http://localhost:8000`
- ProctorAI Frontend running on `http://localhost:5173`

### 1. Install dependencies
```bash
cd proctorAI/secure-browser
npm install
```

### 2. Run in development mode (DevTools enabled)
```bash
npm run dev
# or double-click start-dev.bat on Windows
```

### 3. Run in production mode (DevTools disabled, full lockdown)
```bash
npm start
# or double-click start-prod.bat on Windows
```

### 4. Run with Windows OS lockdown (Administrator)
For a stronger MSB-style demo on a supervised Windows machine:

```bash
# Run from an elevated terminal
npm run lockdown:start

# or right-click "Run as administrator"
start-locked-prod.bat
```

This applies reversible Windows policies, switches to PC-screen-only display mode, stops Explorer while the secure browser runs, launches Electron, and restores policies after Electron exits.

Manual scripts:
- `npm run lockdown:apply`
- `npm run lockdown:remove`
- `apply-os-lockdown.bat`
- `remove-os-lockdown.bat`

Important: run `remove-os-lockdown.bat` if a demo is interrupted before cleanup. Some policies may require sign out/in before Windows fully refreshes them.

### 5. Build Windows installer
For hosted deployment, create `config.json` first so the Secure Browser opens your public site instead of localhost:

```json
{
  "frontendUrl": "https://your-frontend-domain.com",
  "backendWs": "wss://api.yourdomain.com"
}
```

```bash
npm run build:win
```
Output: `dist/ProctorAI Secure Browser Setup 1.0.0.exe`

---

## Architecture

```
secure-browser/
├── main.js              ← Electron main process (lockdown, IPC, WebSocket)
├── preload.js           ← Secure bridge: keyboard intercept + contextBridge API
├── renderer/
│   └── splash.html      ← Animated startup splash screen
├── assets/
│   ├── icon.ico         ← App icon (replace with real 256x256 for production)
│   └── installer.nsh    ← NSIS installer customization
├── electron-builder.json ← Build config
├── windows-lockdown/     ← Optional admin OS-lockdown scripts
├── package.json
├── start-dev.bat        ← Dev launcher (Windows)
├── start-prod.bat       ← Prod launcher (Windows)
└── start-locked-prod.bat ← Prod launcher + Windows lockdown
```

Frontend integration files (in `../frontend/src/`):
```
components/SecureBrowserOverlay.jsx   ← Overlay UI (warnings, toasts, close confirmation)
hooks/useSecureBrowser.js             ← Drop-in hook for StudentExam.jsx
```

---

## Security Features

| Feature | Implementation |
|---|---|
| Kiosk / Fullscreen | `kiosk: true`, `fullscreen: true`, auto-restore on exit |
| DevTools blocked | `devtools-opened` intercepted + F12/Ctrl+Shift+I in preload |
| Navigation blocked | `will-navigate` + keyboard shortcuts blocked in preload |
| New tabs/windows | `setWindowOpenHandler` → `deny` |
| Clipboard blocked | `copy/cut/paste` event capture in preload |
| Context menu | Blocked in both main + preload |
| Download blocked | `will-download` → `preventDefault` |
| Focus loss | `blur` event → overlay + auto-refocus |
| Fullscreen exit | `leave-full-screen` → restore + violation |
| Window close | Intercepted → confirmation dialog |
| Multi-monitor | `screen.getAllDisplays()` check on startup |
| Single instance | `app.requestSingleInstanceLock()` |
| System suspend | `powerMonitor` events → violation |
| Screen lock | `powerMonitor` events → violation |
| OS policy lockdown | Optional admin scripts disable Task Manager, Windows hotkeys, Run, Control Panel, shell context menus, drive browsing |
| Single-display mode | Optional admin launcher calls `DisplaySwitch.exe /internal` |
| Explorer shell lockdown | Optional admin launcher stops Explorer during exam and restarts it during cleanup |

---

## Windows OS Lockdown Layer

Files:
- `windows-lockdown/Apply-Lockdown.ps1`
- `windows-lockdown/Remove-Lockdown.ps1`
- `windows-lockdown/Start-LockedExam.ps1`
- `apply-os-lockdown.bat`
- `remove-os-lockdown.bat`
- `start-locked-prod.bat`

What it does:
- Blocks Task Manager for the current user.
- Disables common Windows-key shortcuts through Explorer policy.
- Hides Run, Control Panel, shutdown/logoff UI, Explorer context menus, and drive browsing.
- Disables fast user switching, lock workstation, and change password prompts.
- Optionally forces PC-screen-only display mode.
- Optionally stops Explorer while the Electron secure browser is running.
- Writes a registry backup to `windows-lockdown/backup/lockdown-registry-backup.json`.
- Restores original values through `Remove-Lockdown.ps1`.

Limits:
- `Ctrl+Alt+Delete` and some secure attention keys are owned by Windows and cannot be blocked by Chromium/Electron alone.
- Full production lockdown should use a dedicated exam Windows account or device image.
- Assigned Access / Shell Launcher depends on Windows edition and deployment model, so this repo ships reversible local-policy scripts instead of silently replacing the machine shell.

---

## Violation Events

Events sent to backend via WebSocket (`/ws/{candidate_id}?role=student`):

```json
{
  "type": "LOCKDOWN_EVENT",
  "event": "DEVTOOLS_ATTEMPT",
  "severity": "HIGH",
  "timestamp": "2026-01-01T10:00:00.000Z",
  "candidate_id": "alice"
}
```

| Event | Severity |
|---|---|
| `DEVTOOLS_ATTEMPT` | HIGH |
| `FULLSCREEN_EXIT` | HIGH |
| `WINDOW_BLUR` | MEDIUM |
| `TAB_SWITCH` | MEDIUM |
| `REFRESH_ATTEMPT` | MEDIUM |
| `NAVIGATE_BACK/FORWARD` | MEDIUM |
| `NEW_WINDOW_ATTEMPT` | MEDIUM |
| `EXTERNAL_LINK_ATTEMPT` | MEDIUM |
| `CLIPBOARD_ATTEMPT` | LOW |
| `CONTEXT_MENU_ATTEMPT` | LOW |
| `DRAG_DROP_ATTEMPT` | LOW |
| `MULTIPLE_DISPLAYS` | HIGH |
| `SYSTEM_SUSPEND` | HIGH |
| `SCREEN_LOCK` | HIGH |
| `FORCE_CLOSE` | HIGH |

---

## React Integration

The `window.secureBrowser` API is exposed via `preload.js`:

```js
// In any React component
if (window.secureBrowser) {
  window.secureBrowser.setCandidateId('alice')
  window.secureBrowser.notifyExamStarted()
  window.secureBrowser.sendViolation('CUSTOM_EVENT', 'LOW')
}
```

Use the `useSecureBrowser()` hook in `StudentExam.jsx` for automatic lifecycle management.

---

## Building for Production

```bash
# Install dependencies
npm install

# Build Windows NSIS installer + portable exe
npm run build:win

# Output
dist/
  ProctorAI Secure Browser Setup 1.0.0.exe   ← Installer
  ProctorAI Secure Browser 1.0.0.exe          ← Portable
```

### Icon requirements
Replace `assets/icon.ico` with a real icon:
- Format: ICO
- Sizes: 16x16, 32x32, 48x48, 64x64, 128x128, 256x256
- Tools: https://www.icoconverter.com or ImageMagick

---

## Troubleshooting

**App won't start fullscreen**
→ Ensure `kiosk` mode is supported on your display driver. Try `npm run dev` first.

**WebSocket not connecting**
→ Ensure backend is running on port 8000. Check Windows Firewall.

**Frontend not loading**
→ Ensure Vite dev server is running on port 5173 before launching Electron.

**DevTools open in prod**
→ Ensure you're not passing `--dev` flag. Run `npm start` (not `npm run dev`).

**Build fails: missing icon**
→ Run `node assets/create-icon.js` to generate a placeholder, or add a real ICO file.
