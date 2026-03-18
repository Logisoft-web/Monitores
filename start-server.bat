@echo off
set PORT=3500
cd /d d:\Monitores
echo ==========================================
echo   Sistema de Control de Monitores
echo ==========================================
echo.
echo Iniciando servidor en puerto 3500...
echo.
node src/server.js
pause

