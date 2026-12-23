@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Antigravity Japanese Localization - Installation
echo Antigravity 2.0 Japanese Localization - Installation

where.exe node.exe >nul 2>&1
if errorlevel 1 (
    echo [Error] Install Node.js 22.12.0 or later and check PATH.
    pause
    exit /b 1
)

node.exe "%~dp0localization_engine.js" %*
set "result=%errorlevel%"
if "%result%"=="0" (
    echo Installation completed successfully.
) else if "%result%"=="2" (
    echo Installation canceled.
) else (
    echo [Error] Installation failed.
)
pause
exit /b %result%
