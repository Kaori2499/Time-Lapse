@echo off
chcp 65001 >nul
echo 正在安装 Time-lapse...
echo Installing Time-lapse...
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0files\install.ps1"
if errorlevel 1 (
  echo.
  echo 安装失败。如果 Photoshop 安装在 Program Files 下，请右键本文件并选择以管理员身份运行。
  echo Install failed. If Photoshop is under Program Files, right-click this file and choose Run as administrator.
  pause
  exit /b 1
)
echo.
echo 安装完成。请重启 Photoshop，然后打开 Plugin ^> Time-lapse。
echo Install finished. Restart Photoshop, then open Plugin ^> Time-lapse.
echo.
pause
