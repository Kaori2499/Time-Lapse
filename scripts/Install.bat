@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 (
  echo.
  echo Install failed. If Photoshop is under Program Files, right-click Install.bat and choose Run as administrator.
  pause
  exit /b 1
)
echo.
pause
