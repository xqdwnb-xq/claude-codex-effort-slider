@echo off
set "CMES_NODE="
where node >nul 2>nul
if not errorlevel 1 (
  set "CMES_NODE=node"
  exit /b 0
)

set "CMES_RUNTIME=%LOCALAPPDATA%\ClaudeEffortSlider\runtime"
set "CMES_NODE=%CMES_RUNTIME%\node-v22.12.0-win-x64\node.exe"
if exist "%CMES_NODE%" exit /b 0

echo 首次运行：正在自动准备便携运行环境，不需要你手动安装 Node…
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $d='%CMES_RUNTIME%'; New-Item -ItemType Directory -Path $d -Force | Out-Null; $z=Join-Path $d 'node.zip'; $u='https://nodejs.org/dist/v22.12.0/node-v22.12.0-win-x64.zip'; Invoke-WebRequest -UseBasicParsing -Uri $u -OutFile $z; Expand-Archive -LiteralPath $z -DestinationPath $d -Force"
if errorlevel 1 (
  echo 便携运行环境下载失败，请检查网络后重试。
  exit /b 1
)
exit /b 0
