@echo off
title Servidor Blindado - App e Ponte Serial
color 0A

echo ===================================================
echo   AUTO-LIMPEZA E INICIALIZACAO RESILIENTE
echo ===================================================
echo.
echo 1. Limpando processos antigos na porta 8765 (Ponte WebSocket)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8765 ^| findstr LISTENING') do (
    echo Matando processo antigo com PID %%a
    taskkill /f /pid %%a >nul 2>&1
)

echo 2. Limpando processos antigos na porta 5173 (Servidor Web Vite)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING') do (
    echo Matando processo antigo com PID %%a
    taskkill /f /pid %%a >nul 2>&1
)
timeout /t 1 >nul

echo ===================================================
echo   INICIANDO SERVIDORES LIMPOS (NAO FECHE ESTA TELA)
echo ===================================================
echo.
echo Iniciando a ponte RS485 (Comunica ESP32 e Arduino)...
start "PONTE RS485" cmd /c "cd /d %~dp0 && :loop && node bridge.mjs && echo PONTE CAIU! Reiniciando em 3s... && timeout /t 3 >nul && goto loop"

echo.
echo Iniciando o Servidor Web do Aplicativo (Vite)...
start "APP FRONTEND" cmd /c "cd /d %~dp0 && :loop && npm run dev && echo APP CAIU! Reiniciando em 3s... && timeout /t 3 >nul && goto loop"

echo.
echo ===================================================
echo Servidores rodando no fundo em novas janelas!
echo Se o localhost cair, elas religam automaticamente.
echo Acesse no navegador: http://localhost:5173
echo ===================================================
echo.
pause
