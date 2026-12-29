@echo off
title COVID-19 Dashboard
cd /d "%~dp0web"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Download the LTS version from https://nodejs.org, install it, then run this file again.
  pause
  exit /b 1
)

if not exist "public\data\meta.json" (
  echo Data folder web\public\data is missing. See HOW_TO_RUN.md, Option B.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies, first run only - this takes 1-2 minutes...
  call npm install
  if errorlevel 1 (
    echo npm install failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)

echo.
echo Starting the dashboard. It opens at http://localhost:5173
echo Press Ctrl+C in this window to stop it.
echo.
start "" http://localhost:5173
call npm run dev
pause
