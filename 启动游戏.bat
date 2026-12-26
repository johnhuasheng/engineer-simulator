@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "dist-single\index.html" (
  echo 游戏还没有构建，请先运行“安装.bat”。
  pause
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo 桌面版尚未安装，改用浏览器打开。需要桌面版请先运行“安装.bat”。
  start "" "%~dp0dist-single\index.html"
  exit /b 0
)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
exit /b 0
