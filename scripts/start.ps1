# EarthWatch Single-Command Launcher
cd $PSScriptRoot\..

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   EARTHWATCH // GLOBAL MULTI-HAZARD MONITORING SYSTEM    " -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Cyan

$PythonExe = "python"
if (Test-Path "$env:LOCALAPPDATA\Programs\Python\Python314\python.exe") {
    $PythonExe = "$env:LOCALAPPDATA\Programs\Python\Python314\python.exe"
}

Write-Host "[1/2] Environment check..." -ForegroundColor Yellow
& $PythonExe --version

Write-Host "[2/2] Launching EarthWatch on http://localhost:8055..." -ForegroundColor Green
Write-Host "(Using port 8055 to avoid conflicts with other local projects)" -ForegroundColor DarkGray

Start-Job -ScriptBlock {
    for ($i = 0; $i -lt 30; $i++) {
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:8055/api/health" -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -eq 200) {
                Start-Process "http://localhost:8055"
                break
            }
        } catch {}
        Start-Sleep -Seconds 1
    }
} | Out-Null

& $PythonExe -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8055
