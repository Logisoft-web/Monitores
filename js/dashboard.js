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

// ===== Funciones de Asistencia =====
async function loadAttendanceSection() {
    const session = getSession();
    if (!session || session.rol !== 'monitor') return;
    
    const attendanceSection = document.getElementById('monitorAttendanceSection');
    if (!attendanceSection) return;
    
    // Mostrar sección de asistencia
    attendanceSection.style.display = 'block';
    
    // Actualizar info del monitor
    document.getElementById('monitorPeriodo').textContent = session.periodo || '2026-1';
    document.getElementById('horasAcumuladas').textContent = session.horas_acumuladas || 0;
    document.getElementById('horasRequeridas').textContent = session.horas_requeridas || 0;
    
    // Actualizar barra de progreso
    const horasReq = session.horas_requeridas || 1;
    const horasAcum = session.horas_acumuladas || 0;
    const porcentaje = Math.min((horasAcum / horasReq) * 100, 100);
    document.getElementById('horasProgress').style.width = porcentaje + '%';
    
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
                statusText.textContent = '✅ Turno completado - Horas hoy: ' + totalHorasHoy.toFixed(2);
                statusText.style.color = 'green';
                
                // Mostrar todos los registros del día
                let htmlRegistros = '<div style="margin-top: 10px;"><strong>Registros de hoy:</strong></div>';
                registros.forEach((reg, index) => {
                    const horas = reg.horas_trabajadas ? reg.horas_trabajadas.toFixed(2) : '-';
                    htmlRegistros += `
                        <div style="font-size: 0.9em; padding: 5px 0; border-bottom: 1px solid #eee;">
                            #${index + 1}: Entrada ${reg.hora_entrada} - Salida: ${reg.hora_salida || 'En curso'} | ${horas} hrs
                        </div>
                    `;
                });
                htmlRegistros += `<div style="margin-top: 10px; font-weight: bold;">Total hoy: ${totalHorasHoy.toFixed(2)} hrs</div>`;
                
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
            
            // Recargar datos del usuario para actualizar horas
            const userResponse = await fetch(API_URL + '/monitores/' + session.id);
            const userData = await userResponse.json();
            if (userData) {
                session.horas_acumuladas = userData.horas_acumuladas;
                localStorage.setItem('userSession', JSON.stringify(session));
                document.getElementById('horasAcumuladas').textContent = userData.horas_acumuladas || 0;
                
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
    
    // Si es monitor, solo mostrar sus propios datos
    let monitoresFiltrados = monitores;
    if (!esAdmin && session) {
        monitoresFiltrados = monitores.filter(m => m.id === session.id);
    }
    
    if (monitoresFiltrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 40px; color: var(--text-secondary);">No hay monitores registrados.</td></tr>';
        return;
    }

    tbody.innerHTML = monitoresFiltrados.map(monitor => {
        const puedeEliminar = esAdmin;
        const horasAcumuladas = monitor.horas_acumuladas || 0;
        const horasRequeridas = monitor.horas_requeridas || 0;
        
        return '<tr>' +
            '<td>' + monitor.nombre + '</td>' +
            '<td>' + monitor.cedula + '</td>' +
            '<td>' + monitor.telefono + '</td>' +
            '<td>' + monitor.correo + '</td>' +
            '<td>' + monitor.horario + '</td>' +
            '<td>' + (monitor.periodo || '2026-1') + '</td>' +
            '<td>' + horasAcumuladas + ' / ' + horasRequeridas + ' hrs</td>' +
            '<td><span class="status-badge ' + (monitor.estado === 'Activo' ? 'status-active' : 'status-inactive') + '">' + monitor.estado + '</span></td>' +
            '<td>' + (puedeEliminar ? '<button class="action-btn btn-delete" onclick="deleteMonitor(' + monitor.id + ')">Eliminar</button>' : '-') + '</td>' +
        '</tr>';
    }).join('');
}

async function updateStats() {
    const stats = await getStats();
    
    const totalEl = document.getElementById('totalMonitores');
    const activosEl = document.getElementById('monitoresActivos');
    const inactivosEl = document.getElementById('monitoresInactivos');

    if (totalEl) totalEl.textContent = stats.total;
    if (activosEl) activosEl.textContent = stats.activos;
    if (inactivosEl) inactivosEl.textContent = stats.inactivos;
}

function setupMenuByRole() {
    const session = getSession();
    const esAdmin = session && session.rol === 'admin';
    const esMonitor = session && session.rol === 'monitor';
    
    // Ocultar botón de registro para monitores
    const registroLink = document.querySelector('a[href="registro.html"]');
    if (registroLink) {
        registroLink.parentElement.style.display = esMonitor ? 'none' : 'block';
    }
    
    // Ocultar botón nuevo monitor para monitores
    const btnNuevo = document.getElementById('btnNuevoMonitor');
    if (btnNuevo) {
        btnNuevo.style.display = esMonitor ? 'none' : 'inline-block';
    }
    
    // Actualizar título de bienvenida
    const welcomeTitle = document.getElementById('welcomeTitle');
    if (welcomeTitle && esMonitor) {
        welcomeTitle.textContent = 'Bienvenido, ' + (session.nombre || session.user);
    }
    
    // Ocultar estadísticas para monitores
    const statsSection = document.getElementById('statsSection');
    if (statsSection && esMonitor) {
        statsSection.style.display = 'none';
    }
    
// Mostrar sección de horas extras para admin
    const adminHorasExtras = document.getElementById('adminHorasExtras');
    if (adminHorasExtras) {
        adminHorasExtras.style.display = esAdmin ? 'block' : 'none';
        if (esAdmin) {
            cargarMonitoresSelect();
        }
    }
    
    // Mostrar opción de Estudiantes en el menú para admin
    const menuEstudiantes = document.getElementById('menuEstudiantes');
    if (menuEstudiantes) {
        menuEstudiantes.style.display = esAdmin ? 'block' : 'none';
    }
    
    // Agregar opción de perfil para monitores en el menú
    if (esMonitor) {
        const navMenu = document.querySelector('.nav-menu');
        if (navMenu) {
            // Verificar si ya existe la opción de perfil
            const perfilExists = navMenu.querySelector('a[href="perfil.html"]');
            if (!perfilExists) {
                const li = document.createElement('li');
                li.innerHTML = '<a href="perfil.html"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>Mi Perfil</a>';
                navMenu.appendChild(li);
            }
        }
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
            option.textContent = `${monitor.nombre} - ${monitor.cedula} (${monitor.horas_acumuladas || 0} hrs)`;
            select.appendChild(option);
        });
    } catch (error) {
        console.error('Error cargando monitores:', error);
    }
}

// Agregar horas extras
async function agregarHorasExtras(event) {
    event.preventDefault();
    
    const monitor_id = document.getElementById('selectMonitor').value;
    const horas = document.getElementById('horasExtras').value;
    const concepto = document.getElementById('conceptoHoras').value;
    const mensajeDiv = document.getElementById('mensajeHoras');
    
    if (!monitor_id || !horas || !concepto) {
        mensajeDiv.innerHTML = '<p style="color: red;">Por favor complete todos los campos</p>';
        return;
    }
    
    try {
        const response = await fetch(API_URL + '/asistencia/agregar-horas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                monitor_id: parseInt(monitor_id), 
                horas: parseFloat(horas),
                concepto: concepto
            })
        });
        
        const data = await response.json();
        
        if (data.success) {
            mensajeDiv.innerHTML = `<p style="color: green;">${data.message}</p>`;
            // Limpiar formulario
            document.getElementById('formAgregarHoras').reset();
            // Recargar select
            cargarMonitoresSelect();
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

// ===== Inicialización =====
document.addEventListener('DOMContentLoaded', function() {
    requireAuth();
    renderTable();
    updateStats();
    setupMenuByRole();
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

