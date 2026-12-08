@echo off
rem R2R Bar Shape Analyzer - Windows launcher (split mode: screen + API on two ports).
rem   run.bat                      -> screen http://127.0.0.1:8010, API 127.0.0.1:8011 (ports.json)
rem   run.bat 8010 8011            -> screen port, API port
rem   run.bat 8010 8011 0.0.0.0    -> other PCs may open the screen (the API stays on 127.0.0.1)
rem Environment: R2R_API_HOST=0.0.0.0 opens the API port too; R2R_MODE=single for one port.
rem Offline bundle (wheels\ present): backend\.venv is built from wheels\ with no internet and rebuilt
rem whenever wheels\requirements.txt changes (a new bundle); Python 3.12 must already be on the PC.
setlocal
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONIOENCODING=utf-8
rem rc6 (review S7-150 (3)): the what-if window is on as a trial - the server starts with ASSUME on unless set
if not defined R2R_ASSUME set R2R_ASSUME=1
cd /d "%~dp0"
echo Project folder: %CD%
rem PLAN O1: the shared data / settings folder (R2R_HOME, else the first line of r2r_home.txt) - kept across versions
set "R2R_HOME_SHOWN="
if defined R2R_HOME set "R2R_HOME_SHOWN=%R2R_HOME%"
if not defined R2R_HOME_SHOWN if exist "r2r_home.txt" for /f "usebackq eol=# delims=" %%a in ("r2r_home.txt") do if not defined R2R_HOME_SHOWN set "R2R_HOME_SHOWN=%%a"
if defined R2R_HOME_SHOWN (
  echo Shared folder: %R2R_HOME_SHOWN%
  if not exist "%R2R_HOME_SHOWN%\data\datasets" echo [INFO] No data\datasets there yet - move data\ and config\ of the previous version into it to continue.
) else (
  echo Shared folder: none - data and config are inside this folder. To keep them across versions, write a folder path in r2r_home.txt
)

set "ARGS="
if not "%~1"=="" set "ARGS=%ARGS% --web-port %~1"
if not "%~2"=="" set "ARGS=%ARGS% --api-port %~2"
if not "%~3"=="" set "ARGS=%ARGS% --host %~3"

if exist "wheels\requirements.txt" goto offline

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
goto done

:offline
echo Offline bundle: packages from wheels\ (no internet)
if not exist "frontend\dist\index.html" echo [WARN] frontend\dist is missing - only the API will run.
set UV_OFFLINE=1
set UV_PYTHON_DOWNLOADS=never
set UV_NO_CACHE=1
set PIP_NO_INDEX=1
cd backend
set "PY=.venv\Scripts\python.exe"
set "STAMP=.venv\r2r_wheels.txt"
if not exist "%PY%" goto mkvenv
if not exist "%STAMP%" goto mkvenv
fc /b "..\wheels\requirements.txt" "%STAMP%" >nul 2>nul
if errorlevel 1 goto mkvenv
goto runoffline
:mkvenv
echo Building backend\.venv from wheels\ (first start or a new bundle) ...
if exist ".venv" rmdir /s /q ".venv"
where uv >nul 2>nul
if errorlevel 1 goto pyvenv
uv venv --python 3.12 .venv
if errorlevel 1 goto nopython
uv pip install --python "%PY%" --no-index --find-links ..\wheels -r ..\wheels\requirements.txt
if errorlevel 1 goto badwheels
goto stamp
:pyvenv
py -3.12 -m venv .venv
if errorlevel 1 goto nopython
"%PY%" -m pip install --no-index --find-links ..\wheels -r ..\wheels\requirements.txt
if errorlevel 1 goto badwheels
:stamp
copy /y "..\wheels\requirements.txt" "%STAMP%" >nul
:runoffline
"%PY%" -c "import pymssql, pytds, OpenSSL, numpy, pandas, fastapi"
if errorlevel 1 goto badwheels
"%PY%" -m app.serve%ARGS%
goto done
:nopython
echo [ERROR] Python 3.12 not found. Install it once (uv python install 3.12, or python.org 3.12 x64^)
echo         and run run.bat again. The offline bundle does not include Python.
exit /b 1
:badwheels
echo [ERROR] installing from wheels\ failed - the bundle may be incomplete. Unzip it again.
if exist ".venv" rmdir /s /q ".venv"
exit /b 1
:done
rem pass the server's exit code on (busy port = 2)
endlocal & exit /b %errorlevel%
