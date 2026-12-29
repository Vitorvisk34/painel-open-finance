@echo off
rem Publica ou atualiza o painel no Vercel, protegido por senha.
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta instalar o Node.js: https://nodejs.org & pause & exit /b 1)
node publicar.mjs %*
echo.
pause
