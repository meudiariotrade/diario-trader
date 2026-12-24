@echo off
chcp 65001 >nul
title Diario de Trader - Ponte Exness (MetaTrader 5)
cd /d "%~dp0"

set "PYCMD="
rem v1651: usa direto o python.exe instalado pelo Python install manager. Pelo atalho "python" do
rem Windows ele roda dentro do pacote do instalador e pode nao enxergar o MetaTrader.
for /f "delims=" %%D in ('dir /b /ad /o-n "%LOCALAPPDATA%\Python\pythoncore-3*" 2^>nul') do (
    if not defined PYCMD if exist "%LOCALAPPDATA%\Python\%%D\python.exe" set "PYCMD="%LOCALAPPDATA%\Python\%%D\python.exe""
)
if not defined PYCMD (
    where python >nul 2>&1 && set "PYCMD=python"
)
if not defined PYCMD (
    where py >nul 2>&1 && set "PYCMD=py -3"
)

if not defined PYCMD (
    echo.
    echo [ERRO] Python 3 nao encontrado neste computador.
    echo Instale em: https://www.python.org/downloads/
    echo IMPORTANTE: marque a opcao "Add python.exe to PATH" na instalacao.
    echo.
    pause
    exit /b 1
)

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
