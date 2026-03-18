# ============================================
# STAGE 1: Builder - Instalación de dependencias
# ============================================
FROM node:18-alpine AS builder

# Metadata
LABEL maintainer="Sistema de Monitores"
LABEL description="Backend API para Control de Monitores - Build Stage"

# Establecer directorio de trabajo
WORKDIR /app

# Copiar archivos de dependencias
COPY package*.json ./

# Instalar dependencias de producción solamente
RUN npm ci --only=production && \
    npm cache clean --force

# ============================================
# STAGE 2: Runtime - Imagen final optimizada
# ============================================
FROM node:18-alpine

# Metadata
LABEL maintainer="Sistema de Monitores"
LABEL description="Backend API para Control de Monitores - Production"

# Crear usuario no-root para seguridad
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nodejs -u 1001

# Establecer directorio de trabajo
WORKDIR /app

# Copiar dependencias desde builder
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules

# Copiar código fuente de la aplicación
COPY --chown=nodejs:nodejs package*.json ./
COPY --chown=nodejs:nodejs src ./src
COPY --chown=nodejs:nodejs public ./public
COPY --chown=nodejs:nodejs scripts ./scripts

# Crear directorio para la base de datos con permisos correctos
RUN mkdir -p /app/data && \
    chown -R nodejs:nodejs /app/data

# Cambiar a usuario no-root
USER nodejs

# Exponer puerto de la aplicación
EXPOSE 3500

# Healthcheck para verificar que la aplicación está respondiendo
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:3500/api/estadisticas', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Variables de entorno por defecto (pueden ser sobrescritas)
ENV NODE_ENV=production \
    PORT=3500

# Comando para iniciar la aplicación
CMD ["node", "src/server.js"]
