@echo off
title ProctorAI OS Lockdown - Remove
echo Restoring Windows policies changed by ProctorAI lockdown.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows-lockdown\Remove-Lockdown.ps1" -RestartExplorer
pause
