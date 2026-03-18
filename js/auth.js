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

// ===== Event Listeners =====
document.addEventListener('DOMContentLoaded', function() {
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
});
