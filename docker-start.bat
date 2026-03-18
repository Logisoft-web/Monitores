@echo off
REM ============================================
REM Script de inicio rápido para Docker (Windows)
REM ============================================

echo ============================================
echo Sistema de Monitores - Docker
echo ============================================
echo.

REM Verificar si existe .env
if not exist .env (
    echo [ADVERTENCIA] Archivo .env no encontrado
    echo Creando .env desde .env.example...
    copy .env.example .env
    echo.
    echo [IMPORTANTE] Por favor, edita el archivo .env con tus valores de produccion
    echo Presiona cualquier tecla para abrir .env en el editor...
    pause >nul
    notepad .env
    echo.
)

echo Verificando Docker...
docker --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker no esta instalado o no esta en el PATH
    echo Por favor, instala Docker Desktop desde: https://www.docker.com/products/docker-desktop
    pause
    exit /b 1
)

docker-compose --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker Compose no esta instalado
    pause
    exit /b 1
)

echo [OK] Docker esta instalado
echo.

echo Construyendo imagen Docker...
docker-compose build
if errorlevel 1 (
    echo [ERROR] Fallo la construccion de la imagen
    pause
    exit /b 1
)

echo.
echo Iniciando servicios...
docker-compose up -d
if errorlevel 1 (
    echo [ERROR] Fallo al iniciar los servicios
    pause
    exit /b 1
)

echo.
echo [EXITO] Servicios iniciados correctamente
echo.

timeout /t 3 /nobreak >nul

echo Estado de los servicios:
docker-compose ps

echo.
echo ============================================
echo La aplicacion esta corriendo en:
echo http://localhost:3500
echo ============================================
echo.
echo Comandos utiles:
echo   Ver logs:        docker-compose logs -f api
echo   Detener:         docker-compose down
echo   Reiniciar:       docker-compose restart
echo   Estado:          docker-compose ps
echo.

pause
