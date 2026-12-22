@echo off
rem Crée l'icône « Caisse » sur le bureau : double-clic = la caisse démarre sans fenêtre noire.
chcp 65001 >nul
title Créer l'icône Caisse sur le bureau
cd /d "%~dp0"
echo.
echo   Une icône « Caisse » va être créée sur le bureau et dans le menu Démarrer.
echo   Double-clic : la caisse démarre (sans fenêtre noire) et s'ouvre dans sa propre fenêtre.
echo   Pour l'arrêter : clic droit sur l'icône « Caisse » près de l'horloge, puis « Arrêter la caisse ».
echo.
echo   Si le démarrage automatique avec Windows est déjà installé (installer-demarrage-auto.bat),
echo   répondez N : la caisse démarre déjà toute seule, l'icône servira juste à l'ouvrir.
echo.
choice /c ON /m "  Démarrer aussi la caisse à l'ouverture de session de Windows "
set START=
if %errorlevel%==1 set START=-AuOuvertureDeSession
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\creer-icone-bureau.ps1" %START%
echo.
pause
