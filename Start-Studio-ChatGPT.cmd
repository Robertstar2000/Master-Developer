@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 22 or later is required.
  pause
  exit /b 1
)
echo When the server is ready, open http://127.0.0.1:43181/ on this computer.
node scripts\studio-local-server.mjs
if errorlevel 1 pause
