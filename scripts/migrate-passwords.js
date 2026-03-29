/**
 * Script de migración de contraseñas a bcrypt
 * Ejecutar UNA SOLA VEZ antes del deploy en producción
 * 
 * Uso: node scripts/migrate-passwords.js
 */

const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', 'src', 'config', '.env') });

const DB_PATH = path.join(__dirname, '..', 'src', 'monitores.db');
const SALT_ROUNDS = 10;

async function migratePasswords() {
    console.log('🔐 Iniciando migración de contraseñas a bcrypt...\n');

    if (!fs.existsSync(DB_PATH)) {
        console.error('❌ No se encontró la base de datos en:', DB_PATH);
        process.exit(1);
    }

    const SQL = await initSqlJs();
    const buffer = fs.readFileSync(DB_PATH);
    const db = new SQL.Database(buffer);

    let migradosMonitores = 0;
    let omitidosMonitores = 0;
    let migradosAdmin = 0;

    // ===== MIGRAR MONITORES =====
    console.log('📋 Migrando contraseñas de monitores...');
    const stmtMonitores = db.prepare('SELECT id, cedula, nombre, password FROM monitores');
    const monitores = [];
    while (stmtMonitores.step()) monitores.push(stmtMonitores.getAsObject());
    stmtMonitores.free();

    for (const monitor of monitores) {
        const pwd = monitor.password;

        // Detectar si ya está hasheada con bcrypt (empieza con $2b$ o $2a$)
        if (pwd && (pwd.startsWith('$2b$') || pwd.startsWith('$2a$'))) {
            console.log(`  ⏭️  ${monitor.nombre} — ya tiene bcrypt, omitiendo`);
            omitidosMonitores++;
            continue;
        }

        // Si no tiene contraseña o es null, usar la cédula como contraseña inicial
        const passwordPlana = pwd || monitor.cedula;
        const hash = await bcrypt.hash(passwordPlana, SALT_ROUNDS);
        db.run('UPDATE monitores SET password = ? WHERE id = ?', [hash, monitor.id]);
        console.log(`  ✅ ${monitor.nombre} — contraseña migrada`);
        migradosMonitores++;
    }

    // ===== MIGRAR ADMIN =====
    console.log('\n👤 Migrando contraseñas de administradores...');
    const stmtAdmins = db.prepare('SELECT id, username, password FROM usuarios');
    const admins = [];
    while (stmtAdmins.step()) admins.push(stmtAdmins.getAsObject());
    stmtAdmins.free();

    for (const admin of admins) {
        const pwd = admin.password;

        if (pwd && (pwd.startsWith('$2b$') || pwd.startsWith('$2a$'))) {
            console.log(`  ⏭️  ${admin.username} — ya tiene bcrypt, omitiendo`);
            continue;
        }

        // Usar ADMIN_PASSWORD del .env si existe, si no usar la contraseña actual
        const passwordPlana = process.env.ADMIN_PASSWORD || pwd || 'admin123';
        const hash = await bcrypt.hash(passwordPlana, SALT_ROUNDS);
        db.run('UPDATE usuarios SET password = ? WHERE id = ?', [hash, admin.id]);
        console.log(`  ✅ ${admin.username} — contraseña migrada`);
        migradosAdmin++;
    }

    // ===== GUARDAR BD =====
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
    db.close();

    console.log('\n========================================');
    console.log('✅ Migración completada');
    console.log(`   Monitores migrados:  ${migradosMonitores}`);
    console.log(`   Monitores omitidos:  ${omitidosMonitores} (ya tenían bcrypt)`);
    console.log(`   Admins migrados:     ${migradosAdmin}`);
    console.log('========================================');
    console.log('\n⚠️  Recuerda definir ADMIN_PASSWORD en el .env antes de producción');
}

migratePasswords().catch(err => {
    console.error('❌ Error durante la migración:', err.message);
    process.exit(1);
});
