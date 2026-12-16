# Start PagPahiya backend and frontend natively on Windows (no Docker)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Test-Path "$Root\backend\.venv\Scripts\uvicorn.exe")) {
    Write-Host "ERROR: Backend virtual environment not found. Run .\setup.ps1 first." -ForegroundColor Red
    exit 1
}
if (-not (Test-Path "$Root\frontend\node_modules")) {
    Write-Host "ERROR: Frontend node_modules not found. Run .\setup.ps1 first." -ForegroundColor Red
    exit 1
}

Write-Host "Starting PagPahiya Backend (http://127.0.0.1:8000)..." -ForegroundColor Cyan
Start-Process -FilePath "$Root\backend\.venv\Scripts\uvicorn.exe" `
  -ArgumentList "app.main:app --host 127.0.0.1 --port 8000" `
  -WorkingDirectory "$Root\backend"

Write-Host "Starting PagPahiya Frontend (http://127.0.0.1:5173)..." -ForegroundColor Cyan
Start-Process -FilePath "npm.cmd" `
  -ArgumentList "run dev -- --host 127.0.0.1 --port 5173" `
  -WorkingDirectory "$Root\frontend"

Write-Host "Open http://localhost:5173 in your browser." -ForegroundColor Green
