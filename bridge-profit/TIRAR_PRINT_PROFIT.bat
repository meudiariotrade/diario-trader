@echo off
chcp 65001 >nul
title Diario de Trader - Capturar Print do Profit
set "DIR=%~dp0prints_profit"
if not exist "%DIR%" mkdir "%DIR%"
powershell -NoProfile -Command "Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.SystemInformation]::VirtualScreen; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Left,$b.Top,0,0,$bmp.Size); $f=Join-Path '%DIR%' ('profit_'+(Get-Date -Format 'yyyyMMdd_HHmmss')+'.jpg'); $bmp.Save($f,[System.Drawing.Imaging.ImageFormat]::Jpeg); $g.Dispose(); $bmp.Dispose(); Write-Host 'Print salvo em:' $f"
echo.
echo Print capturado! A ponte vai enviar automaticamente para a Cloudflare R2 em ate 10s.
timeout /t 2 >nul
