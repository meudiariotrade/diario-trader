@echo off
chcp 65001 >nul
title Diario de Trader - Atualizador Automatico da Ponte
cd /d "%~dp0"
echo ============================================================
echo   ATUALIZANDO PONTE PROFIT CLOUDFLARE DIRETO DO GITHUB...
echo ============================================================
echo.
set "BASE=https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/bridge-profit"
powershell -NoProfile -Command "foreach($f in @('ponte_profit_cloudflare.py','INSTALAR_E_INICIAR.bat','INICIAR CLOUDFLARE.bat','TIRAR_PRINT_PROFIT.bat','ATIVAR_INICIO_AUTOMATICO.bat','DESATIVAR_INICIO_AUTOMATICO.bat','LEIA-ME.txt')){ $u='%BASE%/' + [uri]::EscapeDataString($f); Write-Host ('Baixando ' + $f + '...'); Invoke-WebRequest -UseBasicParsing -Uri $u -OutFile $f }"
if errorlevel 1 (
  echo.
  echo [ERRO] Nao foi possivel baixar do GitHub. Verifique sua internet.
  pause
  exit /b 1
)
echo.
echo [OK] Ponte atualizada com sucesso! Seu login e configuracoes foram mantidos.
echo Iniciando a ponte atualizada...
timeout /t 2 >nul
call "INICIAR CLOUDFLARE.bat"
