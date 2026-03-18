const fs = require('fs');
const initSqlJs = require('sql.js');

async function main() {
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync('monitores.db'));
    
    // Actualizar todos los monitores que no tienen password
    const res = db.exec('SELECT id, cedula FROM monitores WHERE password IS NULL OR password = ""');
    
    if (res.length > 0 && res[0].values.length > 0) {
        console.log('Actualizando contraseñas de monitores...');
        res[0].values.forEach(row => {
            const id = row[0];
            const cedula = row[1];
            db.run('UPDATE monitores SET password = ? WHERE id = ?', [cedula, id]);
            console.log(`Monitor ID ${id}: password = ${cedula}`);
        });
    } else {
        console.log('Todos los monitores ya tienen contraseña');
    }
    
    // Guardar cambios
    const data = db.export();
    fs.writeFileSync('monitores.db', Buffer.from(data));
    
    console.log('Contraseñas inicializadas correctamente');
}

main().catch(console.error);

