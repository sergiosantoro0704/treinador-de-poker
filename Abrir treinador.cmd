@echo off
rem Abre o treinador neste computador. Deixe esta janela aberta enquanto treina.
cd /d "%~dp0"
if not exist dist\index.html call npm run build
start "" http://localhost:4173
call npm run preview -- --port 4173 --strictPort
