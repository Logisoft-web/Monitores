const express = require('express');
const initSqlJs = require('sql.js');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, 'config', '.env') });

const app = express();
const PORT = process.env.PORT || 3500;
const DB_PATH = path.join(__dirname, 'monitores.db');

// ===== SEGURIDAD =====
// Headers de seguridad
app.use(helmet({ contentSecurityPolicy: false }));

// CORS — solo dominios permitidos
const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',')
    : ['http://localhost:3500', 'http://localhost:3000'];
app.use(cors({
    origin: (origin, callback) => {
        // Permitir requests sin origin (apps móviles, Postman, mismo servidor)
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        callback(new Error('CORS no permitido para este origen'));
    }
}));

// Rate limiting en login — máx 10 intentos por 15 minutos por IP
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { success: false, message: 'Demasiados intentos. Intenta de nuevo en 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
});

app.use(express.json());
// Servir archivos estáticos desde /public como raíz del sitio
app.use(express.static(path.join(__dirname, '..', 'public')));

let db;

async function initDatabase() {
    try {
        const SQL = await initSqlJs();

        // Cargar base de datos existente o crear nueva
        if (fs.existsSync(DB_PATH)) {
            const buffer = fs.readFileSync(DB_PATH);
            db = new SQL.Database(buffer);
        } else {
            db = new SQL.Database();
        }

        // Tabla de administradores
        db.run(`
            CREATE TABLE IF NOT EXISTS usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Tabla de monitores
        db.run(`
            CREATE TABLE IF NOT EXISTS monitores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                nombre TEXT NOT NULL,
                cedula TEXT UNIQUE NOT NULL,
                telefono TEXT NOT NULL,
                correo TEXT NOT NULL,
                horario TEXT NOT NULL,
                periodo TEXT NOT NULL,
                horas_requeridas REAL NOT NULL DEFAULT 0,
                horas_acumuladas REAL NOT NULL DEFAULT 0,
                password TEXT NOT NULL,
                estado TEXT DEFAULT 'Activo',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Verificar si existen columnas adicionales (para BD existentes)
        try { db.run(`ALTER TABLE monitores ADD COLUMN periodo TEXT NOT NULL DEFAULT '2026-1'`); } catch (e) { }
        try { db.run(`ALTER TABLE monitores ADD COLUMN horas_requeridas REAL NOT NULL DEFAULT 0`); } catch (e) { }
        try { db.run(`ALTER TABLE monitores ADD COLUMN horas_acumuladas REAL NOT NULL DEFAULT 0`); } catch (e) { }
        try { db.run(`ALTER TABLE monitores ADD COLUMN password TEXT`); } catch (e) { }

        // Tabla de registros de asistencia
        db.run(`
            CREATE TABLE IF NOT EXISTS registros (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                monitor_id INTEGER NOT NULL,
                fecha DATE NOT NULL,
                hora_entrada TIME,
                hora_salida TIME,
                horas_trabajadas REAL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (monitor_id) REFERENCES monitores(id)
            )
        `);

        // Tabla de estudiantes
        db.run(`
            CREATE TABLE IF NOT EXISTS estudiantes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                documento TEXT UNIQUE NOT NULL,
                nombre_completo TEXT NOT NULL,
                programa_academico TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);

        // Tabla de ingresos a laboratorio
        db.run(`
            CREATE TABLE IF NOT EXISTS ingresos_laboratorio (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                estudiante_id INTEGER,
                monitor_id INTEGER,
                documento TEXT NOT NULL,
                nombre_completo TEXT NOT NULL,
                programa_academico TEXT NOT NULL,
                sala TEXT NOT NULL,
                equipo TEXT NOT NULL,
                fecha DATE NOT NULL,
                hora_ingreso TIME NOT NULL,
                hora_salida TIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (estudiante_id) REFERENCES estudiantes(id),
                FOREIGN KEY (monitor_id) REFERENCES monitores(id)
            )
        `);

        // Tabla de horarios de laboratorios
        db.run(`
            CREATE TABLE IF NOT EXISTS horario_laboratorios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dia_semana TEXT NOT NULL,
                hora_inicio TEXT NOT NULL,
                hora_fin TEXT NOT NULL,
                laboratorio TEXT NOT NULL,
                docente TEXT NOT NULL,
                materia TEXT NOT NULL,
                programa_academico TEXT NOT NULL,
                caso_especial INTEGER NOT NULL DEFAULT 0,
                fechas_especificas TEXT,
                fecha_inicio DATE,
                fecha_fin DATE,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        // Intentar migración de columnas nuevas si la tabla ya existía
        try { db.run(`ALTER TABLE horario_laboratorios ADD COLUMN caso_especial INTEGER NOT NULL DEFAULT 0`); } catch (e) { }
        try { db.run(`ALTER TABLE horario_laboratorios ADD COLUMN fecha_inicio DATE`); } catch (e) { }
        try { db.run(`ALTER TABLE horario_laboratorios ADD COLUMN fecha_fin DATE`); } catch (e) { }
        try { db.run(`ALTER TABLE horario_laboratorios ADD COLUMN fechas_especificas TEXT`); } catch (e) { }

        // Tabla de ajustes manuales de horas
        db.run(`
            CREATE TABLE IF NOT EXISTS ajustes_horas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                monitor_id INTEGER NOT NULL,
                horas REAL NOT NULL,
                concepto TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (monitor_id) REFERENCES monitores(id)
            )
        `);

        // Insertar usuario admin si no existe o actualizar si cambió ADMIN_PASSWORD
        const adminExists = db.exec("SELECT id, password FROM usuarios WHERE username = 'admin'");
        const adminPasswordEnv = process.env.ADMIN_PASSWORD;

        if (adminExists.length === 0 || adminExists[0].values.length === 0) {
            const passwordToUse = adminPasswordEnv || 'admin123';
            const hash = await bcrypt.hash(passwordToUse, 10);
            db.run('INSERT INTO usuarios (username, password) VALUES (?, ?)', ['admin', hash]);
            console.log('Usuario admin creado');
        } else if (adminPasswordEnv) {
            // Si el admin existe y se provee ADMIN_PASSWORD, actualizar para asegurar que sea la correcta
            const currentHash = adminExists[0].values[0][1];
            const isSame = await bcrypt.compare(adminPasswordEnv, currentHash);
            
            if (!isSame) {
                const newHash = await bcrypt.hash(adminPasswordEnv, 10);
                db.run('UPDATE usuarios SET password = ? WHERE username = ?', [newHash, 'admin']);
                console.log('Contraseña de administrador actualizada desde variable de entorno');
            }
        }

        saveDatabase();
        console.log('Base de datos inicializada correctamente');
    } catch (error) {
        console.error('Error inicializando base de datos:', error.message);
    }
}

function saveDatabase() {
    try {
        const data = db.export();
        const buffer = Buffer.from(data);
        fs.writeFileSync(DB_PATH, buffer);
    } catch (error) {
        console.error('Error guardando base de datos:', error.message);
    }
}

// ===== ZONA HORARIA DE COLOMBIA =====
// Usa Intl siempre — correcto sin importar la zona del servidor
function getColombiaDateTimeNow() {
    // toLocaleString con timeZone devuelve fecha/hora correcta en Colombia
    return new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' }));
}

async function getColombiaDateTime() {
    return getColombiaDateTimeNow();
}

function getColombiaDate() {
    const dt = getColombiaDateTimeNow();
    const year = dt.getFullYear();
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return Promise.resolve(`${year}-${month}-${day}`);
}

function getColombiaTime() {
    const dt = getColombiaDateTimeNow();
    const hours = String(dt.getHours()).padStart(2, '0');
    const minutes = String(dt.getMinutes()).padStart(2, '0');
    return Promise.resolve(`${hours}:${minutes}`);
}

function getColombiaDateSync() {
    const dt = getColombiaDateTimeNow();
    const year = dt.getFullYear();
    const month = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getColombiaTimeSync() {
    const dt = getColombiaDateTimeNow();
    const hours = String(dt.getHours()).padStart(2, '0');
    const minutes = String(dt.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
}

// ===== RUTAS DE AUTENTICACIÓN =====
app.post('/api/login', loginLimiter, async (req, res) => {
    try {
        const { username, password } = req.body;
        // Login admin
        let stmt = db.prepare('SELECT id, username, password FROM usuarios WHERE username = ?');
        stmt.bind([username]);
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            const valid = await bcrypt.compare(password, row.password).catch(() => password === row.password);
            if (valid) {
                return res.json({ success: true, user: { id: row.id, username: row.username, rol: 'admin' } });
            }
            return res.status(401).json({ success: false, message: 'Usuario o contraseña incorrectos' });
        }
        stmt.free();

        // Login monitor
        stmt = db.prepare('SELECT id, nombre, cedula, password, periodo, horas_requeridas, horas_acumuladas FROM monitores WHERE cedula = ? AND estado = "Activo"');
        stmt.bind([username]);
        if (stmt.step()) {
            const row = stmt.getAsObject();
            stmt.free();
            const valid = row.password
                ? (await bcrypt.compare(password, row.password).catch(() => password === row.password))
                : (password === row.cedula);
            if (valid) {
                return res.json({ success: true, user: { id: row.id, nombre: row.nombre, username: row.cedula, rol: 'monitor', periodo: row.periodo, horas_requeridas: row.horas_requeridas, horas_acumuladas: row.horas_acumuladas } });
            }
        }
        stmt.free();
        res.status(401).json({ success: false, message: 'Usuario o contraseña incorrectos' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

app.post('/api/cambiar-password', async (req, res) => {
    try {
        const { username, passwordActual, nuevaPassword, rol } = req.body;
        const hash = await bcrypt.hash(nuevaPassword, 10);
        if (rol === 'admin') {
            const stmt = db.prepare('SELECT password FROM usuarios WHERE username = ?');
            stmt.bind([username]);
            if (!stmt.step()) { stmt.free(); return res.status(404).json({ success: false, message: 'Usuario no encontrado' }); }
            const row = stmt.getAsObject(); stmt.free();
            const valid = await bcrypt.compare(passwordActual, row.password).catch(() => passwordActual === row.password);
            if (!valid) return res.status(400).json({ success: false, message: 'La contraseña actual es incorrecta' });
            db.run('UPDATE usuarios SET password = ? WHERE username = ?', [hash, username]);
            saveDatabase();
            res.json({ success: true, message: 'Contraseña actualizada correctamente' });
        } else {
            const stmt = db.prepare('SELECT id, cedula, password FROM monitores WHERE cedula = ?');
            stmt.bind([username]);
            if (!stmt.step()) { stmt.free(); return res.status(404).json({ success: false, message: 'Monitor no encontrado' }); }
            const monitor = stmt.getAsObject(); stmt.free();
            const valid = monitor.password
                ? await bcrypt.compare(passwordActual, monitor.password).catch(() => passwordActual === monitor.password)
                : passwordActual === monitor.cedula;
            if (!valid) return res.status(400).json({ success: false, message: 'La contraseña actual es incorrecta' });
            db.run('UPDATE monitores SET password = ? WHERE cedula = ?', [hash, username]);
            saveDatabase();
            res.json({ success: true, message: 'Contraseña actualizada correctamente' });
        }
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// [NEW] Obtener todos los usuarios (Admins y Monitores) para el select de cambio de contraseña
app.get('/api/usuarios-todos', (req, res) => {
    try {
        const usuarios = [];
        // Agregar admins
        const stmtAdmins = db.prepare('SELECT id, username, "admin" as rol FROM usuarios');
        while (stmtAdmins.step()) {
            const admin = stmtAdmins.getAsObject();
            usuarios.push({ id: admin.id, username: admin.username, nombre: 'Administrador', rol: 'admin' });
        }
        stmtAdmins.free();

        // Agregar monitores
        const stmtMonitores = db.prepare('SELECT id, cedula as username, nombre, "monitor" as rol FROM monitores');
        while (stmtMonitores.step()) {
            usuarios.push(stmtMonitores.getAsObject());
        }
        stmtMonitores.free();

        res.json(usuarios);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// [NEW] Cambiar contraseña de cualquier usuario (Solo Admin)
app.post('/api/admin/cambiar-password-usuario', async (req, res) => {
    try {
        const { targetUsername, targetRol, nuevaPassword, adminUsername, adminPassword } = req.body;
        
        // Si modifica al administrador, validamos la contraseña actual
        if (targetRol === 'admin') {
            const stmt = db.prepare('SELECT password FROM usuarios WHERE username = ?');
            stmt.bind([adminUsername]);
            let validAdmin = false;
            
            // Primero verificamos en DB si existe el adminUsername
            if (stmt.step()) {
                const row = stmt.getAsObject();
                validAdmin = await bcrypt.compare(adminPassword, row.password).catch(() => false);
            }
            stmt.free();
            
            // Si en BD no era válido (o no existía), contrastamos con .env
            if (!validAdmin && adminPassword === (process.env.ADMIN_PASSWORD || 'admin123')) {
                validAdmin = true;
            }
            
            if (!validAdmin) {
                return res.status(403).json({ success: false, message: 'La contraseña actual del administrador es incorrecta' });
            }
        }

        // 2. Hash nueva contraseña
        const hash = await bcrypt.hash(nuevaPassword, 10);

        // 3. Actualizar contraseña del usuario destino
        if (targetRol === 'admin') {
            db.run('UPDATE usuarios SET password = ? WHERE username = ?', [hash, targetUsername]);
        } else if (targetRol === 'monitor') {
            db.run('UPDATE monitores SET password = ? WHERE cedula = ?', [hash, targetUsername]);
        } else {
            return res.status(400).json({ success: false, message: 'Rol de destino inválido' });
        }
        
        saveDatabase();
        res.json({ success: true, message: 'Contraseña de usuario actualizada correctamente' });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// Reset contraseña de monitor (solo admin) — la deja igual a la cédula
app.post('/api/reset-password-monitor/:id', async (req, res) => {
    try {
        const stmt = db.prepare('SELECT id, cedula, nombre FROM monitores WHERE id = ?');
        stmt.bind([req.params.id]);
        if (!stmt.step()) { stmt.free(); return res.status(404).json({ success: false, message: 'Monitor no encontrado' }); }
        const monitor = stmt.getAsObject();
        stmt.free();
        const hash = await bcrypt.hash(monitor.cedula, 10);
        db.run('UPDATE monitores SET password = ? WHERE id = ?', [hash, monitor.id]);
        saveDatabase();
        res.json({ success: true, message: `Contraseña de ${monitor.nombre} restablecida a su cédula` });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
});

// ===== RUTAS DE MONITORES =====
app.get('/api/monitores', (req, res) => {
    try {
        const stmt = db.prepare('SELECT * FROM monitores ORDER BY created_at DESC');
        const monitores = [];
        while (stmt.step()) { monitores.push(stmt.getAsObject()); }
        stmt.free();
        res.json(monitores);
    } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/monitores/:id', (req, res) => {
    try {
        const stmt = db.prepare('SELECT * FROM monitores WHERE id = ?');
        stmt.bind([req.params.id]);
        if (stmt.step()) { const monitor = stmt.getAsObject(); stmt.free(); res.json(monitor); }
        else { stmt.free(); res.status(404).json({ error: 'Monitor no encontrado' }); }
    } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post('/api/monitores', async (req, res) => {
    try {
        const { nombre, cedula, telefono, correo, horario, periodo, horas_requeridas } = req.body;
        const checkStmt = db.prepare('SELECT id FROM monitores WHERE cedula = ?');
        checkStmt.bind([cedula]);
        const exists = checkStmt.step();
        checkStmt.free();
        if (exists) { return res.status(400).json({ success: false, message: 'Ya existe un monitor registrado con esta cédula' }); }
        const periodoValue = periodo || '2026-1';
        const horasReq = horas_requeridas || 0;
        // Contraseña inicial = cédula hasheada
        const hash = await bcrypt.hash(cedula, 10);
        db.run('INSERT INTO monitores (nombre, cedula, telefono, correo, horario, periodo, horas_requeridas, horas_acumuladas, password, estado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [nombre, cedula, telefono, correo, horario, periodoValue, horasReq, 0, hash, 'Activo']);
        const lastId = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
        saveDatabase();
        res.json({ success: true, message: 'Monitor registrado correctamente', id: lastId });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.put('/api/monitores/:id', (req, res) => {
    try {
        const { nombre, cedula, telefono, correo, horario, estado, periodo, horas_requeridas, horas_acumuladas } = req.body;
        db.run('UPDATE monitores SET nombre = ?, cedula = ?, telefono = ?, correo = ?, horario = ?, estado = ?, periodo = ?, horas_requeridas = ?, horas_acumuladas = ? WHERE id = ?', [nombre, cedula, telefono, correo, horario, estado, periodo, horas_requeridas, horas_acumuladas, req.params.id]);
        saveDatabase();
        res.json({ success: true, message: 'Monitor actualizado correctamente' });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.delete('/api/monitores/:id', (req, res) => {
    try { db.run('DELETE FROM monitores WHERE id = ?', [req.params.id]); saveDatabase(); res.json({ success: true, message: 'Monitor eliminado correctamente' }); }
    catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.get('/api/estadisticas', (req, res) => {
    try {
        const totalResult = db.exec('SELECT COUNT(*) as count FROM monitores');
        const total = totalResult[0]?.values[0][0] || 0;
        const activosResult = db.exec("SELECT COUNT(*) as count FROM monitores WHERE estado = 'Activo'");
        const activos = activosResult[0]?.values[0][0] || 0;
        res.json({ total, activos, inactivos: total - activos });
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// ===== RUTAS DE ASISTENCIA =====
app.post('/api/asistencia/entrada', async (req, res) => {
    try {
        const { monitor_id } = req.body;
        const fecha = await getColombiaDate();
        const hora = await getColombiaTime();

        // Bloquear entrada duplicada: si ya hay una entrada sin salida hoy, rechazar
        const checkStmt = db.prepare('SELECT id FROM registros WHERE monitor_id = ? AND fecha = ? AND hora_salida IS NULL LIMIT 1');
        checkStmt.bind([monitor_id, fecha]);
        const yaActivo = checkStmt.step();
        checkStmt.free();
        if (yaActivo) {
            return res.status(400).json({ success: false, message: 'Ya tienes una entrada activa sin registrar salida' });
        }

        db.run('INSERT INTO registros (monitor_id, fecha, hora_entrada) VALUES (?, ?, ?)', [monitor_id, fecha, hora]);
        saveDatabase();
        res.json({ success: true, message: 'Entrada registrada a las ' + hora });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.post('/api/asistencia/salida', async (req, res) => {
    try {
        const { monitor_id } = req.body;
        const horaSalida = await getColombiaTime();
        const fechaSalida = await getColombiaDate();

        // Buscar la entrada abierta más reciente SIN restricción de fecha
        // para cubrir turnos que cruzan medianoche o fechas con desfase
        const checkStmt = db.prepare('SELECT id, hora_entrada, fecha FROM registros WHERE monitor_id = ? AND hora_salida IS NULL ORDER BY id DESC LIMIT 1');
        checkStmt.bind([monitor_id]);
        if (!checkStmt.step()) { checkStmt.free(); return res.status(400).json({ success: false, message: 'No tienes una entrada registrada activa' }); }
        const row = checkStmt.getAsObject();
        checkStmt.free();

        // Calcular horas trabajadas usando la fecha real del registro
        const entradaDt = new Date(`${row.fecha}T${row.hora_entrada}:00`);
        const salidaDt  = new Date(`${fechaSalida}T${horaSalida}:00`);
        let horasTrabajadas = (salidaDt - entradaDt) / 3600000; // ms → horas
        if (horasTrabajadas < 0) horasTrabajadas = 0;

        db.run('UPDATE registros SET hora_salida = ?, horas_trabajadas = ? WHERE id = ?', [horaSalida, horasTrabajadas, row.id]);
        const monitorStmt = db.prepare('SELECT horas_acumuladas FROM monitores WHERE id = ?');
        monitorStmt.bind([monitor_id]);
        if (monitorStmt.step()) {
            const monitorData = monitorStmt.getAsObject();
            const nuevasHoras = (monitorData.horas_acumuladas || 0) + horasTrabajadas;
            db.run('UPDATE monitores SET horas_acumuladas = ? WHERE id = ?', [nuevasHoras, monitor_id]);
        }
        monitorStmt.free();
        saveDatabase();
        res.json({ success: true, message: 'Salida registrada a las ' + horaSalida + '. Horas trabajadas: ' + horasTrabajadas.toFixed(2) });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Hora actual de Colombia
app.get('/api/hora-actual', async (req, res) => {
    try {
        const hora = await getColombiaTime();
        const fecha = await getColombiaDate();
        res.json({ hora, fecha });
    } catch(e) { res.status(500).json({ error: e.message }); }
});

// Cerrar/editar registro sin salida (admin)
app.post('/api/asistencia/cerrar-registro/:id', (req, res) => {
    try {
        const { hora_salida } = req.body;
        const stmt = db.prepare('SELECT * FROM registros WHERE id = ? AND hora_salida IS NULL');
        stmt.bind([req.params.id]);
        if (!stmt.step()) { stmt.free(); return res.status(404).json({ success: false, message: 'Registro no encontrado o ya tiene salida' }); }
        const row = stmt.getAsObject();
        stmt.free();

        const horaCierre = hora_salida || row.hora_entrada;
        const [h1, m1] = row.hora_entrada.split(':').map(Number);
        const [h2, m2] = horaCierre.split(':').map(Number);
        let horas = h2 - h1; let minutos = m2 - m1;
        if (minutos < 0) { horas -= 1; minutos += 60; }
        const horasTrabajadas = Math.max(0, horas + (minutos / 60));

        db.run('UPDATE registros SET hora_salida = ?, horas_trabajadas = ? WHERE id = ?', [horaCierre, horasTrabajadas, row.id]);
        if (horasTrabajadas > 0) {
            const mStmt = db.prepare('SELECT horas_acumuladas FROM monitores WHERE id = ?');
            mStmt.bind([row.monitor_id]);
            if (mStmt.step()) {
                const m = mStmt.getAsObject();
                db.run('UPDATE monitores SET horas_acumuladas = ? WHERE id = ?', [(m.horas_acumuladas || 0) + horasTrabajadas, row.monitor_id]);
            }
            mStmt.free();
        }
        saveDatabase();
        res.json({ success: true, message: `Registro cerrado. Horas: ${horasTrabajadas.toFixed(2)}` });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.get('/api/asistencia/hoy/:monitor_id', async (req, res) => {
    try {
        const { monitor_id } = req.params;
        const fecha = await getColombiaDate();
        const stmt = db.prepare('SELECT * FROM registros WHERE monitor_id = ? AND fecha = ? ORDER BY id DESC');
        stmt.bind([monitor_id, fecha]);
        const registros = []; while (stmt.step()) { registros.push(stmt.getAsObject()); }
        stmt.free();
        let totalHorasHoy = 0; registros.forEach(r => { totalHorasHoy += r.horas_trabajadas || 0; });
        res.json({ registros, totalHorasHoy });
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// Monitores con turno activo hoy
app.get('/api/asistencia/activos', async (req, res) => {
    try {
        // Busca cualquier entrada sin salida (sin filtro de fecha)
        // para que funcione aunque haya desfase de fecha en el servidor
        const sql = `
            SELECT m.id as monitor_id, m.nombre
            FROM registros r
            JOIN monitores m ON m.id = r.monitor_id
            WHERE r.hora_salida IS NULL
            GROUP BY m.id, m.nombre
            ORDER BY m.nombre ASC
        `;
        const stmt = db.prepare(sql);
        const activos = []; while (stmt.step()) { activos.push(stmt.getAsObject()); }
        stmt.free();
        res.json({ activos });
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// Agregar / restar horas extras manualmente a un monitor
app.post('/api/asistencia/agregar-horas', (req, res) => {
    try {
        if (!db) {
            return res.status(503).json({ success: false, message: 'Base de datos no inicializada' });
        }
        const { monitor_id, horas, concepto } = req.body;
        if (monitor_id == null || horas == null) {
            return res.status(400).json({ success: false, message: 'monitor_id y horas son requeridos' });
        }
        const horasNumber = parseFloat(horas);
        if (Number.isNaN(horasNumber)) {
            return res.status(400).json({ success: false, message: 'El valor de horas no es válido' });
        }

        const stmt = db.prepare('SELECT horas_acumuladas, nombre FROM monitores WHERE id = ?');
        stmt.bind([monitor_id]);
        if (!stmt.step()) {
            stmt.free();
            return res.status(404).json({ success: false, message: 'Monitor no encontrado' });
        }
        const row = stmt.getAsObject();
        stmt.free();

        const horasActuales = row.horas_acumuladas || 0;
        const nuevasHoras = horasActuales + horasNumber;
        db.run('UPDATE monitores SET horas_acumuladas = ? WHERE id = ?', [nuevasHoras, monitor_id]);
        // Registrar en historial de ajustes
        db.run('INSERT INTO ajustes_horas (monitor_id, horas, concepto) VALUES (?, ?, ?)', [monitor_id, horasNumber, concepto || null]);
        saveDatabase();

        const accion = horasNumber >= 0 ? 'agregadas' : 'restadas';
        const detalleConcepto = concepto ? ` Concepto: ${concepto}` : '';
        res.json({
            success: true,
            message: `Horas ${accion} correctamente para ${row.nombre || 'monitor'}.${detalleConcepto}`,
            horas_acumuladas: nuevasHoras
        });
    } catch (error) {
        console.error('Error en agregar-horas:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// Historial de ajustes manuales de horas (admin)
app.get('/api/asistencia/ajustes-horas', (req, res) => {
    try {
        const { monitor_id, tipo } = req.query;
        let sql = `SELECT a.*, m.nombre as monitor_nombre FROM ajustes_horas a JOIN monitores m ON m.id = a.monitor_id WHERE 1=1`;
        const params = [];
        if (monitor_id) { sql += ' AND a.monitor_id = ?'; params.push(monitor_id); }
        if (tipo === 'agregar') { sql += ' AND a.horas > 0'; }
        if (tipo === 'restar')  { sql += ' AND a.horas < 0'; }
        sql += ' ORDER BY a.created_at DESC';
        const stmt = db.prepare(sql);
        if (params.length) stmt.bind(params);
        const ajustes = [];
        while (stmt.step()) ajustes.push(stmt.getAsObject());
        stmt.free();
        res.json(ajustes);
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// Historial completo de asistencia (admin)
app.get('/api/asistencia/historial', (req, res) => {
    try {
        const { monitor_id, fecha_inicio, fecha_fin } = req.query;
        let sql = `
            SELECT r.*, m.nombre as monitor_nombre
            FROM registros r
            JOIN monitores m ON m.id = r.monitor_id
            WHERE 1=1
        `;
        const params = [];
        if (monitor_id) { sql += ' AND r.monitor_id = ?'; params.push(monitor_id); }
        if (fecha_inicio) { sql += ' AND r.fecha >= ?'; params.push(fecha_inicio); }
        if (fecha_fin)    { sql += ' AND r.fecha <= ?'; params.push(fecha_fin); }
        sql += ' ORDER BY r.fecha DESC, r.id DESC';
        const stmt = db.prepare(sql);
        if (params.length) stmt.bind(params);
        const registros = [];
        while (stmt.step()) registros.push(stmt.getAsObject());
        stmt.free();
        res.json(registros);
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// ===== RUTAS DE ESTUDIANTES =====
app.get('/api/estudiantes', (req, res) => {
    try {
        const stmt = db.prepare('SELECT * FROM estudiantes ORDER BY nombre_completo ASC');
        const estudiantes = []; while (stmt.step()) { estudiantes.push(stmt.getAsObject()); }
        stmt.free();
        res.json(estudiantes);
    } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post('/api/estudiantes', (req, res) => {
    try {
        const { documento, nombre_completo, programa_academico } = req.body;
        if (!documento || !nombre_completo || !programa_academico) {
            return res.status(400).json({ success: false, message: 'Faltan datos requeridos' });
        }
        const checkStmt = db.prepare('SELECT id FROM estudiantes WHERE documento = ?');
        checkStmt.bind([documento]);
        const exists = checkStmt.step();
        checkStmt.free();
        if (exists) { return res.status(400).json({ success: false, message: 'Ya existe un estudiante registrado con este documento' }); }
        db.run('INSERT INTO estudiantes (documento, nombre_completo, programa_academico) VALUES (?, ?, ?)', [documento, nombre_completo, programa_academico]);
        const lastId = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
        saveDatabase();
        res.json({ success: true, message: 'Estudiante registrado correctamente', id: lastId });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.delete('/api/estudiantes/:id', (req, res) => {
    try { db.run('DELETE FROM estudiantes WHERE id = ?', [req.params.id]); saveDatabase(); res.json({ success: true, message: 'Estudiante eliminado correctamente' }); }
    catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.put('/api/estudiantes/:id', (req, res) => {
    try {
        const { documento, nombre_completo, programa_academico } = req.body;
        if (!documento || !nombre_completo || !programa_academico) { return res.status(400).json({ success: false, message: 'Faltan datos requeridos' }); }
        db.run('UPDATE estudiantes SET documento = ?, nombre_completo = ?, programa_academico = ? WHERE id = ?', [documento, nombre_completo, programa_academico, req.params.id]);
        saveDatabase();
        res.json({ success: true, message: 'Estudiante actualizado correctamente' });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// ===== RUTAS DE INGRESOS A LABORATORIO =====
app.get('/api/estudiantes/buscar/:documento', (req, res) => {
    try {
        const stmt = db.prepare('SELECT * FROM estudiantes WHERE documento = ?');
        stmt.bind([req.params.documento]);
        if (stmt.step()) { const estudiante = stmt.getAsObject(); stmt.free(); res.json({ success: true, estudiante }); }
        else { stmt.free(); res.status(404).json({ success: false, message: 'Estudiante no encontrado' }); }
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.post('/api/ingresos-laboratorio', async (req, res) => {
    try {
        const { estudiante_id, monitor_id, documento, nombre_completo, programa_academico, sala, equipo, fecha, hora_ingreso, hora_salida } = req.body;
        if (!documento || !nombre_completo || !sala || !equipo) { return res.status(400).json({ success: false, message: 'Faltan datos requeridos' }); }

        // Aceptar fecha y hora_ingreso del CSV (historiales antiguos) o usar fecha/hora actual
        const fechaIngreso = fecha || await getColombiaDate();
        const horaIngreso = hora_ingreso || await getColombiaTime();

        // Validar equipo ocupado (solo si es para hoy y no tiene hora_salida ya definida)
        try {
            const fechaHoy = await getColombiaDate();
            if (fecha === fechaHoy && !hora_salida && equipo && equipo.toUpperCase() !== 'NO UTILIZA EQUIPO') {
                const checkStmt = db.prepare('SELECT id FROM ingresos_laboratorio WHERE fecha = ? AND sala = ? AND equipo = ? AND hora_salida IS NULL LIMIT 1');
                checkStmt.bind([fechaHoy, sala, equipo]);
                if (checkStmt.step()) { checkStmt.free(); return res.status(400).json({ success: false, message: 'El equipo seleccionado está ocupado actualmente' }); }
                checkStmt.free();
            }
        } catch (e) { console.error('Error validando equipo ocupado:', e.message); }

        db.run('INSERT INTO ingresos_laboratorio (estudiante_id, monitor_id, documento, nombre_completo, programa_academico, sala, equipo, fecha, hora_ingreso, hora_salida) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [estudiante_id || null, monitor_id || null, documento, nombre_completo, programa_academico, sala, equipo, fechaIngreso, horaIngreso, hora_salida || null]);
        const lastId = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
        saveDatabase();
        res.json({ success: true, message: 'Ingreso registrado correctamente', id: lastId });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Obtener ingresos (hoy por defecto, o por fecha) ordenados: sin salida primero
app.get('/api/ingresos-laboratorio', async (req, res) => {
    try {
        const fecha = req.query.fecha || await getColombiaDate();
        const stmt = db.prepare('SELECT * FROM ingresos_laboratorio WHERE fecha = ? ORDER BY (hora_salida IS NOT NULL), hora_ingreso DESC, id DESC');
        stmt.bind([fecha]);
        const ingresos = []; while (stmt.step()) { ingresos.push(stmt.getAsObject()); }
        stmt.free();
        res.json(ingresos);
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// Equipos ocupados hoy por laboratorio (sin salida)
app.get('/api/ingresos-laboratorio/ocupados', async (req, res) => {
    try {
        const sala = req.query.sala;
        if (!sala) { return res.status(400).json({ success: false, message: 'Parámetro sala requerido' }); }
        const fecha = await getColombiaDate();
        const stmt = db.prepare('SELECT DISTINCT equipo FROM ingresos_laboratorio WHERE fecha = ? AND sala = ? AND hora_salida IS NULL AND equipo IS NOT NULL AND TRIM(equipo) <> "" AND UPPER(equipo) <> "NO UTILIZA EQUIPO"');
        stmt.bind([fecha, sala]);
        const ocupados = []; while (stmt.step()) { const row = stmt.getAsObject(); if (row.equipo) ocupados.push(row.equipo); }
        stmt.free();
        res.json({ ocupados });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.put('/api/ingresos-laboratorio/:id/salida', async (req, res) => {
    try {
        const hora = await getColombiaTime();
        db.run('UPDATE ingresos_laboratorio SET hora_salida = ? WHERE id = ?', [hora, req.params.id]);
        saveDatabase();
        res.json({ success: true, message: 'Salida registrada a las ' + hora });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.put('/api/ingresos-laboratorio/:id/corregir-salida', (req, res) => {
    try {
        const { hora_salida } = req.body;
        if (!hora_salida) { return res.status(400).json({ success: false, message: 'Debe indicar la hora de salida' }); }
        db.run('UPDATE ingresos_laboratorio SET hora_salida = ? WHERE id = ?', [hora_salida, req.params.id]);
        saveDatabase();
        res.json({ success: true, message: 'Hora de salida corregida a ' + hora_salida });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Edición completa de un ingreso (admin)
app.put('/api/ingresos-laboratorio/:id/editar', (req, res) => {
    try {
        const { documento, nombre_completo, programa_academico, sala, equipo, fecha, hora_ingreso, hora_salida } = req.body;
        if (!documento || !nombre_completo || !sala || !equipo || !fecha || !hora_ingreso) {
            return res.status(400).json({ success: false, message: 'Faltan datos requeridos' });
        }
        db.run(
            'UPDATE ingresos_laboratorio SET documento=?, nombre_completo=?, programa_academico=?, sala=?, equipo=?, fecha=?, hora_ingreso=?, hora_salida=? WHERE id=?',
            [documento, nombre_completo, programa_academico, sala, equipo, fecha, hora_ingreso, hora_salida || null, req.params.id]
        );
        saveDatabase();
        res.json({ success: true, message: 'Ingreso actualizado correctamente' });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Eliminar un ingreso específico (debe estar DESPUÉS de /vaciar para no capturar "vaciar" como :id)
app.delete('/api/ingresos-laboratorio/:id', (req, res) => {
    try { db.run('DELETE FROM ingresos_laboratorio WHERE id = ?', [req.params.id]); saveDatabase(); res.json({ success: true, message: 'Ingreso eliminado correctamente' }); }
    catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Vaciar todo el historial (debe estar ANTES de /:id para que Express no capture "vaciar" como parámetro)
app.delete('/api/ingresos-laboratorio/vaciar', (req, res) => {
    try {
        db.run('DELETE FROM ingresos_laboratorio');
        saveDatabase();
        res.json({ success: true, message: 'Todo el historial de ingresos ha sido eliminado' });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Endpoint para obtener la hora y fecha actual de Colombia (para el frontend)
app.get('/api/hora-colombia', async (req, res) => {
    try {
        const horaColombia = await getColombiaDateTime();
        // Formatear correctamente la fecha en hora Colombia
        const year = horaColombia.getFullYear();
        const month = String(horaColombia.getMonth() + 1).padStart(2, '0');
        const day = String(horaColombia.getDate()).padStart(2, '0');
        const fechaColombia = `${year}-${month}-${day}`;
        const hora = String(horaColombia.getHours()).padStart(2, '0') + ':' + 
                      String(horaColombia.getMinutes()).padStart(2, '0');
        res.json({
            fecha: fechaColombia,
            hora: hora
        });
    } catch (error) { res.status(500).json({ error: error.message }); }
});

// ===== Gestión de casos especiales de horarios =====
// Ya NO se eliminan automáticamente - se muestran siempre en el frontend según las fechas ingresadas

// ===== RUTAS DE HORARIOS DE LABORATORIOS =====

// Helper: verifica si un horario nuevo se solapa con alguno existente
function verificarConflicto({ dia_semana, hora_inicio, hora_fin, laboratorio, caso_especial, fechas_especificas }, excludeId = null) {
    const stmt = db.prepare('SELECT * FROM horario_laboratorios WHERE dia_semana = ? AND laboratorio = ?');
    stmt.bind([dia_semana, laboratorio]);
    const existentes = [];
    while (stmt.step()) existentes.push(stmt.getAsObject());
    stmt.free();

    for (const h of existentes) {
        if (excludeId && String(h.id) === String(excludeId)) continue;
        // Verificar solapamiento de horas
        const seSolapa = !(h.hora_fin <= hora_inicio || h.hora_inicio >= hora_fin);
        if (!seSolapa) continue;

        // Ambos son caso especial → conflicto solo si comparten alguna fecha
        if (caso_especial && h.caso_especial) {
            let fechasExistente = [];
            try { fechasExistente = JSON.parse(h.fechas_especificas || '[]'); } catch(e) {}
            const fechasNuevas = Array.isArray(fechas_especificas) ? fechas_especificas : [];
            if (fechasExistente.some(f => fechasNuevas.includes(f))) return true;
            continue;
        }

        // Uno es caso especial y el otro no → pueden coexistir (fechas puntuales vs semestre)
        if (caso_especial || h.caso_especial) continue;

        // Ambos permanentes → conflicto
        return true;
    }
    return false;
}

app.get('/api/horario-laboratorios', (req, res) => {
    try {
        // Obtener fecha de hoy en Colombia
        const hoy = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' }));
        hoy.setHours(0, 0, 0, 0);
        const hoyStr = hoy.toISOString().split('T')[0];

        // DESHABILITADO: auto-eliminación de tarjetas con fechas pasadas
        // Las tarjetas ya no se eliminan ni modifican automáticamente.
        // Para reactivar, descomentar el bloque de abajo.
        /*
        const stmt0 = db.prepare('SELECT id, fechas_especificas FROM horario_laboratorios WHERE caso_especial = 1 AND fechas_especificas IS NOT NULL');
        const aLimpiar = [];
        while (stmt0.step()) { aLimpiar.push(stmt0.getAsObject()); }
        stmt0.free();

        let guardado = false;
        for (const h of aLimpiar) {
            let fechas = [];
            try { fechas = JSON.parse(h.fechas_especificas); } catch(e) { continue; }
            const fechasFuturas = fechas.filter(f => f >= hoyStr);
            if (fechasFuturas.length === 0) {
                db.run('DELETE FROM horario_laboratorios WHERE id = ?', [h.id]);
                guardado = true;
            } else if (fechasFuturas.length !== fechas.length) {
                const nuevaUltima = fechasFuturas[fechasFuturas.length - 1];
                db.run('UPDATE horario_laboratorios SET fechas_especificas = ?, fecha_fin = ? WHERE id = ?',
                    [JSON.stringify(fechasFuturas), nuevaUltima, h.id]);
                guardado = true;
            }
        }
        if (guardado) saveDatabase();
        */

        const stmt = db.prepare('SELECT * FROM horario_laboratorios ORDER BY dia_semana, hora_inicio');
        const horarios = [];
        while (stmt.step()) { horarios.push(stmt.getAsObject()); }
        stmt.free();
        res.json(horarios);
    } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post('/api/horario-laboratorios', (req, res) => {
    try {
        const { dia_semana, hora_inicio, hora_fin, laboratorio, docente, materia, programa_academico, caso_especial, fechas_especificas, fecha_fin } = req.body;
        if (!dia_semana || !hora_inicio || !hora_fin || !laboratorio || !docente || !materia || !programa_academico) {
            return res.status(400).json({ success: false, message: 'Faltan datos requeridos' });
        }
        const esEspecial = caso_especial ? 1 : 0;
        if (esEspecial) {
            if (!fechas_especificas && !fecha_fin) {
                return res.status(400).json({ success: false, message: 'Debe indicar las fechas específicas para caso especial' });
            }
        }

        // Validar conflicto en servidor
        const conflicto = verificarConflicto({ dia_semana, hora_inicio, hora_fin, laboratorio, caso_especial: esEspecial, fechas_especificas });
        if (conflicto) return res.status(409).json({ success: false, message: 'Ya existe un horario en este laboratorio y día que se superpone con el rango seleccionado.' });

        // Guardar fechas_especificas como JSON string
        let fechasJson = null;
        if (fechas_especificas && Array.isArray(fechas_especificas)) {
            fechasJson = JSON.stringify(fechas_especificas);
        }
        db.run('INSERT INTO horario_laboratorios (dia_semana, hora_inicio, hora_fin, laboratorio, docente, materia, programa_academico, caso_especial, fechas_especificas, fecha_inicio, fecha_fin) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            [dia_semana, hora_inicio, hora_fin, laboratorio, docente, materia, programa_academico, esEspecial, fechasJson, null, fecha_fin || null]);
        const lastId = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
        saveDatabase();
        res.json({ success: true, message: 'Horario registrado correctamente', id: lastId });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.delete('/api/horario-laboratorios/:id', (req, res) => {
    try {
        db.run('DELETE FROM horario_laboratorios WHERE id = ?', [req.params.id]);
        saveDatabase();
        res.json({ success: true, message: 'Horario eliminado correctamente' });
    }
    catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

app.put('/api/horario-laboratorios/:id', (req, res) => {
    try {
        const { dia_semana, hora_inicio, hora_fin, laboratorio, docente, materia, programa_academico, caso_especial, fechas_especificas, fecha_fin } = req.body;
        if (!dia_semana || !hora_inicio || !hora_fin || !laboratorio || !docente || !materia || !programa_academico) {
            return res.status(400).json({ success: false, message: 'Faltan datos requeridos' });
        }
        const esEspecial = caso_especial ? 1 : 0;
        if (esEspecial) {
            if (!fechas_especificas && !fecha_fin) {
                return res.status(400).json({ success: false, message: 'Debe indicar las fechas específicas para caso especial' });
            }
        }

        // Validar conflicto excluyendo el propio registro
        const conflicto = verificarConflicto({ dia_semana, hora_inicio, hora_fin, laboratorio, caso_especial: esEspecial, fechas_especificas }, req.params.id);
        if (conflicto) return res.status(409).json({ success: false, message: 'Ya existe un horario en este laboratorio y día que se superpone con el rango seleccionado.' });

        // Guardar fechas_especificas como JSON string
        let fechasJson = null;
        if (fechas_especificas && Array.isArray(fechas_especificas)) {
            fechasJson = JSON.stringify(fechas_especificas);
        }
        db.run('UPDATE horario_laboratorios SET dia_semana = ?, hora_inicio = ?, hora_fin = ?, laboratorio = ?, docente = ?, materia = ?, programa_academico = ?, caso_especial = ?, fechas_especificas = ?, fecha_inicio = ?, fecha_fin = ? WHERE id = ?',
            [dia_semana, hora_inicio, hora_fin, laboratorio, docente, materia, programa_academico, esEspecial, fechasJson, null, fecha_fin || null, req.params.id]);
        saveDatabase();
        res.json({ success: true, message: 'Horario actualizado correctamente' });
    } catch (error) { res.status(500).json({ success: false, message: error.message }); }
});

// Iniciar servidor
app.listen(PORT, async () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
    await initDatabase();
});
