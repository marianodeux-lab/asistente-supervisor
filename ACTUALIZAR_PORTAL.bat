@echo off
setlocal
title Actualizador de Datos - Portal Asistente Supervisor
color 0A

:: Asegurar que siempre ejecute en la carpeta del proyecto D:\Asistente Supervisor
cd /d "%~dp0"

echo ==============================================================================
echo           ACTUALIZADOR DE REPORTES FLOW PRO - ASISTENTE SUPERVISOR
echo ==============================================================================
echo.
echo Carpeta de trabajo: %CD%
echo.

echo [1/6] Procesando y cruzando todos los reportes Excel de Reportes...
call node scripts/process_all_reports_deep.cjs
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo en process_all_reports_deep.cjs. Proceso abortado.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [2/6] Procesando Informe Semanal de Stock Fijo, Consumibles y Stock Regional...
call node scripts/process_informe_stock_semanal.cjs
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo en process_informe_stock_semanal.cjs. Proceso abortado.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [3/6] Procesando Archivo Maestro Analisis Patagonia 2026...
call node scripts/process_analisis_patagonia.cjs
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo en process_analisis_patagonia.cjs. Proceso abortado.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [4/6] Generando resumen de Derivaciones y Asistencia Remota (TELCA)...
call node scripts/generate_telca_derivaciones.cjs
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo en generate_telca_derivaciones.cjs. Proceso abortado.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [5/7] Procesando Auditoria de Causalidades SLA Patagonia y Suroeste...
call node scripts/process_sla_causalidades.cjs
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo en process_sla_causalidades.cjs. Proceso abortado.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [6/7] Procesando Base Instalada Mensual (2026) multi-hoja...
call node scripts/process_base_instalada_mensual.cjs
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo en process_base_instalada_mensual.cjs. Proceso abortado.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [7/7] Compilando la aplicacion web para produccion (tsc ^& vite build)...
call npm run build
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Error en la compilacion de la aplicacion. No se subieron cambios.
    pause
    exit /b %ERRORLEVEL%
)

echo.
echo [DEPLOY] Preparando staging explicito y seguro (public/data/, src/, scripts/)...
git add public/data/ src/ scripts/
if %ERRORLEVEL% NEQ 0 (
    color 0C
    echo.
    echo [ERROR] Fallo al preparar git add explicito.
    pause
    exit /b %ERRORLEVEL%
)

git diff --cached --quiet
if %ERRORLEVEL% EQU 0 (
    echo.
    echo [INFO] No se detectaron cambios nuevos en public/data/, src/ o scripts/. Nada que subir.
    goto :FIN_OK
)

:: Fuera de bloques else (...) para que cmd.exe evalue el codigo de salida real de git commit y git push
git commit -m "Actualizacion automatica de reportes Flow Pro - %DATE% %TIME%"
if errorlevel 1 (
    color 0C
    echo.
    echo [ERROR] Fallo al crear el commit en Git.
    pause
    exit /b 1
)

git push origin main
if errorlevel 1 (
    color 0C
    echo.
    echo [ERROR] Fallo al hacer git push origin main. Verifique su conexion o credenciales.
    pause
    exit /b 1
)

:FIN_OK
echo.
echo ==============================================================================
echo   EXITO: Todos los reportes fueron procesados y el portal quedo actualizado!
echo ==============================================================================
echo.
pause
