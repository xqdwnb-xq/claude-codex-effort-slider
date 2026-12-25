@echo off
chcp 65001 >nul
call "%~dp0tools\bootstrap-node.cmd"
if errorlevel 1 (
  pause
  exit /b 1
)
"%CMES_NODE%" "%~dp0tools\manage.mjs" uninstall %*
if errorlevel 1 pause
