@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 20 or later is required for the shared town and co-op server.
  echo Install Node.js from https://nodejs.org/ or use the standalone Solo HTML.
  pause
  exit /b 1
)
if not exist "node_modules\ws\package.json" (
  call npm ci --no-audit --no-fund
  if errorlevel 1 (pause & exit /b 1)
)
echo Open http://localhost:3030 in your browser.
echo Open a different browser or private window to test a second hunter.
echo Keep this window open while playing. Press Ctrl+C to stop the server.
call npm start
if errorlevel 1 pause
