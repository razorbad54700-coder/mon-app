@echo off
chcp 65001 >nul
schtasks /delete /tn "MonApp serveur" /f
echo Le demarrage automatique est retire.
pause
