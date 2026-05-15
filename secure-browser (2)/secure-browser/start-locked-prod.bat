@echo off
title ProctorAI Locked Exam Launcher
echo =======================================================
echo   ProctorAI Secure Browser ^| OS Lockdown Mode
echo =======================================================
echo.
echo This will apply Windows lockdown policies, force PC-screen-only
echo display mode, launch the secure browser, then restore policies
echo after the secure browser exits.
echo.
echo Run as Administrator.
echo.
pause
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows-lockdown\Start-LockedExam.ps1" -ForceInternalDisplay -StopExplorer
pause
