// ===== Configuración =====
// API_URL se define en auth.js

// ===== Funciones de Datos =====
async function getMonitores() {
    try {
        const response = await fetch(API_URL + '/monitores');
        return await response.json();
    } catch (error) {
        console.error('Error fetching monitores:', error);
        return [];
    }
}

async function deleteMonitor(id) {
    try {
        const response = await fetch(API_URL + '/monitores/' + id, {
            method: 'DELETE'
        });
        const data = await response.json();
        
        if (data.success) {
            await renderTable();
            await updateStats();
        } else {
            alert(data.message);
        }
    } catch (error) {
        console.error('Error deleting monitor:', error);
        alert('Error al eliminar el monitor');
    }
}

async function getStats() {
    try {
        const response = await fetch(API_URL + '/estadisticas');
        return await response.json();
    } catch (error) {
        console.error('Error fetching stats:', error);
        return { total: 0, activos: 0, inactivos: 0 };
    }
}

function formatHoursHM(value) {
    const n = Number(value) || 0;
    const abs = Math.abs(n);
    let h = Math.floor(abs);
    let m = Math.round((abs - h) * 60);
    if (m === 60) { h += 1; m = 0; }
    const sign = n < 0 ? '-' : '';
    if (h === 0 && m === 0) return '0 m';
    if (h === 0) return `${sign}${m} m`;
    if (m === 0) return `${sign}${h} h`;
    return `${sign}${h} h ${m} m`;
}
// ===== Funciones de Asistencia =====
async function loadAttendanceSection() {
    const session = getSession();
    if (!session || session.rol !== 'monitor') return;
    
    const attendanceSection = document.getElementById('monitorAttendanceSection');
    if (!attendanceSection) return;
    
    // Mostrar sección de asistencia
    attendanceSection.style.display = 'block';
    
    // Actualizar info del monitor con datos frescos del backend
    try {
        const respUser = await fetch(API_URL + '/monitores/' + session.id);
        const user = await respUser.json();
        const horasReq = user.horas_requeridas || 0;
        const horasAcum = user.horas_acumuladas || 0;
        document.getElementById('monitorPeriodo').textContent = user.periodo || session.periodo || '2026-1';
        document.getElementById('horasAcumuladas').textContent = formatHoursHM(horasAcum) + ' / ' + horasReq + ' hrs';
        const porcentaje = horasReq ? Math.min((horasAcum / horasReq) * 100, 100) : 0;
        document.getElementById('horasProgress').style.width = porcentaje + '%';
    } catch (e) {
        // Si falla, usar valores de la sesión como respaldo
        const horasReq = session.horas_requeridas || 1;
        const horasAcum = session.horas_acumuladas || 0;
        document.getElementById('monitorPeriodo').textContent = session.periodo || '2026-1';
        document.getElementById('horasAcumuladas').textContent = formatHoursHM(horasAcum) + ' / ' + horasReq + ' hrs';
        const porcentaje = Math.min((horasAcum / horasReq) * 100, 100);
        document.getElementById('horasProgress').style.width = porcentaje + '%';
    }
    
    // Ocultar tabla de monitores para monitores
    const tableContainer = document.querySelector('.table-container');
    if (tableContainer) {
        tableContainer.style.display = 'none';
    }
    
    // Cargar estado de asistencia de hoy
    await checkTodayAttendance();
}

async function checkTodayAttendance() {
    const session = getSession();
    if (!session) return;
    
    try {
        const response = await fetch(API_URL + '/asistencia/hoy/' + session.id);
        const data = await response.json();
        
        const btnEntrada = document.getElementById('btnEntrada');
        const btnSalida = document.getElementById('btnSalida');
        const statusBanner = document.getElementById('attendanceStatusBanner');
        const statusText = statusBanner.querySelector('.status-text');
        const todayRecordsList = document.getElementById('todayRecordsList');
        
        const registros = data.registros || [];
        const totalHorasHoy = data.totalHorasHoy || 0;
        
        if (registros.length === 0) {
            // No hay registros para hoy
            btnEntrada.disabled = false;
            btnSalida.disabled = true;
            statusText.textContent = 'No has registrado entrada hoy';
            statusBanner.style.background = 'var(--bg-main)';
            statusText.style.color = 'var(--text-secondary)';
            
            todayRecordsList.innerHTML = '<p class="text-muted">Sin registros para hoy</p>';
        } else {
            // Hay registros para hoy
            const ultimoRegistro = registros[0];
            const tieneSalida = ultimoRegistro.hora_salida != null;
            
            if (!tieneSalida) {
                btnEntrada.disabled = true;
                btnSalida.disabled = false;
                statusText.textContent = '🟡 Turno activo - Registra salida al terminar';
                statusBanner.style.background = 'rgba(245, 158, 11, 0.1)';
                statusText.style.color = 'var(--warning)';
            } else {
                btnEntrada.disabled = false;
                btnSalida.disabled = true;
                statusText.textContent = '✅ Turno completado - Horas hoy: ' + formatHoursHM(totalHorasHoy);
                statusBanner.style.background = 'rgba(16, 185, 129, 0.1)';
                statusText.style.color = 'var(--success)';
            }

            // Mostrar todos los registros del día en formato de lista moderna
            let htmlRegistros = '';
            registros.forEach((reg, index) => {
                const horas = reg.horas_trabajadas ? formatHoursHM(reg.horas_trabajadas) : 'En curso...';
                htmlRegistros += `
                    <div class="log-item">
                        <div style="display: flex; flex-direction: column;">
                            <span class="log-time">${reg.hora_entrada} - ${reg.hora_salida || '...'}</span>
                            <span style="font-size: 0.75rem; color: var(--text-secondary);">Turno #${registros.length - index}</span>
                        </div>
                        <span class="log-duration">${horas}</span>
                    </div>
                `;
            });
            
            if (totalHorasHoy > 0) {
                htmlRegistros += `
                    <div class="log-item" style="border-top: 2px solid var(--border); margin-top: 10px; padding-top: 15px;">
                        <span style="font-weight: 700;">Total del día</span>
                        <span style="font-weight: 700; color: var(--primary);">${formatHoursHM(totalHorasHoy)}</span>
                    </div>
                `;
            }
            
            todayRecordsList.innerHTML = htmlRegistros;
        }
    } catch (error) {
        console.error('Error checking attendance:', error);
    }
}

async function registrarEntrada() {
    const session = getSession();
    if (!session) return;

    const btn = document.getElementById('btnEntrada');
    if (btn) btn.disabled = true;

    try {
        const response = await fetch(API_URL + '/asistencia/entrada', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ monitor_id: session.id })
        });
        
        const data = await response.json();
        
        if (data.success) {
            alert(data.message);
            await checkTodayAttendance();
            await updateStats();
        } else {
            alert(data.message);
            if (btn) btn.disabled = false;
        }
    } catch (error) {
        console.error('Error registering entry:', error);
        alert('Error al registrar entrada');
        if (btn) btn.disabled = false;
    }
}

async function registrarSalida() {
    const session = getSession();
    if (!session) return;

    const btn = document.getElementById('btnSalida');
    if (btn) btn.disabled = true;

    try {
        const response = await fetch(API_URL + '/asistencia/salida', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ monitor_id: session.id })
        });
        
        const data = await response.json();
        
        if (data.success) {
            alert(data.message);
            await checkTodayAttendance();
            await updateStats();
            
            const userResponse = await fetch(API_URL + '/monitores/' + session.id);
            const userData = await userResponse.json();
            if (userData) {
                session.horas_acumuladas = userData.horas_acumuladas;
                localStorage.setItem('userSession', JSON.stringify(session));
                document.getElementById('horasAcumuladas').textContent = formatHoursHM(userData.horas_acumuladas);
                const horasReq = userData.horas_requeridas || 1;
                const horasAcum = userData.horas_acumuladas || 0;
                const porcentaje = Math.min((horasAcum / horasReq) * 100, 100);
                document.getElementById('horasProgress').style.width = porcentaje + '%';
            }
        } else {
            alert(data.message);
            if (btn) btn.disabled = false;
        }
    } catch (error) {
        console.error('Error registering exit:', error);
        alert('Error al registrar salida');
        if (btn) btn.disabled = false;
    }
}

// ===== Renderizado =====
async function renderTable() {
    const tbody = document.getElementById('monitoresTableBody');
    if (!tbody) return;

    const monitores = await getMonitores();
    const session = getSession();
    const esAdmin = session && session.rol === 'admin';
    
    // Filtrado por rol (admin ve todos, monitor solo se ve a sí mismo)
    let monitoresFiltrados = monitores;
    if (!esAdmin && session) {
        monitoresFiltrados = monitores.filter(m => m.id === session.id);
    }
    
    if (monitoresFiltrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 40px; color: var(--text-secondary);">No hay monitores registrados.</td></tr>';
        return;
    }

    // Obtener set de monitores activos hoy para marcar estado en UI
    let activosIds = new Set();
    try {
        const resp2 = await fetch(API_URL + '/asistencia/activos');
        const data2 = await resp2.json();
        (data2.activos || []).forEach(a => activosIds.add(a.monitor_id));
    } catch (e) {
        console.error('Error obteniendo activos para estado:', e);
    }

    tbody.innerHTML = monitoresFiltrados.map(monitor => {
        const puedeEliminar = esAdmin;
        const puedeEditar = esAdmin;
        const horasAcumuladas = monitor.horas_acumuladas || 0;
        const horasRequeridas = monitor.horas_requeridas || 0;
        const estaActivo = activosIds.has(monitor.id);
        const estadoTexto = estaActivo ? 'Activo' : 'Inactivo';
        const estadoClase = estaActivo ? 'status-active' : 'status-inactive';
        
        let acciones = '';
        // Botón Ver Detalle (Siempre disponible para Admin o el propio monitor)
        acciones += '<button class="action-btn" style="background:#e0f2fe;color:#0369a1;" onclick="abrirModalDetalle(' + monitor.id + ')" title="Ver Detalle">👁️ Ver</button>';
        
        if (puedeEditar) {
            acciones += ' <button class="action-btn btn-edit" onclick="abrirModalEdit(' + monitor.id + ')" title="Editar">✏️ Editar</button>';
        }
        if (puedeEliminar) {
            acciones += ' <button class="action-btn btn-delete" onclick="deleteMonitor(' + monitor.id + ')" title="Eliminar">🗑️ Eliminar</button>';
        }
        if (esAdmin) {
            acciones += ' <button class="action-btn" style="background:#fef3c7;color:#92400e;" onclick="resetPasswordMonitor(' + monitor.id + ',\'' + monitor.nombre.replace(/'/g,"\\'") + '\')" title="Restablecer contraseña">🔑 Reset</button>';
        }
        
        return '<tr>' +
            '<td>' + monitor.nombre + '</td>' +
            '<td class="hide-mobile">' + monitor.cedula + '</td>' +
            '<td class="hide-mobile">' + formatHoursHM(horasAcumuladas) + ' / ' + horasRequeridas + ' hrs</td>' +
            '<td><span class="status-badge ' + estadoClase + '">' + estadoTexto + '</span></td>' +
            '<td style="display: flex; gap: 5px; flex-wrap: wrap;">' + (acciones || '-') + '</td>' +
        '</tr>';
    }).join('');
}

async function abrirModalDetalle(id) {
    const modal = document.getElementById('modalDetalleMonitor');
    const content = document.getElementById('detalleMonitorContent');
    if (!modal || !content) return;

    try {
        const response = await fetch(API_URL + '/monitores/' + id);
        const monitor = await response.json();

        // Obtener estado de actividad
        const resp2 = await fetch(API_URL + '/asistencia/activos');
        const data2 = await resp2.json();
        const estaActivo = (data2.activos || []).some(a => a.monitor_id === id);
        const estadoTexto = estaActivo ? 'Activo' : 'Inactivo';
        const estadoClase = estaActivo ? 'status-active' : 'status-inactive';

        content.innerHTML = `
            <div style="display: grid; gap: 20px;">
                <div style="display: flex; flex-direction: column; gap: 5px;">
                    <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Nombre Completo</span>
                    <span style="font-size: 1.1rem; font-weight: 600;">${monitor.nombre}</span>
                </div>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                    <div style="display: flex; flex-direction: column; gap: 5px;">
                        <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Cédula</span>
                        <span>${monitor.cedula}</span>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 5px;">
                        <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Estado Actual</span>
                        <span><span class="status-badge ${estadoClase}">${estadoTexto}</span></span>
                    </div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                    <div style="display: flex; flex-direction: column; gap: 5px;">
                        <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Teléfono</span>
                        <span>${monitor.telefono || 'No registrado'}</span>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 5px;">
                        <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Correo</span>
                        <span style="word-break: break-all;">${monitor.correo || 'No registrado'}</span>
                    </div>
                </div>

                <div style="display: flex; flex-direction: column; gap: 5px;">
                    <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Horario</span>
                    <span>${monitor.horario || 'No asignado'}</span>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px;">
                    <div style="display: flex; flex-direction: column; gap: 5px;">
                        <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Período</span>
                        <span>${monitor.periodo || '2026-1'}</span>
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 5px;">
                        <span style="font-size: 0.85rem; color: var(--text-secondary); font-weight: 600; text-transform: uppercase;">Horas Totales</span>
                        <span style="font-weight: 600; color: var(--primary);">${formatHoursHM(monitor.horas_acumuladas)} / ${monitor.horas_requeridas} hrs</span>
                    </div>
                </div>
            </div>
        `;

        modal.style.display = 'flex';
    } catch (error) {
        console.error('Error al cargar detalle:', error);
        alert('No se pudo cargar el detalle del monitor');
    }
}

function cerrarModalDetalle() {
    const modal = document.getElementById('modalDetalleMonitor');
    if (modal) modal.style.display = 'none';
}

async function updateStats() {
    const stats = await getStats();
    
    const totalEl = document.getElementById('totalMonitores');
    const activosEl = document.getElementById('monitoresActivos');
    const inactivosEl = document.getElementById('monitoresInactivos');
    const labelActivosEl = document.getElementById('labelMonitoresActivos');
    const activosNombresEl = document.getElementById('activosNombres');

    if (totalEl) totalEl.textContent = stats.total;
    if (inactivosEl) inactivosEl.textContent = stats.inactivos;

    // Cargar monitores activos actuales (turnos en curso)
    try {
        const resp = await fetch(API_URL + '/asistencia/activos');
        const data = await resp.json();
        const activos = data.activos || [];
        const session = getSession();
        const esAdmin = session && session.rol === 'admin';
        if (activosEl) activosEl.textContent = activos.length;
        if (labelActivosEl) labelActivosEl.textContent = activos.length === 1 ? 'Monitor Activo' : 'Monitores Activos';
        if (activosNombresEl) {
            if (activos.length > 0) {
                if (esAdmin) {
                    activosNombresEl.innerHTML = activos.map(a => {
                        const safeName = (a.nombre || '').replace(/'/g, "\\'");
                        return `<div style="display:flex; align-items:center; gap:6px;">• ${a.nombre} <button class="action-btn btn-delete" style="padding:4px 8px;font-size:0.75rem;" onclick="registrarSalidaAdmin(${a.monitor_id}, '${safeName}')">Registrar Salida</button></div>`;
                    }).join('');
                } else {
                    activosNombresEl.innerHTML = activos.map(a => `<div>• ${a.nombre}</div>`).join('');
                }
            } else {
                activosNombresEl.innerHTML = '';
            }
        }
    } catch (e) {
        console.error('Error cargando activos:', e);
        if (activosEl) activosEl.textContent = 0;
        if (labelActivosEl) labelActivosEl.textContent = 'Monitores Activos';
        if (activosNombresEl) activosNombresEl.innerHTML = '';
    }
}

async function registrarSalidaAdmin(monitorId, nombre) {
    const session = getSession();
    if (!session || session.rol !== 'admin') return;
    if (!confirm(`¿Registrar salida para ${nombre}?`)) return;
    try {
        const response = await fetch(API_URL + '/asistencia/salida', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ monitor_id: monitorId })
        });
        const data = await response.json();
        if (data.success) {
            alert(data.message);
            await updateStats();
        } else {
            alert(data.message || 'No fue posible registrar la salida');
        }
    } catch (error) {
        console.error('Error admin registrar salida:', error);
        alert('Error al registrar salida');
    }
}

function setupDashboardSections() {
    const session = getSession();
    const esAdmin = session && session.rol === 'admin';
    const esMonitor = session && session.rol === 'monitor';
    
    // Ocultar estadísticas para monitores
    const statsSection = document.getElementById('statsSection');
    if (statsSection && esMonitor) {
        statsSection.style.display = 'none';
    }
    
    // Configurar secciones de administrador
    const adminHorasRow = document.getElementById('adminHorasRow');
    if (adminHorasRow) {
        adminHorasRow.style.display = esAdmin ? 'block' : 'none';
        if (esAdmin) cargarMonitoresSelects();
    }

    const adminHistorial = document.getElementById('adminHistorialAsistencia');
    if (adminHistorial) {
        adminHistorial.style.display = esAdmin ? 'block' : 'none';
    }

    const adminCambiarPassword = document.getElementById('adminCambiarPassword');
    if (adminCambiarPassword) {
        adminCambiarPassword.style.display = esAdmin ? 'block' : 'none';
    }
}

// Cargar monitores en los selects de agregar/restar horas
async function cargarMonitoresSelects() {
    const selectAgregar = document.getElementById('agregarHorasMonitorSelect');
    const selectRestar = document.getElementById('restarHorasMonitorSelect');
    if (!selectAgregar && !selectRestar) return;
    
    try {
        const response = await fetch(API_URL + '/monitores');
        const monitores = await response.json();
        
        const options = '<option value="">-- Seleccionar Monitor --</option>' + 
            monitores.map(m => `<option value="${m.id}">${m.nombre} - ${m.cedula} (${formatHoursHM(m.horas_acumuladas)})</option>`).join('');
        
        if (selectAgregar) selectAgregar.innerHTML = options;
        if (selectRestar) selectRestar.innerHTML = options;
    } catch (error) {
        console.error('Error cargando monitores para selects:', error);
    }
}

// Agregar horas (Ajuste manual)
async function agregarHoras(event) {
    event.preventDefault();
    
    const monitor_id = document.getElementById('agregarHorasMonitorSelect').value;
    const horas = parseFloat(document.getElementById('agregarHorasCantidad').value);
    const concepto = document.getElementById('agregarHorasMotivo').value;
    const mensajeDiv = document.getElementById('mensajeAgregarHoras');

    if (!monitor_id || isNaN(horas) || horas <= 0 || !concepto) {
        mensajeDiv.innerHTML = '<p style="color: var(--danger); font-weight:600;">⚠️ Por favor complete todos los campos con valores válidos</p>';
        return;
    }

    try {
        const response = await fetch(API_URL + '/asistencia/agregar-horas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                monitor_id: parseInt(monitor_id, 10),
                horas: horas,
                concepto: concepto
            })
        });
        
        const data = await response.json();
        if (data.success) {
            mensajeDiv.innerHTML = `<p style="color: var(--success); font-weight:600;">✅ ${data.message}</p>`;
            document.getElementById('formAgregarHoras').reset();
            cargarMonitoresSelects();
            renderTable();
            updateStats();
            setTimeout(() => mensajeDiv.innerHTML = '', 3000);
        } else {
            mensajeDiv.innerHTML = `<p style="color: var(--danger); font-weight:600;">❌ ${data.message}</p>`;
        }
    } catch (error) {
        console.error('Error agregando horas:', error);
        mensajeDiv.innerHTML = '<p style="color: var(--danger); font-weight:600;">❌ Error de conexión al servidor</p>';
    }
}

// Restar horas (Ajuste manual)
async function restarHoras(event) {
    event.preventDefault();

    const monitor_id = document.getElementById('restarHorasMonitorSelect').value;
    const horas = parseFloat(document.getElementById('restarHorasCantidad').value);
    const concepto = document.getElementById('restarHorasMotivo').value;
    const mensajeDiv = document.getElementById('mensajeRestarHoras');

    if (!monitor_id || isNaN(horas) || horas <= 0 || !concepto) {
        mensajeDiv.innerHTML = '<p style="color: var(--danger); font-weight:600;">⚠️ Por favor complete todos los campos con valores válidos</p>';
        return;
    }

    try {
        const response = await fetch(API_URL + '/asistencia/agregar-horas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                monitor_id: parseInt(monitor_id, 10),
                horas: -horas,
                concepto: concepto
            })
        });
        
        const data = await response.json();
        if (data.success) {
            mensajeDiv.innerHTML = `<p style="color: var(--success); font-weight:600;">✅ Horas restadas correctamente</p>`;
            document.getElementById('formRestarHoras').reset();
            cargarMonitoresSelects();
            renderTable();
            updateStats();
            setTimeout(() => mensajeDiv.innerHTML = '', 3000);
        } else {
            mensajeDiv.innerHTML = `<p style="color: var(--danger); font-weight:600;">❌ ${data.message}</p>`;
        }
    } catch (error) {
        console.error('Error restando horas:', error);
        mensajeDiv.innerHTML = '<p style="color: var(--danger); font-weight:600;">❌ Error de conexión al servidor</p>';
    }
}

// ===== Inicialización =====
document.addEventListener('DOMContentLoaded', function() {
    requireAuth();
    
    // Actualizar título con nombre del usuario
    const session = getSession();
    if (session) {
        const welcomeTitle = document.getElementById('welcomeTitle');
        if (welcomeTitle) {
            let nombreUsuario = 'Usuario';
            
            if (session.rol === 'admin') {
                // Para administrador, usar el username (ej: "admin")
                nombreUsuario = session.username || 'Administrador';
            } else {
                // Para monitor, usar el nombre completo
                nombreUsuario = session.nombre || session.username || 'Usuario';
            }
            
            welcomeTitle.textContent = nombreUsuario;
        }
    }
    
    renderTable();
    updateStats();
    setupDashboardSections();
    loadAttendanceSection();

    // Menú móvil — manejado por toggleSidebar() en auth.js
});


// ===== FUNCIONES DE EDICI�N DE MONITOR =====
let monitorIdEnEdicion = null;

async function abrirModalEdit(monitorId) {
    const session = getSession();
    if (!session || session.rol !== 'admin') {
        alert('Solo los administradores pueden editar monitores');
        return;
    }

    try {
        const response = await fetch(API_URL + '/monitores/' + monitorId);
        const monitor = await response.json();

        monitorIdEnEdicion = monitorId;
        document.getElementById('editMonitorNombre').value = monitor.nombre || '';
        document.getElementById('editMonitorCedula').value = monitor.cedula || '';
        document.getElementById('editMonitorTelefono').value = monitor.telefono || '';
        document.getElementById('editMonitorCorreo').value = monitor.correo || '';
        document.getElementById('editMonitorHorario').value = monitor.horario || '';
        document.getElementById('editMonitorPeriodo').value = monitor.periodo || '2026-1';
        document.getElementById('editMonitorHorasRequeridas').value = monitor.horas_requeridas || 0;
        document.getElementById('editMonitorHorasAcumuladas').value = monitor.horas_acumuladas || 0;
        document.getElementById('editMonitorEstado').value = monitor.estado || 'Activo';

        document.getElementById('editErrorMessage').innerHTML = '';
        document.getElementById('editErrorMessage').classList.add('hidden');

        document.getElementById('modalEditMonitor').style.display = 'flex';
    } catch (error) {
        console.error('Error cargando datos del monitor:', error);
        alert('Error al cargar los datos del monitor');
    }
}

function cerrarModalEdit() {
    document.getElementById('modalEditMonitor').style.display = 'none';
    monitorIdEnEdicion = null;
}

async function guardarCambiosMonitor(event) {
    event.preventDefault();

    if (!monitorIdEnEdicion) {
        alert('Error: No se especific� el monitor a editar');
        return;
    }

    const nombre = document.getElementById('editMonitorNombre').value;
    const cedula = document.getElementById('editMonitorCedula').value;
    const telefono = document.getElementById('editMonitorTelefono').value;
    const correo = document.getElementById('editMonitorCorreo').value;
    const horario = document.getElementById('editMonitorHorario').value;
    const periodo = document.getElementById('editMonitorPeriodo').value;
    const horas_requeridas = parseFloat(document.getElementById('editMonitorHorasRequeridas').value);
    const horas_acumuladas = parseFloat(document.getElementById('editMonitorHorasAcumuladas').value);
    const estado = document.getElementById('editMonitorEstado').value;
    const errorDiv = document.getElementById('editErrorMessage');

    if (!nombre || !cedula || !telefono || !correo || !horario || !estado) {
        errorDiv.innerHTML = 'Por favor complete todos los campos requeridos';
        errorDiv.classList.remove('hidden');
        return;
    }

    try {
        const response = await fetch(API_URL + '/monitores/' + monitorIdEnEdicion, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                nombre,
                cedula,
                telefono,
                correo,
                horario,
                periodo,
                horas_requeridas,
                horas_acumuladas,
                estado
            })
        });

        const data = await response.json();

        if (data.success) {
            alert('Monitor actualizado correctamente');
            cerrarModalEdit();
            await renderTable();
            await updateStats();
        } else {
            errorDiv.innerHTML = data.message || 'Error al actualizar el monitor';
            errorDiv.classList.remove('hidden');
        }
    } catch (error) {
        console.error('Error actualizando monitor:', error);
        errorDiv.innerHTML = 'Error al actualizar el monitor: ' + error.message;
        errorDiv.classList.remove('hidden');
    }
}

document.addEventListener('click', function(event) {
    const modal = document.getElementById('modalEditMonitor');
    if (modal && event.target === modal) {
        cerrarModalEdit();
    }
});

// ===== CAMBIAR CONTRASEÑA ADMIN =====
function togglePwd(id, btn) {
    const input = document.getElementById(id);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? '🙈' : '👁';
}

function toggleFormCambiarPassword() {
    const body = document.getElementById('formBodyCambiarPassword');
    const arrow = document.getElementById('toggleArrowCambiarPassword');
    if (!body || !arrow) return;
    body.classList.toggle('hidden');
    arrow.classList.toggle('collapsed');
    arrow.classList.toggle('expanded');

    if (!body.classList.contains('hidden')) {
        cargarUsuariosPasswordSelect();
    }
}

async function cargarUsuariosPasswordSelect() {
    const select = document.getElementById('adminPasswordUsuarioSelect');
    if (!select) return;
    try {
        const response = await fetch(API_URL + '/usuarios-todos');
        const usuarios = await response.json();
        select.innerHTML = '<option value="">-- Seleccionar --</option>';
        usuarios.forEach(u => {
            const option = document.createElement('option');
            option.value = JSON.stringify({ username: u.username, rol: u.rol });
            option.textContent = `${u.nombre} (${u.rol === 'admin' ? 'Administrador' : 'Monitor'})`;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Error cargando usuarios:', error);
    }
}

function onUsuarioPasswordSelectChange() {
    const val = document.getElementById('adminPasswordUsuarioSelect').value;
    const currentPwdGroup = document.getElementById('adminPasswordActualGroup');
    const currentPwdInput = document.getElementById('adminPasswordActual');
    if (!val) {
        currentPwdGroup.style.display = 'none';
        if (currentPwdInput) currentPwdInput.required = false;
        return;
    }
    const destino = JSON.parse(val);
    if (destino.rol === 'admin') {
        currentPwdGroup.style.display = 'block';
        if (currentPwdInput) currentPwdInput.required = true;
    } else {
        currentPwdGroup.style.display = 'none';
        if (currentPwdInput) {
            currentPwdInput.required = false;
            currentPwdInput.value = '';
        }
    }
}

async function cambiarPasswordAdmin(event) {
    event.preventDefault();
    const usuarioSelectVal = document.getElementById('adminPasswordUsuarioSelect').value;
    const nueva = document.getElementById('adminPasswordNueva').value;
    const confirmar = document.getElementById('adminPasswordConfirmar').value;
    const msg = document.getElementById('mensajeCambiarPassword');

    if (!usuarioSelectVal) {
        msg.innerHTML = '<p style="color:red;">Por favor seleccione un usuario</p>';
        return;
    }

    const destino = JSON.parse(usuarioSelectVal);

    if (nueva !== confirmar) {
        msg.innerHTML = '<p style="color:red;">Las contraseñas no coinciden</p>';
        return;
    }
    if (nueva.length < 4) {
        msg.innerHTML = '<p style="color:red;">La contraseña debe tener al menos 4 caracteres</p>';
        return;
    }
    
    const payload = { 
        targetUsername: destino.username, 
        targetRol: destino.rol, 
        nuevaPassword: nueva 
    };
    
    // Si queremos cambiar la contraseña del admin, necesitamos validar con la actual
    if (destino.rol === 'admin') {
        const session = getSession();
        payload.adminUsername = session.username || session.user;
        payload.adminPassword = document.getElementById('adminPasswordActual').value;
    }

    try {
        const res = await fetch(API_URL + '/admin/cambiar-password-usuario', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            msg.innerHTML = `<p style="color:green;">✅ ${data.message}</p>`;
            document.getElementById('formCambiarPasswordAdmin').reset();
        } else {
            msg.innerHTML = `<p style="color:red;">${data.message}</p>`;
        }
    } catch (e) {
        console.error(e);
        msg.innerHTML = '<p style="color:red;">Error al cambiar contraseña</p>';
    }
}

// ===== RESET CONTRASEÑA MONITOR =====
async function resetPasswordMonitor(monitorId, nombre) {
    if (!confirm(`¿Restablecer la contraseña de ${nombre} a su número de cédula?`)) return;
    try {
        const res = await fetch(API_URL + '/reset-password-monitor/' + monitorId, { method: 'POST' });
        const data = await res.json();
        if (data.success) {
            alert('✅ ' + data.message);
        } else {
            alert('Error: ' + data.message);
        }
    } catch (e) {
        alert('Error al restablecer contraseña');
    }
}
