#!/bin/bash

# ============================================
# Script de Utilidades Docker para Monitores
# ============================================

set -e

# Colores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Funciones de utilidad
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

print_info() {
    echo -e "${NC}ℹ $1${NC}"
}

# Verificar que Docker está instalado
check_docker() {
    if ! command -v docker &> /dev/null; then
        print_error "Docker no está instalado"
        exit 1
    fi
    
    if ! command -v docker-compose &> /dev/null; then
        print_error "Docker Compose no está instalado"
        exit 1
    fi
    
    print_success "Docker y Docker Compose están instalados"
}

# Verificar archivo .env
check_env() {
    if [ ! -f .env ]; then
        print_warning "Archivo .env no encontrado"
        print_info "Creando .env desde .env.example..."
        cp .env.example .env
        print_success "Archivo .env creado. Por favor, edítalo con tus valores de producción"
        exit 0
    fi
    print_success "Archivo .env encontrado"
}

# Construir imagen
build() {
    print_info "Construyendo imagen Docker..."
    docker-compose build --no-cache
    print_success "Imagen construida correctamente"
}

# Iniciar servicios
start() {
    print_info "Iniciando servicios..."
    docker-compose up -d
    print_success "Servicios iniciados"
    
    sleep 3
    status
}

# Detener servicios
stop() {
    print_info "Deteniendo servicios..."
    docker-compose down
    print_success "Servicios detenidos"
}

# Reiniciar servicios
restart() {
    print_info "Reiniciando servicios..."
    docker-compose restart
    print_success "Servicios reiniciados"
}

# Ver estado
status() {
    print_info "Estado de los servicios:"
    docker-compose ps
    
    echo ""
    print_info "Healthcheck:"
    docker inspect monitores-api --format='{{.State.Health.Status}}' 2>/dev/null || echo "No disponible"
}

# Ver logs
logs() {
    if [ -z "$1" ]; then
        docker-compose logs -f api
    else
        docker-compose logs -f --tail="$1" api
    fi
}

# Backup de base de datos
backup() {
    BACKUP_DIR="./backups"
    mkdir -p "$BACKUP_DIR"
    
    DATE=$(date +%Y%m%d-%H%M%S)
    BACKUP_FILE="monitores-backup-$DATE.tar.gz"
    
    print_info "Creando backup..."
    docker run --rm \
        -v monitores-db-data:/data \
        -v "$(pwd)/$BACKUP_DIR:/backup" \
        alpine tar czf "/backup/$BACKUP_FILE" /data
    
    print_success "Backup creado: $BACKUP_DIR/$BACKUP_FILE"
    
    # Listar backups
    echo ""
    print_info "Backups disponibles:"
    ls -lh "$BACKUP_DIR"
}

# Restaurar desde backup
restore() {
    BACKUP_DIR="./backups"
    
    if [ -z "$1" ]; then
        print_error "Debe especificar el archivo de backup"
        print_info "Uso: $0 restore <archivo-backup>"
        print_info "Backups disponibles:"
        ls -1 "$BACKUP_DIR" 2>/dev/null || echo "No hay backups"
        exit 1
    fi
    
    BACKUP_FILE="$1"
    
    if [ ! -f "$BACKUP_DIR/$BACKUP_FILE" ]; then
        print_error "Archivo de backup no encontrado: $BACKUP_DIR/$BACKUP_FILE"
        exit 1
    fi
    
    print_warning "¡ADVERTENCIA! Esto sobrescribirá los datos actuales"
    read -p "¿Continuar? (y/N): " -n 1 -r
    echo
    
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_info "Operación cancelada"
        exit 0
    fi
    
    print_info "Deteniendo servicios..."
    docker-compose down
    
    print_info "Restaurando backup..."
    docker run --rm \
        -v monitores-db-data:/data \
        -v "$(pwd)/$BACKUP_DIR:/backup" \
        alpine sh -c "cd / && tar xzf /backup/$BACKUP_FILE"
    
    print_success "Backup restaurado"
    
    print_info "Iniciando servicios..."
    docker-compose up -d
    
    print_success "Restauración completada"
}

# Actualizar aplicación
update() {
    print_info "Actualizando aplicación..."
    
    # Crear backup antes de actualizar
    print_info "Creando backup de seguridad..."
    backup
    
    # Detener servicios
    print_info "Deteniendo servicios..."
    docker-compose down
    
    # Actualizar código (si está en git)
    if [ -d .git ]; then
        print_info "Actualizando código desde Git..."
        git pull
    fi
    
    # Reconstruir imagen
    print_info "Reconstruyendo imagen..."
    docker-compose build --no-cache
    
    # Iniciar servicios
    print_info "Iniciando servicios..."
    docker-compose up -d
    
    print_success "Actualización completada"
    
    sleep 3
    status
}

# Limpiar recursos no utilizados
cleanup() {
    print_warning "Esto eliminará imágenes, contenedores y redes no utilizados"
    read -p "¿Continuar? (y/N): " -n 1 -r
    echo
    
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        print_info "Operación cancelada"
        exit 0
    fi
    
    print_info "Limpiando recursos..."
    docker system prune -f
    print_success "Limpieza completada"
}

# Ver información del sistema
info() {
    print_info "Información del sistema Docker:"
    echo ""
    
    echo "=== Versiones ==="
    docker --version
    docker-compose --version
    echo ""
    
    echo "=== Contenedores ==="
    docker-compose ps
    echo ""
    
    echo "=== Volúmenes ==="
    docker volume ls | grep monitores
    echo ""
    
    echo "=== Uso de recursos ==="
    docker stats --no-stream monitores-api 2>/dev/null || echo "Contenedor no está corriendo"
    echo ""
    
    echo "=== Espacio en disco ==="
    docker system df
}

# Shell interactivo en el contenedor
shell() {
    print_info "Abriendo shell en el contenedor..."
    docker exec -it monitores-api sh
}

# Mostrar ayuda
show_help() {
    cat << EOF
Script de Utilidades Docker para Sistema de Monitores

Uso: $0 [comando]

Comandos disponibles:

  build       Construir la imagen Docker
  start       Iniciar los servicios
  stop        Detener los servicios
  restart     Reiniciar los servicios
  status      Ver estado de los servicios
  logs        Ver logs en tiempo real (opcional: logs [número-líneas])
  
  backup      Crear backup de la base de datos
  restore     Restaurar desde backup (uso: restore <archivo>)
  update      Actualizar aplicación (backup + rebuild + restart)
  
  cleanup     Limpiar recursos Docker no utilizados
  info        Mostrar información del sistema
  shell       Abrir shell interactivo en el contenedor
  
  help        Mostrar esta ayuda

Ejemplos:

  $0 start                    # Iniciar servicios
  $0 logs 100                 # Ver últimas 100 líneas de logs
  $0 backup                   # Crear backup
  $0 restore backup-file.tar.gz  # Restaurar backup
  $0 update                   # Actualizar aplicación

EOF
}

# Main
main() {
    check_docker
    
    case "${1:-help}" in
        build)
            check_env
            build
            ;;
        start)
            check_env
            start
            ;;
        stop)
            stop
            ;;
        restart)
            restart
            ;;
        status)
            status
            ;;
        logs)
            logs "$2"
            ;;
        backup)
            backup
            ;;
        restore)
            restore "$2"
            ;;
        update)
            check_env
            update
            ;;
        cleanup)
            cleanup
            ;;
        info)
            info
            ;;
        shell)
            shell
            ;;
        help|--help|-h)
            show_help
            ;;
        *)
            print_error "Comando desconocido: $1"
            echo ""
            show_help
            exit 1
            ;;
    esac
}

main "$@"
