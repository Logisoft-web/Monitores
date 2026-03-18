// Script para verificar la base de datos en producción
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

async function checkDatabase() {
    const DB_PATH = path.join(__dirname, '..', 'src', 'monitores.db');
    
    console.log('=== Verificando Base de Datos ===');
    console.log('Ruta:', DB_PATH);
    console.log('Existe:', fs.existsSync(DB_PATH));
    
    if (!fs.existsSync(DB_PATH)) {
        console.log('ERROR: Base de datos no encontrada');
        return;
    }
    
    const SQL = await initSqlJs();
    const buffer = fs.readFileSync(DB_PATH);
    const db = new SQL.Database(buffer);
    
    // Verificar tablas
    console.log('\n=== Tablas en la BD ===');
    const tables = db.exec("SELECT name FROM sqlite_master WHERE type='table'");
    if (tables.length > 0) {
        tables[0].values.forEach(t => console.log('- ' + t[0]));
    }
    
    // Verificar horarios_laboratorios
    console.log('\n=== Horarios de Laboratorios ===');
    const horarios = db.exec('SELECT * FROM horario_laboratorios');
    if (horarios.length > 0) {
        console.log('Columnas:', horarios[0].columns);
        console.log('Registros:', horarios[0].values.length);
        horarios[0].values.forEach((r, i) => {
            console.log(`\nRegistro ${i + 1}:`, r);
        });
    } else {
        console.log('No hay registros en horario_laboratorios');
    }
    
    // Verificar ingresos_laboratorio
    console.log('\n=== Ingresos a Laboratorio ===');
    const ingresos = db.exec('SELECT * FROM ingresos_laboratorio');
    if (ingresos.length > 0) {
        console.log('Registros:', ingresos[0].values.length);
        ingresos[0].values.slice(0, 5).forEach((r, i) => {
            console.log(`Registro ${i + 1}:`, r);
        });
    } else {
        console.log('No hay registros en ingresos_laboratorio');
    }
    
    // Verificar monitores
    console.log('\n=== Monitores ===');
    const monitores = db.exec('SELECT id, nombre, cedula FROM monitores');
    if (monitores.length > 0) {
        console.log('Registros:', monitores[0].values.length);
    } else {
        console.log('No hay monitores');
    }
    
    db.close();
    console.log('\n=== Fin de verificación ===');
}

checkDatabase().catch(console.error);

