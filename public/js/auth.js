// ===== Configuración =====
const API_URL = '/api';
const SESSION_KEY = 'monitores_session';

// ===== Funciones de Autenticación =====
async function login(username, password) {
    try {
        const response = await fetch(API_URL + '/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: username, password: password })
        });

        const data = await response.json();

        if (data.success) {
            const session = {
                id: data.user.id,
                user: data.user.username,
                rol: data.user.rol,
                nombre: data.user.nombre || '',
                periodo: data.user.periodo || '',
                horas_requeridas: data.user.horas_requeridas || 0,
                horas_acumuladas: data.user.horas_acumuladas || 0,
                loginTime: new Date().toISOString()
            };
            localStorage.setItem(SESSION_KEY, JSON.stringify(session));
            return { success: true };
        }
        return { success: false, message: data.message };
    } catch (error) {
        return { success: false, message: 'Error de conexión. Verifica que el servidor esté corriendo.' };
    }
}

function logout() {
    localStorage.removeItem(SESSION_KEY);
    window.location.href = 'index.html';
}

function isAuthenticated() {
    const session = localStorage.getItem(SESSION_KEY);
    return session !== null;
}

function getSession() {
    const session = localStorage.getItem(SESSION_KEY);
    return session ? JSON.parse(session) : null;
}

function isAdmin() {
    const session = getSession();
    return session && session.rol === 'admin';
}

function isMonitor() {
    const session = getSession();
    return session && session.rol === 'monitor';
}

function requireAuth() {
    if (!isAuthenticated()) {
        window.location.href = 'index.html';
        return false;
    }
    return true;
}

function setupSidebar() {
    const session = getSession();
    if (!session) return;

    const esAdmin = session.rol === 'admin';
    const esMonitor = session.rol === 'monitor';

    // Items que solo ve el admin
    const adminOnlyItems = ['menuRegistrarMonitor', 'menuEstudiantes', 'menuHorario'];
    
    adminOnlyItems.forEach(id => {
        const item = document.getElementById(id);
        if (item) {
            item.style.display = esAdmin ? 'block' : 'none';
        }
    });

    // Ajustar visibilidad de botones específicos en dashboard
    const btnNuevoMonitor = document.getElementById('btnNuevoMonitor');
    if (btnNuevoMonitor) {
        btnNuevoMonitor.style.display = esAdmin ? 'inline-block' : 'none';
    }
}

// Global toggle sidebar (ya existe la función en sidebar.js o theme.js, pero aseguramos acceso)
function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        sidebar.classList.toggle('collapsed');
    }
}

// ===== Event Listeners =====
document.addEventListener('DOMContentLoaded', function() {
    // Configurar sidebar según el rol
    setupSidebar();

    // Menu toggle global (móvil)
    const menuToggleBtn = document.getElementById('menuToggle');
    if (menuToggleBtn) {
        menuToggleBtn.addEventListener('click', toggleSidebar);
    }

    const loginForm = document.getElementById('loginForm');
    
    if (loginForm) {
        loginForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const username = document.getElementById('username').value.trim();
            const password = document.getElementById('password').value;
            const errorDiv = document.getElementById('loginError');
            const submitBtn = loginForm.querySelector('button[type="submit"]');
            
            submitBtn.disabled = true;
            submitBtn.textContent = 'Ingresando...';
            
            const result = await login(username, password);
            
            if (result.success) {
                window.location.href = 'dashboard.html';
            } else {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Iniciar Sesión';
                if (errorDiv) {
                    errorDiv.textContent = result.message;
                    errorDiv.classList.remove('hidden');
                }
            }
        });
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', logout);
    }

    // Toggle sidebar behavior
    const sidebar = document.getElementById('sidebar');
    if (sidebar) {
        if (localStorage.getItem('sidebar_collapsed') === 'true') {
            sidebar.classList.add('collapsed');
        }

        // Crear overlay una sola vez al cargar
        if (!document.getElementById('sidebarOverlay')) {
            const overlay = document.createElement('div');
            overlay.id = 'sidebarOverlay';
            overlay.className = 'sidebar-overlay';
            overlay.addEventListener('click', () => {
                sidebar.classList.remove('active');
                overlay.classList.remove('active');
            });
            document.body.appendChild(overlay);
        }
    }

    // Cambiar titulo del sidebar según rol
    const sidebarTitle = document.querySelector('.sidebar-logo h2');
    const sessionConfig = getSession();
    if (sidebarTitle && sessionConfig && sessionConfig.rol === 'admin') {
        sidebarTitle.textContent = 'Administrador';
    }

    // Configurar menú según rol
    setupMenuByRole();
});

function setupMenuByRole() {
    const session = getSession();
    if (!session) return;

    const esAdmin = session.rol === 'admin';
    const esMonitor = session.rol === 'monitor';

    // Referencias a elementos del menú por ID
    const items = {
        'menuPerfil': esMonitor,
        'menuInicio': true,
        'menuRegistrarMonitor': esAdmin,
        'menuEstudiantes': esAdmin,
        'menuIngreso': true,
        'menuHorario': true
    };

    for (const [id, visible] of Object.entries(items)) {
        const el = document.getElementById(id);
        if (el) {
            el.style.display = visible ? 'block' : 'none';
        }
    }

    // Ocultar botones de agregar monitor si no es admin
    if (!esAdmin) {
        const btnNuevo = document.getElementById('btnNuevoMonitor');
        if (btnNuevo) btnNuevo.style.display = 'none';
        // También el botón + Agregar de la tabla
        const tableHeader = document.querySelector('.table-header a.btn-secondary');
        if (tableHeader) tableHeader.style.display = 'none';
    }
}

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    if (!sidebar) return;

    if (window.innerWidth < 1024) {
        // Drawer mode en móvil/tablet
        const isOpen = sidebar.classList.toggle('active');
        if (overlay) overlay.classList.toggle('active', isOpen);
    } else {
        // Collapsible en desktop
        sidebar.classList.toggle('collapsed');
        localStorage.setItem('sidebar_collapsed', sidebar.classList.contains('collapsed'));
    }
}
