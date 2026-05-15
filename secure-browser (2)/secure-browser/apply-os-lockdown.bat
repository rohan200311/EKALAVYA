@echo off
title ProctorAI OS Lockdown - Apply
echo This applies reversible Windows lockdown policies for the current user.
echo Run this only on a supervised exam/demo machine.
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows-lockdown\Apply-Lockdown.ps1" -ForceInternalDisplay -RestartExplorer
pause
