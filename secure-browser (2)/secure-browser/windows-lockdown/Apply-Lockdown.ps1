param(
  [switch]$ForceInternalDisplay,
  [switch]$RestartExplorer,
  [switch]$DisableExplorerShell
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

function Get-RegValue($Path, $Name) {
  if (-not (Test-Path $Path)) {
    return @{ Exists = $false; Value = $null }
  }

  $props = Get-ItemProperty -Path $Path -ErrorAction SilentlyContinue
  if ($null -eq $props -or -not ($props.PSObject.Properties.Name -contains $Name)) {
    return @{ Exists = $false; Value = $null }
  }

  return @{ Exists = $true; Value = $props.$Name }
}

function Set-PolicyValue($Path, $Name, $Type, $Value) {
  $current = Get-RegValue $Path $Name
  $script:Backup.Items += [ordered]@{
    Path = $Path
    Name = $Name
    Exists = $current.Exists
    Value = $current.Value
  }

  Ensure-Key $Path
  New-ItemProperty -Path $Path -Name $Name -PropertyType $Type -Value $Value -Force | Out-Null
  Write-Host "[OK] $Path\$Name = $Value"
}

Assert-Admin

$BackupDir = Join-Path $PSScriptRoot "backup"
if (-not (Test-Path $BackupDir)) {
  New-Item -Path $BackupDir -ItemType Directory -Force | Out-Null
}
$BackupPath = Join-Path $BackupDir "lockdown-registry-backup.json"

if (Test-Path $BackupPath) {
  throw "Backup already exists at $BackupPath. Run Remove-Lockdown.ps1 before applying again."
}

$script:Backup = [ordered]@{
  CreatedAt = (Get-Date).ToString("o")
  ComputerName = $env:COMPUTERNAME
  UserName = "$env:USERDOMAIN\$env:USERNAME"
  Items = @()
}

Write-Host "Applying ProctorAI Windows lockdown policies..."

$ExplorerPolicies = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer"
$SystemPolicies = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\System"
$AttachmentPolicies = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Attachments"
$MachineSystemPolicies = "HKLM:\Software\Microsoft\Windows\CurrentVersion\Policies\System"

# User-level lockdown.
Set-PolicyValue $SystemPolicies "DisableTaskMgr" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoWinKeys" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoRun" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoClose" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoLogoff" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoControlPanel" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoViewContextMenu" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoTrayContextMenu" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoFileMenu" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoFind" "DWord" 1
Set-PolicyValue $ExplorerPolicies "NoDrives" "DWord" 67108863
Set-PolicyValue $ExplorerPolicies "NoViewOnDrive" "DWord" 67108863
Set-PolicyValue $AttachmentPolicies "SaveZoneInformation" "DWord" 2

# Machine-level hardening that is commonly used with supervised exam devices.
Set-PolicyValue $MachineSystemPolicies "HideFastUserSwitching" "DWord" 1
Set-PolicyValue $MachineSystemPolicies "DisableLockWorkstation" "DWord" 1
Set-PolicyValue $MachineSystemPolicies "DisableChangePassword" "DWord" 1

if ($ForceInternalDisplay) {
  Write-Host "[INFO] Switching Windows projection mode to PC screen only."
  Start-Process -FilePath "$env:WINDIR\System32\DisplaySwitch.exe" -ArgumentList "/internal" -Wait -WindowStyle Hidden
}

$Backup | ConvertTo-Json -Depth 5 | Set-Content -Path $BackupPath -Encoding UTF8
Write-Host "[OK] Backup written to $BackupPath"

if ($DisableExplorerShell) {
  Write-Host "[INFO] Stopping Explorer shell for stronger exam lockdown."
  Get-Process explorer -ErrorAction SilentlyContinue | Stop-Process -Force
} elseif ($RestartExplorer) {
  Write-Host "[INFO] Restarting Explorer so policies take effect."
  Get-Process explorer -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Process explorer.exe
}

Write-Host "Lockdown applied. Some policies fully apply after sign out/in."
