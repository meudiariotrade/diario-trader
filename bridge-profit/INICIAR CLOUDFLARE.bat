@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Verificando atualizacoes da ponte no GitHub...
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 6 -Uri 'https://raw.githubusercontent.com/meudiariotrade/diario-trader/main/bridge-profit/ponte_profit_cloudflare.py' -OutFile 'ponte_profit_cloudflare.py.tmp'; if ((Get-Item 'ponte_profit_cloudflare.py.tmp').Length -gt 5000) { Move-Item -Force 'ponte_profit_cloudflare.py.tmp' 'ponte_profit_cloudflare.py' } } catch { if (Test-Path 'ponte_profit_cloudflare.py.tmp') { Remove-Item -Force 'ponte_profit_cloudflare.py.tmp' } }" >nul 2>&1
call "%~dp0INSTALAR_E_INICIAR.bat"
