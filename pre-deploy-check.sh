#!/bin/bash

# ============================================
# Script de Verificación Pre-Despliegue
# ============================================
# Este script verifica que todo esté listo para
# el despliegue en producción

set -e

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

ERRORS=0
WARNINGS=0

print_header() {
    echo -e "${BLUE}============================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}============================================${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
    ((ERRORS++))
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
    ((WARNINGS++))
}

print_info() {
    echo -e "${NC}ℹ $1${NC}"
}

# ============================================
# Verificaciones
# ============================================

print_header "Verificación de Requisitos del Sistema"

# Docker
if command -v docker &> /dev/null; then
    DOCKER_VERSION=$(docker --version | cut -d ' ' -f3 | cut -d ',' -f1)
    print_success "Docker instalado (versión $DOCKER_VERSION)"
else
    print_error "Docker no está instalado"
fi

# Docker Compose
if command -v docker-compose &> /dev/null; then
    COMPOSE_VERSION=$(docker-compose --version | cut -d ' ' -f4 | cut -d ',' -f1)
    print_success "Docker Compose instalado (versión $COMPOSE_VERSION)"
else
    print_error "Docker Compose no está instalado"
fi

echo ""
print_header "Verificación de Archivos Requeridos"

# Dockerfile
if [ -f "Dockerfile" ]; then
    print_success "Dockerfile encontrado"
else
    print_error "Dockerfile no encontrado"
fi

# docker-compose.yml
if [ -f "docker-compose.yml" ]; then
    print_success "docker-compose.yml encontrado"
    
    # Validar sintaxis
    if docker-compose config > /dev/null 2>&1; then
        print_success "docker-compose.yml tiene sintaxis válida"
    else
        print_error "docker-compose.yml tiene errores de sintaxis"
    fi
else
    print_error "docker-compose.yml no encontrado"
fi

# .dockerignore
if [ -f ".dockerignore" ]; then
    print_success ".dockerignore encontrado"
else
    print_warning ".dockerignore no encontrado (recomendado)"
fi

# .env
if [ -f ".env" ]; then
    print_success ".env encontrado"
else
    print_error ".env no encontrado (requerido para producción)"
fi

# .env.example
if [ -f ".env.example" ]; then
    print_success ".env.example encontrado"
else
    print_warning ".env.example no encontrado (recomendado)"
fi

echo ""
print_header "Verificación de Configuración"

if [ -f ".env" ]; then
    # Puerto
    if grep -q "^PORT=" .env; then
        PORT=$(grep "^PORT=" .env | cut -d '=' -f2)
        print_success "Puerto configurado: $PORT"
        
        # Verificar si el puerto está disponible
        if command -v netstat &> /dev/null; then
            if netstat -tuln | grep -q ":$PORT "; then
                print_warning "Puerto $PORT ya está en uso"
            else
                print_success "Puerto $PORT está disponible"
            fi
        fi
    else
        print_warning "Variable PORT no definida en .env (se usará 3500 por defecto)"
    fi
    
    # NODE_ENV
    if grep -q "^NODE_ENV=" .env; then
        NODE_ENV=$(grep "^NODE_ENV=" .env | cut -d '=' -f2)
        if [ "$NODE_ENV" = "production" ]; then
            print_success "NODE_ENV configurado como production"
        else
            print_warning "NODE_ENV no está configurado como production (actual: $NODE_ENV)"
        fi
    else
        print_warning "Variable NODE_ENV no definida en .env"
    fi
    
    # Contraseña de admin
    if grep -q "^ADMIN_PASSWORD=" .env; then
        ADMIN_PASS=$(grep "^ADMIN_PASSWORD=" .env | cut -d '=' -f2)
        if [ "$ADMIN_PASS" = "admin123" ] || [ "$ADMIN_PASS" = "admin" ]; then
            print_error "ADMIN_PASSWORD usa valor por defecto (INSEGURO)"
        else
            if [ ${#ADMIN_PASS} -lt 8 ]; then
                print_warning "ADMIN_PASSWORD es muy corta (mínimo 8 caracteres recomendado)"
            else
                print_success "ADMIN_PASSWORD configurada (longitud: ${#ADMIN_PASS} caracteres)"
            fi
        fi
    else
        print_warning "Variable ADMIN_PASSWORD no definida en .env"
    fi
    
    # Zona horaria
    if grep -q "^TZ=" .env; then
        TZ=$(grep "^TZ=" .env | cut -d '=' -f2)
        print_success "Zona horaria configurada: $TZ"
    else
        print_warning "Variable TZ no definida en .env (se usará America/Bogota por defecto)"
    fi
fi

echo ""
print_header "Verificación de Estructura del Proyecto"

# Directorios requeridos
REQUIRED_DIRS=("src" "public" "scripts")
for dir in "${REQUIRED_DIRS[@]}"; do
    if [ -d "$dir" ]; then
        print_success "Directorio $dir/ encontrado"
    else
        print_error "Directorio $dir/ no encontrado"
    fi
done

# Archivos críticos
if [ -f "src/server.js" ]; then
    print_success "src/server.js encontrado"
else
    print_error "src/server.js no encontrado"
fi

if [ -f "package.json" ]; then
    print_success "package.json encontrado"
    
    # Verificar dependencias críticas
    if grep -q '"express"' package.json; then
        print_success "Dependencia 'express' encontrada"
    else
        print_error "Dependencia 'express' no encontrada en package.json"
    fi
    
    if grep -q '"sql.js"' package.json; then
        print_success "Dependencia 'sql.js' encontrada"
    else
        print_error "Dependencia 'sql.js' no encontrada en package.json"
    fi
else
    print_error "package.json no encontrado"
fi

echo ""
print_header "Verificación de Seguridad"

# .gitignore
if [ -f ".gitignore" ]; then
    if grep -q ".env" .gitignore; then
        print_success ".env está en .gitignore"
    else
        print_error ".env NO está en .gitignore (riesgo de seguridad)"
    fi
    
    if grep -q "*.db" .gitignore || grep -q "monitores.db" .gitignore; then
        print_success "Base de datos está en .gitignore"
    else
        print_warning "Base de datos no está en .gitignore"
    fi
else
    print_warning ".gitignore no encontrado"
fi

# Verificar que no haya credenciales hardcoded
if grep -r "password.*=.*['\"].*['\"]" src/ --include="*.js" 2>/dev/null | grep -v "req.body" | grep -v "process.env" > /dev/null; then
    print_warning "Posibles contraseñas hardcoded encontradas en el código"
else
    print_success "No se encontraron contraseñas hardcoded obvias"
fi

echo ""
print_header "Verificación de Docker"

# Verificar que Docker está corriendo
if docker info > /dev/null 2>&1; then
    print_success "Docker daemon está corriendo"
else
    print_error "Docker daemon no está corriendo"
fi

# Verificar espacio en disco
if command -v df &> /dev/null; then
    DISK_USAGE=$(df -h . | awk 'NR==2 {print $5}' | sed 's/%//')
    if [ "$DISK_USAGE" -lt 80 ]; then
        print_success "Espacio en disco suficiente (${DISK_USAGE}% usado)"
    else
        print_warning "Espacio en disco limitado (${DISK_USAGE}% usado)"
    fi
fi

echo ""
print_header "Verificación de Documentación"

# README
if [ -f "README_DOCKER.md" ]; then
    print_success "README_DOCKER.md encontrado"
else
    print_warning "README_DOCKER.md no encontrado"
fi

# Documentación de despliegue
if [ -f "docs/DOCKER_DEPLOYMENT.md" ]; then
    print_success "docs/DOCKER_DEPLOYMENT.md encontrado"
else
    print_warning "docs/DOCKER_DEPLOYMENT.md no encontrado"
fi

echo ""
print_header "Resumen de Verificación"

echo ""
if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    print_success "¡Todo listo para despliegue! No se encontraron problemas."
    echo ""
    print_info "Siguiente paso: docker-compose up -d"
    exit 0
elif [ $ERRORS -eq 0 ]; then
    print_warning "Listo para despliegue con $WARNINGS advertencia(s)"
    echo ""
    print_info "Revisa las advertencias antes de continuar"
    print_info "Siguiente paso: docker-compose up -d"
    exit 0
else
    print_error "Se encontraron $ERRORS error(es) y $WARNINGS advertencia(s)"
    echo ""
    print_info "Por favor, corrige los errores antes de desplegar"
    exit 1
fi
