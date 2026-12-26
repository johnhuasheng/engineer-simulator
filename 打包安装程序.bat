@echo off
chcp 65001 >nul
cd /d "%~dp0"
call npm run dist:win
if errorlevel 1 ( echo 打包失败。 & pause & exit /b 1 )
echo 安装程序已生成在 release 文件夹。
start "" "%~dp0release"
pause
