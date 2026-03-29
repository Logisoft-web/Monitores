# Actualización del Sistema — Control de Monitores

> Desarrollado por **LogiSoft-Web** · contacto@logisoft-web.com

---

## ¿Qué incluye esta actualización?

Se preparó un archivo `docker-compose.unisangil.yml` especialmente para su servidor
con las siguientes mejoras de seguridad:

- ✅ Contraseñas cifradas con **bcrypt** (ya no se guardan en texto plano)
- ✅ **Rate limiting** en el login — bloquea ataques de fuerza bruta (máx. 10 intentos / 15 min)
- ✅ **Helmet.js** — headers de seguridad HTTP activados
- ✅ **CORS restringido** — solo acepta peticiones desde `lab.unisangil.edu.co`
- ✅ Volúmenes Docker corregidos para persistencia correcta de datos
- ✅ 0 vulnerabilidades en dependencias (`npm audit`)

---

## ⚠️ Antes de actualizar — Haga un backup

**Ejecute esto ANTES de cualquier cambio:**

```bash
# Crear backup de la base de datos con fecha
docker compose exec monitores-api cp /app/src/monitores.db /app/src/monitores_backup_$(date +%Y%m%d).db

# Copiar el backup al servidor host
docker cp monitores-api:/app/src/monitores_backup_$(date +%Y%m%d).db ./backup/
```

---

## Pasos para actualizar

### 1. Actualizar el docker-compose.yml

Abra el archivo `docker-compose.unisangil.yml` que se adjunta y reemplace el bloque
`monitores-api` y la sección `volumes` en su `docker-compose.yml` actual con el
contenido de ese archivo.

> **IMPORTANTE:** El archivo viene configurado con la contraseña por defecto `Admin2026`. 
> Una vez que el contenedor se haya ejecutado correctamente por primera vez, se recomienda 
> **comentar la línea** `- ADMIN_PASSWORD=...` en su `docker-compose.yml` para evitar 
> que la contraseña se restablezca accidentalmente en futuros despliegues o reinicios.

### 2. Descargar el código nuevo

```bash
cd /ruta/donde/esta/el/proyecto/lab
git pull
```

### 3. Reconstruir solo el contenedor de monitores

```bash
# Los demás servicios (n8n, postgres) no se tocan
docker compose up -d --build monitores-api
```

### 4. Migrar contraseñas a bcrypt (solo esta vez)

Esta actualización incluye cifrado de contraseñas. Ejecute este comando
**una sola vez** para proteger las contraseñas existentes en la base de datos:

```bash
docker compose exec monitores-api node scripts/migrate-passwords.js
```

### 5. Verificar que todo quedó bien

```bash
docker compose ps
docker compose logs --tail=20 monitores-api
```

Debe ver:
```
Servidor corriendo en http://localhost:3500
Base de datos inicializada correctamente
```

---

## ⚠️ ADVERTENCIA

**NUNCA ejecute este comando:**
```bash
docker compose down -v   # ← el flag -v BORRA TODOS LOS DATOS
```

Para detener solo monitores de forma segura:
```bash
docker compose stop monitores-api
```

---

## Soporte

**LogiSoft-Web** · contacto@logisoft-web.com · WhatsApp: +57 312 328 7441
