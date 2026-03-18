const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {};
  for (const a of args) {
    const m = a.match(/^--([^=]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function fmtHM(hours) {
  const totalMin = Math.round((Number(hours) || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${m}m`;
}

(async function main() {
  const SQL = await initSqlJs();
  const dbPath = path.resolve(__dirname, 'monitores.db');
  if (!fs.existsSync(dbPath)) {
    console.error('No se encontró la base de datos en', dbPath);
    process.exit(1);
  }
  const db = new SQL.Database(fs.readFileSync(dbPath));

  const args = parseArgs();
  const { id, cedula, nombre } = args;

  // Seleccionar monitores a procesar
  let monitores = [];
  try {
    if (id) {
      const stmt = db.prepare('SELECT id, nombre, cedula FROM monitores WHERE id = ?');
      stmt.bind([parseInt(id, 10)]);
      if (stmt.step()) monitores.push(stmt.getAsObject());
      stmt.free();
    } else if (cedula) {
      const stmt = db.prepare('SELECT id, nombre, cedula FROM monitores WHERE cedula = ?');
      stmt.bind([cedula]);
      if (stmt.step()) monitores.push(stmt.getAsObject());
      stmt.free();
    } else if (nombre) {
      // Coincidencia exacta por nombre
      const stmt = db.prepare('SELECT id, nombre, cedula FROM monitores WHERE nombre = ?');
      stmt.bind([nombre]);
      if (stmt.step()) monitores.push(stmt.getAsObject());
      stmt.free();
    } else {
      const res = db.exec('SELECT id, nombre, cedula FROM monitores ORDER BY id ASC');
      if (res.length) {
        const cols = res[0].columns;
        const idxId = cols.indexOf('id');
        const idxNombre = cols.indexOf('nombre');
        const idxCedula = cols.indexOf('cedula');
        monitores = res[0].values.map(v => ({ id: v[idxId], nombre: v[idxNombre], cedula: v[idxCedula] }));
      }
    }
  } catch (e) {
    console.error('Error obteniendo monitores:', e.message);
    process.exit(1);
  }

  if (!monitores.length) {
    console.log('No hay monitores que coincidan con el filtro dado.');
    process.exit(0);
  }

  console.log(`Recalculando horas_acumuladas para ${monitores.length} monitor(es)...`);

  // Preparar statements reutilizables
  const selHorasStmt = db.prepare('SELECT horas_trabajadas FROM registros WHERE monitor_id = ?');
  const updHorasStmt = db.prepare('UPDATE monitores SET horas_acumuladas = ? WHERE id = ?');

  for (const m of monitores) {
    let total = 0;
    selHorasStmt.reset();
    selHorasStmt.bind([m.id]);
    while (selHorasStmt.step()) {
      const row = selHorasStmt.getAsObject();
      total += Number(row.horas_trabajadas) || 0;
    }

    const totalMin = Math.round(total * 60); // redondear al minuto más cercano
    const totalHoras = totalMin / 60;

    updHorasStmt.reset();
    updHorasStmt.bind([totalHoras, m.id]);
    updHorasStmt.step();

    console.log(`• ${m.id} ${m.nombre} (${m.cedula}) => ${fmtHM(totalHoras)} (${totalHoras.toFixed(3)}h)`);
  }

  selHorasStmt.free();
  updHorasStmt.free();

  // Guardar BD
  const data = db.export();
  fs.writeFileSync(dbPath, Buffer.from(data));
  console.log('Listo. Base de datos actualizada.');
})();
