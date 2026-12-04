@echo off
setlocal enabledelayedexpansion

:: Force working directory to EarthWatch project directory
cd /d "%~dp0"

title EarthWatch // Global Multi-Hazard Monitoring System
color 0b

echo =========================================================================
echo    EARTHWATCH: 3D REAL-TIME GLOBAL MULTI-HAZARD MONITORING SYSTEM
echo    Data Handling and Visualization Capstone
echo =========================================================================
echo Working Directory: %CD%
echo.

:: Locate Python executable (check Python 3.14 explicitly first to avoid WindowsApps alias)
set "PYTHON_BIN="
if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
    set "PYTHON_BIN=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
) else (
    where py >nul 2>nul
    if !errorlevel! equ 0 (
        set "PYTHON_BIN=py"
    ) else (
        where python >nul 2>nul
        if !errorlevel! equ 0 (
            set "PYTHON_BIN=python"
        )
    )
)

if "%PYTHON_BIN%"=="" (
    echo [ERROR] Python 3 was not detected on your system!
    echo Please install Python 3.10+ or check your PATH.
    pause
    exit /b 1
)

echo [1/2] Using Python: %PYTHON_BIN%
%PYTHON_BIN% --version
if !errorlevel! neq 0 (
    echo [ERROR] Failed to run %PYTHON_BIN%.
    pause
    exit /b 1
)

echo.
echo [2/2] Launching EarthWatch Unified Server on http://localhost:8055 ...
echo (Using dedicated port 8055 to prevent conflict with your other projects)
echo.
echo - Serving Live Multi-Hazard Ingestion Pipelines
echo - Serving WebSocket Real-Time Stream & Threat Broadcaster
echo - Serving Interactive 3D WebGL Globe & Apache ECharts Dashboard
echo.

:: Wait until backend is ready before opening browser (prevents premature "site can't be reached")
start "" powershell -NoProfile -WindowStyle Hidden -Command "for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8055/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { Start-Process 'http://localhost:8055'; break } } catch {}; Start-Sleep -Seconds 1 }"

%PYTHON_BIN% -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8055

pause
