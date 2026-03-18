const fs = require('fs');
const initSqlJs = require('sql.js');

async function main() {
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync('monitores.db'));
    
    // Restaurar la cédula del monitor LUIS DANERY (id=7) de 123456 a 1234
    db.run("UPDATE monitores SET cedula = '1234' WHERE id = 7");
    
    // Guardar cambios
    const data = db.export();
    fs.writeFileSync('monitores.db', Buffer.from(data));
    
    console.log('Cédula restaurada a 1234 para el monitor LUIS DANERY');
    
    // Verificar
    const res = db.exec('SELECT id, nombre, cedula FROM monitores WHERE id = 7');
    console.log('Verificación:', res);
}

main().catch(console.error);

