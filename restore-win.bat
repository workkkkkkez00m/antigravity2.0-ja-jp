@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Antigravity Japanese Localization - Restore
echo Antigravity 2.0 Japanese Localization - Restore

where.exe node.exe >nul 2>&1
if errorlevel 1 (
    echo [Error] Install Node.js 22.12.0 or later and check PATH.
    pause
    exit /b 1
)

node.exe "%~dp0localization_engine.js" --restore %*
set "result=%errorlevel%"
if "%result%"=="0" (
    echo Restore completed successfully.
) else if "%result%"=="2" (
    echo Restore canceled.
) else (
    echo [Error] Restore failed.
)
pause
exit /b %result%
