param(
  [switch]$ForceInternalDisplay,
  [switch]$StopExplorer
)

$ErrorActionPreference = "Stop"

function Assert-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Run this script as Administrator."
  }
}

Assert-Admin

$SecureBrowserDir = Split-Path -Parent $PSScriptRoot
$ApplyScript = Join-Path $PSScriptRoot "Apply-Lockdown.ps1"
$RemoveScript = Join-Path $PSScriptRoot "Remove-Lockdown.ps1"

$applyArgs = @("-ExecutionPolicy", "Bypass", "-File", $ApplyScript)
if ($ForceInternalDisplay) { $applyArgs += "-ForceInternalDisplay" }
if ($StopExplorer) { $applyArgs += "-DisableExplorerShell" }

try {
  & powershell.exe @applyArgs

  Write-Host "Starting ProctorAI Secure Browser..."
  $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
  $process = Start-Process -FilePath $npm -ArgumentList "start" -WorkingDirectory $SecureBrowserDir -PassThru -Wait
  Write-Host "Secure Browser exited with code $($process.ExitCode)."
} finally {
  Write-Host "Restoring Windows policies..."
  & powershell.exe -ExecutionPolicy Bypass -File $RemoveScript
}
