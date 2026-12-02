@echo off
chcp 65001 >nul
title Diario de Trader - Ponte Profit 100%% Cloudflare
cd /d "%~dp0"

set "PYCMD="
where python >nul 2>&1 && set "PYCMD=python"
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

echo Verificando dependencias (comtypes e requests)...
%PYCMD% -m pip install --upgrade --quiet comtypes requests
if errorlevel 1 (
    echo.
    echo [AVISO] Nao consegui instalar dependencias automaticamente.
    echo Tentando iniciar mesmo assim...
)

echo.
%PYCMD% ponte_profit_cloudflare.py
echo.
pause
