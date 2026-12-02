@echo off
chcp 65001 >nul
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "TARGET=%~dp0INICIAR CLOUDFLARE.bat"
set "LNK=%STARTUP%\DiarioTrader_PonteCloudflare.lnk"
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $s=$ws.CreateShortcut('%LNK%'); $s.TargetPath='%TARGET%'; $s.WorkingDirectory='%~dp0'; $s.WindowStyle=7; $s.Description='Diario de Trader - Ponte Profit 100% Cloudflare'; $s.Save()"
echo.
echo [OK] Inicio automatico ativado! A ponte vai abrir minimizada toda vez que o Windows ligar.
pause
