@echo off
title AuraFarm
cd /d "%~dp0"

echo.
echo   ===============================
echo         A U R A F A R M
echo   ===============================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [!] Node.js n'est pas installe.
  echo     Telecharge la version LTS sur https://nodejs.org puis relance ce fichier.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] Premiere fois : installation des dependances, ca peut prendre 1-2 minutes...
  call npm install
  if errorlevel 1 (
    echo [!] L'installation a echoue.
    pause
    exit /b 1
  )
)

echo.
echo   Comment ton telephone est connecte ?
echo     1 - Meme wifi que le PC (le plus rapide)
echo     2 - Autre reseau / 4G / ca ne marche pas avec 1 (mode tunnel)
echo.
set /p MODE="Ton choix (1 ou 2, Entree = 1) : "

echo.
echo [2/2] Lancement... Le QR code va s'afficher ci-dessous.
echo       Scanne-le avec Expo Go (Android) ou l'appareil photo (iPhone).
echo       Pour arreter : Ctrl + C
echo.

if "%MODE%"=="2" (
  call npx expo start --tunnel
) else (
  call npx expo start --lan
)

pause
