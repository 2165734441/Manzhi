@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "node_modules\electron\dist\electron.exe" (
  start "" "node_modules\electron\dist\electron.exe" .
) else (
  echo 尚未安装运行环境，请先在本目录执行：npm install
  pause
)
