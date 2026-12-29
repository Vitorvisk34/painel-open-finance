@echo off
rem Conecta os bancos: pergunta os codigos da Pluggy, testa e grava o arquivo .env.
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta instalar o Node.js: https://nodejs.org & pause & exit /b 1)
node configurar.mjs
echo.
pause
