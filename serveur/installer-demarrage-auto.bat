@echo off
chcp 65001 >nul
title MonApp - Demarrage automatique
cd /d "%~dp0"
echo Le serveur MonApp va se lancer tout seul a chaque ouverture de session Windows.
schtasks /create /tn "MonApp serveur" /tr "cmd /c start /min \"\" \"%~dp0lancer-serveur.bat\"" /sc onlogon /f
if errorlevel 1 (
  echo.
  echo Echec. Fais un clic droit sur ce fichier puis "Executer en tant qu administrateur", et recommence.
) else (
  echo.
  echo C est fait. Au prochain demarrage du PC, le serveur se lancera tout seul ^(fenetre reduite^).
  echo Pour annuler : lance retirer-demarrage-auto.bat
)
pause
