@echo off
rem R2R Bar Shape Analyzer - Windows launcher (split mode: screen + API on two ports).
rem   run.bat                      -> screen http://127.0.0.1:8010, API 127.0.0.1:8011 (ports.json)
rem   run.bat 8010 8011            -> screen port, API port
rem   run.bat 8010 8011 0.0.0.0    -> other PCs may open the screen (the API stays on 127.0.0.1)
rem Environment: R2R_API_HOST=0.0.0.0 opens the API port too; R2R_MODE=single for one port.
setlocal
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
echo Project folder: %CD%

set "ARGS="
if not "%~1"=="" set "ARGS=%ARGS% --web-port %~1"
if not "%~2"=="" set "ARGS=%ARGS% --api-port %~2"
if not "%~3"=="" set "ARGS=%ARGS% --host %~3"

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
uv run --no-sync python -m app.serve%ARGS%
goto done
:legacy
set "PORT=%~1"
if "%PORT%"=="" set "PORT=8010"
set "HOST=%~3"
if "%HOST%"=="" set "HOST=127.0.0.1"
echo Open: http://%HOST%:%PORT%
uv run --no-sync uvicorn app.web:app --host %HOST% --port %PORT%
:done
rem pass the server's exit code on (busy port = 2)
endlocal & exit /b %errorlevel%
