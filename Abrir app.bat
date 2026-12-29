@echo off
cd /d "%~dp0"
title Cuota Clara - cierra esta ventana para apagar la app
node scripts\servidor.mjs --abrir
if errorlevel 1 pause
