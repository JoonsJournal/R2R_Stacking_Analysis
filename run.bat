@echo off
rem R2R Bar Shape Analyzer - Windows launcher.
rem   run.bat              -> http://127.0.0.1:8000 (this PC only)
rem   run.bat 8080         -> port 8080
rem   run.bat 8080 0.0.0.0 -> other PCs on the network may connect
setlocal
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"

set "PORT=%~1"
if "%PORT%"=="" set "PORT=%R2R_PORT%"
if "%PORT%"=="" set "PORT=8000"
set "HOST=%~2"
if "%HOST%"=="" set "HOST=%R2R_HOST%"
if "%HOST%"=="" set "HOST=127.0.0.1"

where uv >nul 2>nul
if errorlevel 1 (
  echo [ERROR] uv not found. Install it in PowerShell:
  echo   powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
  echo then open a new terminal and run run.bat again.
  exit /b 1
)
if not exist "frontend\dist\index.html" (
  echo [WARN] frontend\dist is missing - only the API will run. Use the release bundle zip.
)

cd backend
echo Checking dependencies (uv sync) ...
uv sync --frozen --no-dev --inexact
if errorlevel 1 exit /b 1
if not exist "app\serve.py" goto legacy
uv run --no-sync python -m app.serve --host %HOST% --port %PORT%
goto done
:legacy
echo Open: http://%HOST%:%PORT%
uv run --no-sync uvicorn app.web:app --host %HOST% --port %PORT%
:done
rem pass the server's exit code on (busy port = 2)
endlocal & exit /b %errorlevel%
