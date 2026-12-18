@echo off
setlocal
cd /d "%~dp0"
set "py3=%NUTRIMENU_REPORT_PYTHON%"
if not defined py3 if exist "%USERPROFILE%\AppData\Local\Programs\Python\Python312\python.exe" set "py3=%USERPROFILE%\AppData\Local\Programs\Python\Python312\python.exe"
if not defined py3 set "py3=python"
set "entry=output\Tu-kiem-thu\Chuong-3-moi\chay.py"
if not "%~1"=="" goto args
echo NutriMenu - Danh gia Chuong 3
echo 1. Chay thu toan bo, 1 lan moi ca
echo 2. Do day du: loc 5, ngay 20, tuan 10, doi mon 10 lan moi ca
echo 3. Loc di ung, tien kiem tra va bien nang luong
echo 4. Ho so, thuc don ngay va can doi dinh duong
echo 5. So sanh hai cach lap tuan
echo 6. Goi y va doi mon hai pha
echo 0. Thoat
choice /C 0123456 /N /M "Chon tu 0 den 6: "
set "mode=%errorlevel%"
if "%mode%"=="1" exit /b 0
set "scope=all"
set "runs=1"
if "%mode%"=="3" set "runs=full"
if "%mode%"=="4" set "scope=loc"
if "%mode%"=="5" set "scope=ngay"
if "%mode%"=="6" set "scope=tuan"
if "%mode%"=="7" set "scope=doi"
if "%scope%"=="all" goto start
choice /C 12 /N /M "1. Chay thu   2. Do day du [1/2]? "
if errorlevel 2 set "runs=full"
:start
"%py3%" -X utf8 -B -u "%entry%" %runs% --nhom %scope%
set "rc=%errorlevel%"
pause
exit /b %rc%
:args
"%py3%" -X utf8 -B -u "%entry%" %*
exit /b %errorlevel%
