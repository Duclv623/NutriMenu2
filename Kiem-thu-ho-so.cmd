@echo off
setlocal
cd /d "%~dp0"
set "python=%NUTRIMENU_REPORT_PYTHON%"
if not defined python if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set "python=%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
if not defined python set "python=python"
set "n="
if "%~1"=="1" set "n=1"
if "%~1"=="5" set "n=5"
if "%~1"=="--help" set "n=--help"
if not defined n (
    echo Chon 1 de chay thu, 5 de lay so lieu Bang 3.12 va 3.13.
    choice /C 15 /N /M "So lan lap moi truong hop [1/5]? "
    if errorlevel 2 (set "n=5") else (set "n=1")
)
"%python%" -X utf8 -B -u "output\Tu-kiem-thu\Ho-so\chay.py" %n%
set "status=%errorlevel%"
if "%~1"=="" pause
exit /b %status%
