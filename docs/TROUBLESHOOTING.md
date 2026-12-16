# PagPahiya Windows Troubleshooting Guide

## 1. PowerShell Script Execution Policy (`npm.ps1` or `.ps1` blocked)
- **Symptom**: `File ... cannot be loaded because running scripts is disabled on this system.`
- **Fix**: Use `npm.cmd` instead of `npm`, or allow local scripts for your user:
  ```powershell
  Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
  ```

## 2. Missing Model Weights (`YuNet` or `yolov8n.pt`)
- **Symptom**: Admin photo queue warns `Face detector (YuNet) weights not downloaded` or `Vehicle detector (YOLO) weights not downloaded`.
- **Fix**:
  ```powershell
  cd backend
  .\.venv\Scripts\python.exe scripts\download_models.py
  .\.venv\Scripts\python.exe scripts\check_setup.py
  ```

## 3. Port Already in Use (`8000` or `5173`)
- **Symptom**: Uvicorn or Vite fails to bind to port `8000` or `5173`.
- **Fix**: Find and stop the process using the port:
  ```powershell
  Get-NetTCPConnection -LocalPort 8000,5173 -ErrorAction SilentlyContinue | Select-Object LocalPort,OwningProcess
  Stop-Process -Id <PID> -Force
  ```

## 4. Phone GPS / Wake Lock Not Working
- **Symptom**: On a mobile phone over LAN IP (`http://192.168.x.x:5173`), browser GPS or Screen Wake Lock is blocked.
- **Cause**: Browsers restrict `navigator.geolocation` and `navigator.wakeLock` to **HTTPS** or **`localhost`**.
- **Fix**: Test on `http://localhost:5173` on the host, or serve behind an HTTPS tunnel / reverse proxy for phone field tests.

## 5. Slow CPU Video Processing
- **Symptom**: Processing a 1-minute traffic video with YOLO nano + ByteTrack on CPU takes tens of seconds to a few minutes.
- **Fix**: Keep `safety_proof.frame_stride` at `2` or `3` in Admin Settings (`/admin`), and upload clips ≤ 1–2 minutes at 720p for fastest CPU turnaround.
