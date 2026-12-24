@echo off
chcp 65001 >nul
title Diario de Trader - Ponte Exness (MetaTrader 5)
cd /d "%~dp0"

rem v1722: o pacote MetaTrader5 so existe ate o Python 3.14. Procura um que sirva; se nao houver, instala o 3.14
rem ao lado do que ja existe. A ponte do Profit continua com o Python dela (ela escolhe a versao mais nova).
set "PYCMD="
call :procura
if not defined PYCMD (
    echo Instalando o Python 3.14, so na primeira vez. Pode levar alguns minutos...
    where pymanager >nul 2>&1 && pymanager install 3.14 -y
    call :procura
)
if not defined PYCMD (
    py install 3.14 -y
    call :procura
)
if not defined PYCMD (
    echo.
    echo [ERRO] Nao consegui instalar o Python 3.14. Tire uma foto desta janela e mande no chat.
    echo.
    pause
    exit /b 1
)
echo Usando %PYCMD%

rem Atualiza a ponte sozinha; sem internet, usa a que ja esta aqui.
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 6 -Uri 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/bridge-mt5/ponte_mt5.py' -OutFile 'ponte_mt5.py.tmp'; if ((Get-Item 'ponte_mt5.py.tmp').Length -gt 5000) { Move-Item -Force 'ponte_mt5.py.tmp' 'ponte_mt5.py' } } catch { if (Test-Path 'ponte_mt5.py.tmp') { Remove-Item -Force 'ponte_mt5.py.tmp' } }" >nul 2>&1
echo Verificando dependencias (MetaTrader5 e requests)...
%PYCMD% -m pip install --upgrade --quiet MetaTrader5 requests
if errorlevel 1 (
    echo.
    echo [AVISO] Nao consegui instalar dependencias automaticamente.
    echo Tentando iniciar mesmo assim...
)

echo.
%PYCMD% ponte_mt5.py
echo.
pause
exit /b 0

:procura
for %%V in (3.14 3.13 3.12) do (
    if not defined PYCMD if exist "%LOCALAPPDATA%\Python\pythoncore-%%V-64\python.exe" set "PYCMD="%LOCALAPPDATA%\Python\pythoncore-%%V-64\python.exe""
)
for %%V in (314 313 312) do (
    if not defined PYCMD if exist "%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe" set "PYCMD="%LOCALAPPDATA%\Programs\Python\Python%%V\python.exe""
)
exit /b 0
