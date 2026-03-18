// ===== Configuración =====
// API_URL se define en auth.js

// ===== Funciones de Tiempo =====
function formatTime12Hour(time24) {
    if (!time24) return '';
    const [hours, minutes] = time24.split(':');
    const h = parseInt(hours);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return h12 + ':' + minutes + ' ' + ampm;
}

function calculateHours(entrada, salida) {
    if (!entrada || !salida) return 0;
    const [h1, m1] = entrada.split(':').map(Number);
    const [h2, m2] = salida.split(':').map(Number);
    let horas = h2 - h1;
    let minutos = m2 - m1;
    
    if (minutos < 0) {
        horas -= 1;
        minutos += 60;
    }
    
    if (horas < 0) {
        horas += 12;
    }
    
    if (minutos === 0) return horas;
    return horas + (minutos / 60);
}

// Función para actualizar el horario
function actualizarHorarioCompleto() {
    const lbHabilitado = document.getElementById('lbHabilitado') ? document.getElementById('lbHabilitado').checked : false;
    const saHabilitado = document.getElementById('saHabilitado') ? document.getElementById('saHabilitado').checked : false;
    
    const lbEntrada = document.getElementById('lbEntrada') ? document.getElementById('lbEntrada').value : '07:00';
    const lbSalida = document.getElementById('lbSalida') ? document.getElementById('lbSalida').value : '12:00';
    const saEntrada = document.getElementById('saEntrada') ? document.getElementById('saEntrada').value : '08:00';
    const saSalida = document.getElementById('saSalida') ? document.getElementById('saSalida').value : '12:00';
    
    const lbHorasEl = document.getElementById('lbHoras');
    const saHorasEl = document.getElementById('saHoras');
    
    if (lbHabilitado) {
        const horas = calculateHours(lbEntrada, lbSalida);
        if (lbHorasEl) lbHorasEl.textContent = horas + ' hora' + (horas !== 1 ? 's' : '');
    } else {
        if (lbHorasEl) lbHorasEl.textContent = '0 horas';
    }
    
    if (saHabilitado) {
        const horas = calculateHours(saEntrada, saSalida);
        if (saHorasEl) saHorasEl.textContent = horas + ' hora' + (horas !== 1 ? 's' : '');
    } else {
        if (saHorasEl) saHorasEl.textContent = '0 horas';
    }
    
    const horarioInput = document.getElementById('horario');
    if (horarioInput) {
        let horarioTexto = [];
        
        if (lbHabilitado) {
            const entrada12 = formatTime12Hour(lbEntrada);
            const salida12 = formatTime12Hour(lbSalida);
            const horas = calculateHours(lbEntrada, lbSalida);
            horarioTexto.push('Lunes a Viernes: ' + entrada12 + ' - ' + salida12 + ' (' + horas + 'h)');
        }
        
        if (saHabilitado) {
            const entrada12 = formatTime12Hour(saEntrada);
            const salida12 = formatTime12Hour(saSalida);
            const horas = calculateHours(saEntrada, saSalida);
            horarioTexto.push('Sábado: ' + entrada12 + ' - ' + salida12 + ' (' + horas + 'h)');
        }
        
        horarioInput.value = horarioTexto.join(' | ');
    }
}

// ===== Validación =====
function validarCedula(cedula) {
    return /^\d{6,10}$/.test(cedula);
}

function validarTelefono(telefono) {
    return /^[\d\s\-\+\(\)]{7,15}$/.test(telefono);
}

function validarCorreo(correo) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo);
}

function validarNombre(nombre) {
    return /^[a-zA-ZáéíóúÁÉÍÓÚñÑ\s]{3,}$/.test(nombre);
}

function validarHorario() {
    const lbHabilitado = document.getElementById('lbHabilitado') ? document.getElementById('lbHabilitado').checked : false;
    const saHabilitado = document.getElementById('saHabilitado') ? document.getElementById('saHabilitado').checked : false;
    return lbHabilitado || saHabilitado;
}

// ===== Guardar Monitor =====
async function guardarMonitor(datos) {
    const response = await fetch(API_URL + '/monitores', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos)
    });
    return await response.json();
}

// ===== Validar Horas Requeridas =====
function validarHorasRequeridas(horas) {
    return !isNaN(horas) && horas > 0;
}

// ===== Inicialización =====
document.addEventListener('DOMContentLoaded', function() {
    // Verificar autenticación
    const session = localStorage.getItem('monitores_session');
    if (!session) {
        window.location.href = 'index.html';
        return;
    }

    const registroForm = document.getElementById('registroForm');
    if (!registroForm) return;

    // Inicializar horario
    actualizarHorarioCompleto();
    
    // También llamarlo después de un pequeño retraso para asegurar
    setTimeout(actualizarHorarioCompleto, 200);

    // Asignar eventos a los inputs de tiempo
    const timeInputs = ['lbEntrada', 'lbSalida', 'saEntrada', 'saSalida'];
    timeInputs.forEach(function(id) {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', actualizarHorarioCompleto);
            el.addEventListener('change', actualizarHorarioCompleto);
        }
    });

    // Asignar eventos a los checkboxes
    const lbCheck = document.getElementById('lbHabilitado');
    const saCheck = document.getElementById('saHabilitado');
    if (lbCheck) {
        lbCheck.addEventListener('input', actualizarHorarioCompleto);
        lbCheck.addEventListener('change', actualizarHorarioCompleto);
    }
    if (saCheck) {
        saCheck.addEventListener('input', actualizarHorarioCompleto);
        saCheck.addEventListener('change', actualizarHorarioCompleto);
    }

    // Event submit del formulario
    registroForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        e.stopPropagation();

        // Obtener valores
        const nombre = document.getElementById('nombre').value.trim();
        const cedula = document.getElementById('cedula').value.trim();
        const telefono = document.getElementById('telefono').value.trim();
        const correo = document.getElementById('correo').value.trim();
        const periodo = document.getElementById('periodo').value.trim();
        const horasRequeridas = parseFloat(document.getElementById('horasRequeridas').value) || 0;
        
        // Actualizar horario antes de obtener el valor
        actualizarHorarioCompleto();
        
        // Pequeña pausa
        await new Promise(resolve => setTimeout(resolve, 50));
        
        const horario = document.getElementById('horario').value.trim();

        // Validaciones
        const errores = [];
        
        if (!validarNombre(nombre)) errores.push('El nombre debe tener al menos 3 letras');
        if (!validarCedula(cedula)) errores.push('La cédula debe tener entre 6 y 10 dígitos');
        if (!validarTelefono(telefono)) errores.push('Ingrese un número de teléfono válido');
        if (!validarCorreo(correo)) errores.push('Ingrese un correo electrónico válido');
        if (!validarHorasRequeridas(horasRequeridas)) errores.push('Ingrese las horas requeridas para el período');
        if (!validarHorario()) errores.push('Debe seleccionar al menos un horario');

        // Mostrar errores
        const errorDiv = document.getElementById('errorMessage');
        const successDiv = document.getElementById('successMessage');
        
        if (errorDiv) errorDiv.classList.add('hidden');
        if (successDiv) successDiv.classList.add('hidden');

        if (errores.length > 0) {
            if (errorDiv) {
                errorDiv.innerHTML = errores.map(function(e) { return '<p>• ' + e + '</p>'; }).join('');
                errorDiv.classList.remove('hidden');
            }
            return;
        }

        // Deshabilitar botón
        const submitBtn = registroForm.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        submitBtn.textContent = 'Guardando...';

        try {
            // Guardar monitor con periodo y horas requeridas
            const resultado = await guardarMonitor({ 
                nombre, 
                cedula, 
                telefono, 
                correo, 
                horario,
                periodo,
                horas_requeridas: horasRequeridas
            });

            if (resultado.success) {
                if (successDiv) {
                    successDiv.textContent = resultado.message;
                    successDiv.classList.remove('hidden');
                }
                
                // Limpiar formulario
                registroForm.reset();
                
                // Reiniciar valores de horario
                if (document.getElementById('lbHabilitado')) document.getElementById('lbHabilitado').checked = true;
                if (document.getElementById('saHabilitado')) document.getElementById('saHabilitado').checked = false;
                if (document.getElementById('lbEntrada')) document.getElementById('lbEntrada').value = '07:00';
                if (document.getElementById('lbSalida')) document.getElementById('lbSalida').value = '12:00';
                if (document.getElementById('saEntrada')) document.getElementById('saEntrada').value = '08:00';
                if (document.getElementById('saSalida')) document.getElementById('saSalida').value = '12:00';
                actualizarHorarioCompleto();
                
                // Redirigir después de 1.5 segundos
                setTimeout(function() {
                    window.location.href = 'dashboard.html';
                }, 1500);
            } else {
                if (errorDiv) {
                    errorDiv.textContent = resultado.message;
                    errorDiv.classList.remove('hidden');
                }
            }
        } catch (error) {
            if (errorDiv) {
                errorDiv.textContent = 'Error de conexión. Verifica que el servidor esté corriendo.';
                errorDiv.classList.remove('hidden');
            }
        }

        // Re-habilitar botón
        submitBtn.disabled = false;
        submitBtn.textContent = 'Guardar Monitor';
    });

    // Menú móvil
    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');
    
    if (menuToggle && sidebar) {
        menuToggle.addEventListener('click', function() {
            sidebar.classList.toggle('active');
        });
    }
});

// Hacer función disponible globalmente
window.actualizarHorarioCompleto = actualizarHorarioCompleto;

