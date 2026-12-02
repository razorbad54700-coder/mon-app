@echo off
chcp 65001 >nul
title MonApp - Serveur + acces a distance
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Telecharge la version LTS sur https://nodejs.org puis relance ce fichier.
  pause
  exit /b
)
set MONAPP_TUNNEL=cloudflare
:boucle
node server.js
rem Code 75 = redemarrage demande depuis l'appli ; autre code non nul = plantage -> on relance tout seul
if %errorlevel%==75 (
  echo Redemarrage du serveur...
  timeout /t 2 /nobreak >nul
  goto boucle
)
if not %errorlevel%==0 (
  echo.
  echo Le serveur a plante. Redemarrage dans 5 secondes... ^(ferme la fenetre pour annuler^)
  timeout /t 5 /nobreak >nul
  goto boucle
)
echo.
echo Le serveur s'est arrete.
pause
