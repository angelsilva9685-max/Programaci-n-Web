// Manejo del formulario de inicio de sesión en el navegador.
// El servidor frontend (server.js) solo sirve este archivo;
// la validación real ocurre en el backend (backend.js, puerto 3000).
const form = document.getElementById('login-form');
const errorMsg = document.getElementById('error-msg');

function mostrarError(texto) {
    errorMsg.textContent = texto;
    errorMsg.style.display = 'block';
}

form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    errorMsg.style.display = 'none';

    try {
        const respuesta = await fetch('http://localhost:3000/login', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams(new FormData(form))
        });

        // El servidor responde 302 -> /torneos.html cuando las credenciales son correctas
        if (respuesta.redirected) {
            window.location.href = respuesta.url;
            return;
        }
        // Si el usuario o la contraseña son incorrectos, mostramos el aviso integrado
        mostrarError('Usuario o contraseña incorrectos. Intenta de nuevo.');
    } catch (error) {
        mostrarError('No se pudo conectar con el servidor. Intenta de nuevo.');
    }
});
