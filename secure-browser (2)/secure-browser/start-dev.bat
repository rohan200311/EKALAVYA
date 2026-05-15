@echo off
title ProctorAI Secure Browser - Dev Mode
echo =======================================================
echo   ProctorAI Secure Browser ^| Development Mode
echo =======================================================
echo.
echo  Ensure the following are running before continuing:
echo    1. Backend:  cd ..\backend ^&^& uvicorn main:app --reload --port 8000
echo    2. Frontend: cd ..\frontend ^&^& npm run dev
echo.
echo  Frontend URL : http://localhost:5173
echo  Backend URL  : http://localhost:8000
echo.
pause

echo.
echo [*] Launching Electron in dev mode (DevTools enabled)...
npm run dev
