const fs = require('fs');
const initSqlJs = require('sql.js');

(async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database(fs.readFileSync('monitores.db'));
    
    console.log('=== Eliminando registros con entrada y salida a la misma hora ===');
    
    // Eliminar registros donde hora_entrada = hora_salida
    db.run('DELETE FROM registros WHERE hora_entrada = hora_salida');
    
    // Guardar cambios
    const data = db.export();
    fs.writeFileSync('monitores.db', Buffer.from(data));
    
    console.log('Registro eliminado correctamente');
    
    // Verificar que no queden registros problemáticos
    const result = db.exec('SELECT * FROM registros ORDER BY id DESC LIMIT 5');
    console.log('\n=== Registros actuales ===');
    if (result.length > 0) {
        console.log(result[0].values);
    } else {
        console.log('No hay registros');
    }
})();

