const fs = require('fs');
const initSqlJs = require('sql.js');

(async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync('monitores.db'));
    
    console.log('=== Registros de Asistencia ===');
    const result = db.exec('SELECT * FROM registros ORDER BY id DESC LIMIT 10');
    
    if (result.length > 0) {
        const columns = result[0].columns;
        const values = result[0].values;
        
        console.log('Columnas:', columns);
        console.log('---');
        values.forEach(row => {
            const obj = {};
            columns.forEach((col, i) => obj[col] = row[i]);
            console.log(JSON.stringify(obj, null, 2));
        });
    } else {
        console.log('No hay registros');
    }
    
    console.log('\n=== Monitores ===');
    const monitores = db.exec('SELECT id, nombre, cedula FROM monitores');
    if (monitores.length > 0) {
        console.log(monitores[0].values);
    }
})();

