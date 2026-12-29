@echo off
rem Abre o painel das minhas financas (http://localhost:4877).
rem Se o servidor ja estiver no ar, so abre o navegador.
cd /d "%~dp0"
where node >nul 2>nul || (echo Falta instalar o Node.js: https://nodejs.org & pause & exit /b 1)
netstat -an | findstr /c:"127.0.0.1:4877 " | findstr LISTENING >nul
if %errorlevel%==0 (
  echo O painel ja esta no ar.
) else (
  start "Painel Open Finance" /min cmd /k "node servidor.mjs"
  timeout /t 2 /nobreak >nul
)
start "" http://localhost:4877
