@echo off
chcp 65001 >nul
set "LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\DiarioTrader_PonteCloudflare.lnk"
if exist "%LNK%" (
  del /f /q "%LNK%"
  echo [OK] Inicio automatico removido do Windows.
) else (
  echo Inicio automatico ja estava desativado.
)
pause
