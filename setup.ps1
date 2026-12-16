# PagPahiya Windows Setup Script (Native SQLite + Python venv + Node, no Docker)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== PagPahiya Setup ===" -ForegroundColor Cyan

if (-not (Test-Path "$Root\.env")) {
    Copy-Item "$Root\.env.example" "$Root\.env"
    Write-Host "Created .env from .env.example (rotate secrets before deploying!)." -ForegroundColor Yellow
}

if (-not (Test-Path "$Root\backend\.venv\Scripts\python.exe")) {
    Write-Host "Creating Python virtual environment..."
    python -m venv "$Root\backend\.venv"
}

Write-Host "Installing core backend dependencies (requirements.txt)..."
& "$Root\backend\.venv\Scripts\pip.exe" install -r "$Root\backend\requirements.txt"

$installMl = Read-Host "Install large ML dependencies (Ultralytics YOLO, torch, OpenCV, lap) for video & plate blurring? [Y/n]"
if ($installMl -eq "" -or $installMl -match "^[Yy]") {
    Write-Host "Installing ML dependencies (requirements-ml.txt)..."
    & "$Root\backend\.venv\Scripts\pip.exe" install -r "$Root\backend\requirements-ml.txt"
    Write-Host "Downloading YuNet and YOLOv8n model weights..."
    & "$Root\backend\.venv\Scripts\python.exe" "$Root\backend\scripts\download_models.py"
} else {
    Write-Host "Skipped ML dependencies. Web app will run, and video/plate features will show 'ML components not installed'." -ForegroundColor Yellow
}

Write-Host "Running Alembic migrations and seeding demo data..."
Push-Location "$Root\backend"
& ".\.venv\Scripts\alembic.exe" upgrade head
& ".\.venv\Scripts\python.exe" seed.py
Pop-Location

Write-Host "Installing frontend dependencies..."
Push-Location "$Root\frontend"
npm.cmd install
Pop-Location

Write-Host "`nSetup complete! Start both servers with:" -ForegroundColor Green
Write-Host "  .\start_dev.ps1" -ForegroundColor White
