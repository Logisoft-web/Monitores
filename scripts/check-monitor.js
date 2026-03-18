const fs = require('fs');
const initSqlJs = require('sql.js');

async function main() {
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync('monitores.db'));
    
    // Buscar monitores
    const res = db.exec('SELECT id, nombre, cedula, telefono, correo, horario, estado FROM monitores');
    
    if (res.length > 0) {
        console.log('Monitores encontrados:');
        console.log('Columnas:', res[0].columns);
        res[0].values.forEach(row => {
            console.log(row);
        });
    } else {
        console.log('No hay monitores registrados');
    }
    
    // También buscar usuario admin
    const admin = db.exec('SELECT * FROM usuarios');
    console.log('\nAdmin:', admin);
}

main().catch(console.error);

