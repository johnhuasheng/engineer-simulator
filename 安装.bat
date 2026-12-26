@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 电气工程师模拟器 - 安装
where node >nul 2>nul
if errorlevel 1 (
  echo 没有找到 Node.js。请先到 https://nodejs.org 安装 LTS 版本，然后重新双击本文件。
  echo 不想安装的话，可以直接双击“浏览器启动.bat”开始游戏。
  pause
  exit /b 1
)
echo [1/3] 正在安装依赖，大约需要两分钟...
call npm ci
if errorlevel 1 (
  echo.
  echo 依赖安装失败。检查网络后重新运行本文件。
  pause
  exit /b 1
)
echo.
echo [2/3] 正在构建游戏...
call npm run build:single
if errorlevel 1 (
  echo 构建失败，请把上面的错误信息发给开发者。
  pause
  exit /b 1
)
echo.
echo [3/3] 桌面版运行环境。等不及可以关掉本窗口，先用“浏览器启动.bat”玩。
node scripts\get-electron.mjs
if errorlevel 1 (
  echo 检查网络后重新运行本文件可以再试。
  pause
  exit /b 1
)
echo.
echo 安装完成，双击“启动游戏.bat”开始。
pause
