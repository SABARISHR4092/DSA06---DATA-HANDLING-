@echo off
echo ==========================================================
echo    EARTHWATCH // GLOBAL MULTI-HAZARD MONITORING SYSTEM
echo ==========================================================

set PYTHON=python
where python >nul 2>nul
if %errorlevel% neq 0 (
    if exist "%LOCALAPPDATA%\Programs\Python\Python314\python.exe" (
        set PYTHON="%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
    )
)

echo Starting EarthWatch full-stack server...
start "EarthWatch Backend" %PYTHON% -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
timeout /t 3 >nul

cd frontend
start "EarthWatch Frontend" npm run dev -- --host
cd ..

echo Dashboard available at: http://localhost:5173
echo Backend API Docs at:   http://localhost:8000/docs
pause
