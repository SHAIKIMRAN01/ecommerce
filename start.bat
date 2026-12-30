@echo off
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start.ps1"
if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Startup failed. Review the message above.
  pause
  exit /b %ERRORLEVEL%
)
