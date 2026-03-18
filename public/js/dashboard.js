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
        document.getElementById('horasAcumuladas').textContent = formatHoursHM(horasAcum);
        document.getElementById('horasRequeridas').textContent = horasReq || 0;
        const porcentaje = horasReq ? Math.min((horasAcum / horasReq) * 100, 100) : 0;
        document.getElementById('horasProgress').style.width = porcentaje + '%';
    } catch (e) {
        // Si falla, usar valores de la sesión como respaldo
        document.getElementById('monitorPeriodo').textContent = session.periodo || '2026-1';
        document.getElementById('horasAcumuladas').textContent = formatHoursHM(session.horas_acumuladas);
        document.getElementById('horasRequeridas').textContent = session.horas_requeridas || 0;
        const horasReq = session.horas_requeridas || 1;
        const horasAcum = session.horas_acumuladas || 0;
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
        const statusText = document.querySelector('.status-text');
        const todayInfo = document.getElementById('todayInfo');
        
        const registros = data.registros || [];
        const totalHorasHoy = data.totalHorasHoy || 0;
        
        if (registros.length === 0) {
            // No hay registros para hoy
            btnEntrada.disabled = false;
            btnSalida.disabled = true;
            btnEntrada.textContent = '📝 Registrar Entrada';
            btnSalida.textContent = '🚪 Registrar Salida';
            statusText.textContent = 'No has registrado entrada hoy';
            statusText.style.color = 'var(--text-secondary)';
            
            todayInfo.innerHTML = '<p>Sin registros para hoy</p>';
        } else {
            // Hay registros para hoy
            // Buscar el último registro (más reciente)
            const ultimoRegistro = registros[0];
            
            // Verificar si el último registro tiene salida
            const tieneSalida = ultimoRegistro.hora_salida != null;
            
            if (!tieneSalida) {
                // Hay una entrada sin salida - puede registrar salida
                btnEntrada.disabled = false; // Puede registrar otra entrada
                btnSalida.disabled = false;
                btnEntrada.textContent = '📝 Registrar Entrada';
                btnSalida.textContent = '🚪 Registrar Salida';
                statusText.textContent = '🟡 Turno activo - Registra salida cuando termines';
                statusText.style.color = 'orange';
                
                todayInfo.innerHTML = `
                    <p><strong>Entrada:</strong> ${ultimoRegistro.hora_entrada}</p>
                    <p><strong>Estado:</strong> En turno...</p>
                `;
            } else {
                // El último registro tiene salida - puede registrar nueva entrada
                btnEntrada.disabled = false;
                btnSalida.disabled = true;
                btnEntrada.textContent = '📝 Registrar Entrada';
                btnSalida.textContent = '🚪 Registrar Salida';
                statusText.textContent = '✅ Turno completado - Horas hoy: ' + formatHoursHM(totalHorasHoy);
                statusText.style.color = 'green';
                
                // Mostrar todos los registros del día
                let htmlRegistros = '<div style="margin-top: 10px;"><strong>Registros de hoy:</strong></div>';
                registros.forEach((reg, index) => {
                    const horas = reg.horas_trabajadas ? formatHoursHM(reg.horas_trabajadas) : '-';
                    htmlRegistros += `
                        <div style="font-size: 0.9em; padding: 5px 0; border-bottom: 1px solid #eee;">
                            #${index + 1}: Entrada ${reg.hora_entrada} - Salida: ${reg.hora_salida || 'En curso'} | ${horas}
                        </div>
                    `;
                });
                htmlRegistros += `<div style="margin-top: 10px; font-weight: bold;">Total hoy: ${formatHoursHM(totalHorasHoy)}</div>`;
                
                todayInfo.innerHTML = htmlRegistros;
            }
        }
    } catch (error) {
        console.error('Error checking attendance:', error);
    }
}

async function registrarEntrada() {
    const session = getSession();
    if (!session) return;
    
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
            await updateStats(); // actualizar activos
        } else {
            alert(data.message);
        }
    } catch (error) {
        console.error('Error registering entry:', error);
        alert('Error al registrar entrada');
    }
}

async function registrarSalida() {
    const session = getSession();
    if (!session) return;
    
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
            await updateStats(); // actualizar activos
            
            // Recargar datos del usuario para actualizar horas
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
        }
    } catch (error) {
        console.error('Error registering exit:', error);
        alert('Error al registrar salida');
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
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 40px; color: var(--text-secondary);">No hay monitores registrados.</td></tr>';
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
        if (puedeEditar) {
            acciones += '<button class="action-btn btn-edit" onclick="abrirModalEdit(' + monitor.id + ')" title="Editar">✏️ Editar</button>';
        }
        if (puedeEliminar) {
            acciones += ' <button class="action-btn btn-delete" onclick="deleteMonitor(' + monitor.id + ')" title="Eliminar">🗑️ Eliminar</button>';
        }
        
        return '<tr>' +
            '<td>' + monitor.nombre + '</td>' +
            '<td>' + monitor.cedula + '</td>' +
            '<td>' + monitor.telefono + '</td>' +
            '<td>' + monitor.correo + '</td>' +
            '<td>' + monitor.horario + '</td>' +
            '<td>' + (monitor.periodo || '2026-1') + '</td>' +
            '<td>' + formatHoursHM(horasAcumuladas) + ' / ' + horasRequeridas + ' hrs</td>' +
            '<td><span class="status-badge ' + estadoClase + '">' + estadoTexto + '</span></td>' +
            '<td style="display: flex; gap: 5px;">' + (acciones || '-') + '</td>' +
        '</tr>';
    }).join('');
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
    if (adminHorasRow) adminHorasRow.style.display = esAdmin ? 'flex' : 'none';

    const adminHorasExtras = document.getElementById('adminHorasExtras');
    if (adminHorasExtras && esAdmin) cargarMonitoresSelect();

    const adminRestarHoras = document.getElementById('adminRestarHoras');
    if (adminRestarHoras && esAdmin) cargarMonitoresSelectRestar();

    const adminHistorial = document.getElementById('adminHistorialAsistencia');
    if (adminHistorial) {
        adminHistorial.style.display = esAdmin ? 'block' : 'none';
    }
}

// Cargar monitores en el select para agregar horas extras
async function cargarMonitoresSelect() {
    const select = document.getElementById('selectMonitor');
    if (!select) return;
    
    try {
        const response = await fetch(API_URL + '/monitores');
        const monitores = await response.json();
        
        // Limpiar opciones excepto la primera
        select.innerHTML = '<option value="">-- Seleccionar --</option>';
        
        monitores.forEach(monitor => {
            const option = document.createElement('option');
            option.value = monitor.id;
            option.textContent = `${monitor.nombre} - ${monitor.cedula} (${formatHoursHM(monitor.horas_acumuladas)})`;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Error cargando monitores:', error);
    }
}

// Cargar monitores en el select para restar horas extras
async function cargarMonitoresSelectRestar() {
    try {
        const response = await fetch(API_URL + '/monitores');
        const monitores = await response.json();
        const select = document.getElementById('selectMonitorRestar');
        if (!select) return;
        select.innerHTML = '<option value="">-- Seleccionar --</option>';
        monitores.forEach(monitor => {
            const option = document.createElement('option');
            option.value = monitor.id;
            option.textContent = `${monitor.nombre} - ${monitor.cedula} (${formatHoursHM(monitor.horas_acumuladas)})`;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Error cargando monitores (restar):', error);
    }
}

// Agregar horas extras
async function agregarHorasExtras(event) {
    event.preventDefault();
    
    const monitor_id = document.getElementById('selectMonitor').value;
    const horasInput = document.getElementById('horasExtrasHoras').value;
    const minutosInput = document.getElementById('horasExtrasMinutos').value;
    const concepto = document.getElementById('conceptoHoras').value;
    const mensajeDiv = document.getElementById('mensajeHoras');

    const horasInt = parseInt(horasInput || '0', 10);
    const minutosInt = parseInt(minutosInput || '0', 10);

    if (!monitor_id || !concepto) {
        mensajeDiv.innerHTML = '<p style="color: red;">Por favor complete todos los campos</p>';
        return;
    }
    if (isNaN(horasInt) || horasInt < 0) {
        mensajeDiv.innerHTML = '<p style="color: red;">Horas inválidas</p>';
        return;
    }
    if (isNaN(minutosInt) || minutosInt < 0 || minutosInt > 59) {
        mensajeDiv.innerHTML = '<p style="color: red;">Minutos inválidos (0 a 59)</p>';
        return;
    }
    if (horasInt === 0 && minutosInt === 0) {
        mensajeDiv.innerHTML = '<p style="color: red;">Debe ingresar al menos 1 minuto</p>';
        return;
    }

    const totalMin = horasInt * 60 + minutosInt;
    const horas = totalMin / 60;
    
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
        
        if (!response.ok) {
            const text = await response.text();
            let errorMsg = 'Error al agregar horas';
            try {
                const errorData = JSON.parse(text);
                errorMsg = errorData.message || errorMsg;
            } catch (e) {
                console.error('Respuesta no JSON:', text);
            }
            mensajeDiv.innerHTML = `<p style="color: red;">${errorMsg}</p>`;
            return;
        }
        
        const data = await response.json();
        
        if (data.success) {
            mensajeDiv.innerHTML = `<p style="color: green;">${data.message}</p>`;
            // Limpiar formulario
            document.getElementById('formAgregarHoras').reset();
            // Recargar select
            cargarMonitoresSelect();
            cargarMonitoresSelectRestar();
            // Recargar tabla
            renderTable();
            // Actualizar stats
            updateStats();
        } else {
            mensajeDiv.innerHTML = `<p style="color: red;">${data.message}</p>`;
        }
    } catch (error) {
        console.error('Error agregando horas:', error);
        mensajeDiv.innerHTML = '<p style="color: red;">Error al agregar horas</p>';
    }
}

// Restar horas extras
async function restarHorasExtras(event) {
    event.preventDefault();

    const monitor_id = document.getElementById('selectMonitorRestar').value;
    const horasInput = document.getElementById('restarHorasHoras').value;
    const minutosInput = document.getElementById('restarHorasMinutos').value;
    const concepto = document.getElementById('conceptoRestarHoras').value;
    const mensajeDiv = document.getElementById('mensajeRestarHoras');

    const horasInt = parseInt(horasInput || '0', 10);
    const minutosInt = parseInt(minutosInput || '0', 10);

    if (!monitor_id || !concepto) {
        mensajeDiv.innerHTML = '<p style="color: red;">Por favor complete todos los campos</p>';
        return;
    }
    if (isNaN(horasInt) || horasInt < 0) {
        mensajeDiv.innerHTML = '<p style="color: red;">Horas inválidas</p>';
        return;
    }
    if (isNaN(minutosInt) || minutosInt < 0 || minutosInt > 59) {
        mensajeDiv.innerHTML = '<p style="color: red;">Minutos inválidos (0 a 59)</p>';
        return;
    }
    if (horasInt === 0 && minutosInt === 0) {
        mensajeDiv.innerHTML = '<p style="color: red;">Debe ingresar al menos 1 minuto</p>';
        return;
    }

    const totalMin = horasInt * 60 + minutosInt;
    const horas = -(totalMin / 60);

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
        
        if (!response.ok) {
            const text = await response.text();
            let errorMsg = 'Error al restar horas';
            try {
                const errorData = JSON.parse(text);
                errorMsg = errorData.message || errorMsg;
            } catch (e) {
                console.error('Respuesta no JSON:', text);
            }
            mensajeDiv.innerHTML = `<p style="color: red;">${errorMsg}</p>`;
            return;
        }
        
        const data = await response.json();
        if (data.success) {
            mensajeDiv.innerHTML = '<p style="color: green;">Horas restadas correctamente</p>';
            document.getElementById('formRestarHoras').reset();
            cargarMonitoresSelectRestar();
            renderTable();
            updateStats();
        } else {
            mensajeDiv.innerHTML = `<p style="color: red;">${data.message}</p>`;
        }
    } catch (error) {
        console.error('Error restando horas:', error);
        mensajeDiv.innerHTML = '<p style="color: red;">Error al restar horas</p>';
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

    // Menú móvil
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');
    
    if (menuToggle && sidebar) {
        menuToggle.addEventListener('click', function() {
            sidebar.classList.toggle('active');
        });
    }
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
