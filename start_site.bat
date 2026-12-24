@echo off
chcp 65001 >nul
title AURELIA GOLD - Port 3003
cd /d "%~dp0"
set "PYTHONPATH=%~dp0;%~dp0shared;%~dp0shared\utilities;%PYTHONPATH%"
set "PROTO=http"
set "HOST=127.0.0.1"
set "PORT=3003"

echo ==================================================
echo   Starting AURELIA GOLD on port %PORT%
echo ==================================================

where python >nul 2>nul
if %errorlevel%==0 (
    set "PY=python"
) else (
    where py >nul 2>nul
    if %errorlevel%==0 (
        set "PY=py"
    ) else (
        echo [ERROR] Python 3.10+ is not installed or not in PATH.
        pause
        exit /b 1
    )
)

%PY% -c "import fastapi, uvicorn, multipart" >nul 2>nul
if not %errorlevel%==0 (
    echo Installing required packages: fastapi, uvicorn, python-multipart...
    %PY% -m pip install fastapi uvicorn python-multipart
)

start "" cmd /c "timeout /t 2 /nobreak >nul && start %PROTO%://%HOST%:%PORT%"
%PY% -m uvicorn backend.main:app --host %HOST% --port %PORT%
pause
