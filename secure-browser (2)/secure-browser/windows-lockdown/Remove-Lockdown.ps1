param(
  [switch]$RestartExplorer
)

$ErrorActionPreference = "Stop"

function Assert-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run this script as Administrator."
  }
}

function Ensure-Key($Path) {
  if (-not (Test-Path $Path)) {
    New-Item -Path $Path -Force | Out-Null
  }
}

Assert-Admin

$BackupPath = Join-Path $PSScriptRoot "backup\lockdown-registry-backup.json"
if (-not (Test-Path $BackupPath)) {
  Write-Host "No lockdown backup found. Removing known ProctorAI policy values."

  $known = @(
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System"; Name = "DisableTaskMgr" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoWinKeys" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoRun" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoClose" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoLogoff" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoControlPanel" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoViewContextMenu" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoTrayContextMenu" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoFileMenu" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoFind" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoDrives" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"; Name = "NoViewOnDrive" },
    @{ Path = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Attachments"; Name = "SaveZoneInformation" },
    @{ Path = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System"; Name = "HideFastUserSwitching" },
    @{ Path = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System"; Name = "DisableLockWorkstation" },
    @{ Path = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System"; Name = "DisableChangePassword" }
  )

  foreach ($item in $known) {
    if (Test-Path $item.Path) {
      Remove-ItemProperty -Path $item.Path -Name $item.Name -ErrorAction SilentlyContinue
      Write-Host "[OK] Removed $($item.Path)\$($item.Name)"
    }
  }
} else {
  $backup = Get-Content -Path $BackupPath -Raw | ConvertFrom-Json
  foreach ($item in $backup.Items) {
    if ($item.Exists) {
      Ensure-Key $item.Path
      New-ItemProperty -Path $item.Path -Name $item.Name -PropertyType DWord -Value ([int]$item.Value) -Force | Out-Null
      Write-Host "[OK] Restored $($item.Path)\$($item.Name) = $($item.Value)"
    } else {
      if (Test-Path $item.Path) {
        Remove-ItemProperty -Path $item.Path -Name $item.Name -ErrorAction SilentlyContinue
        Write-Host "[OK] Removed $($item.Path)\$($item.Name)"
      }
    }
  }

  Remove-Item -Path $BackupPath -Force
  Write-Host "[OK] Removed backup file."
}

if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) {
  Start-Process explorer.exe
}

if ($RestartExplorer) {
  Get-Process explorer -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Process explorer.exe
}

Write-Host "Lockdown removed. Sign out/in if Windows still shows cached restrictions."
