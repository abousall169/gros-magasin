@echo off
rem Diagnostic : pourquoi un téléphone sur le même Wi-Fi n'ouvre pas la caisse ? (ne modifie rien)
chcp 65001 >nul
title Diagnostic réseau de la caisse
cd /d "%~dp0"
echo.
echo   Gardez un téléphone connecté au même Wi-Fi que cet ordinateur, écran allumé, pendant le test.
echo   Analyse en cours (environ 10 secondes)...
if "%PORT%"=="" set PORT=3000
set "GM_HTTPS=%HTTPS_PORT%"
if "%GM_HTTPS%"=="" set GM_HTTPS=3443
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\diagnostic-reseau.ps1" -Port %PORT% -HttpsPort %GM_HTTPS%
echo.
pause
