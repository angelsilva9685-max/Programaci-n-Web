// Inscripción de juegos: avisos de error del backend y verificación de sesión.
// Mensajes que el backend devuelve como ?error=CODIGO
const ERRORES_INSCRIPCION = {
    'datos': 'Faltan datos obligatorios. Completa todos los campos marcados con * e inténtalo de nuevo.',
    'juego': 'El juego seleccionado no es válido.',
    'modalidad': 'La modalidad seleccionada no corresponde al juego elegido.',
    'reglas': 'Debes confirmar que aceptas las reglas del torneo.',
    'correo': 'El correo electrónico no tiene un formato válido.',
    'equipo': 'El nombre del equipo debe tener entre 3 y 100 caracteres.',
    'integrantes': 'Debes registrar todos los cupos del equipo, sin dejar campos vacíos ni repetir jugadores.',
    'duplicado-equipo': 'Ya existe una inscripción para ese equipo en ese juego. Solo se permite una por equipo.',
    'duplicado-usuario': 'Ya estás inscrito en ese juego con otro equipo. Solo se permite una inscripción por jugador y juego.',
    'lleno': 'El bracket de esta modalidad ya está lleno: se alcanzó el límite de 16 participantes.',
    'bd': 'No se pudo guardar la inscripción. Inténtalo de nuevo en unos minutos.'
};

const codigoError = new URLSearchParams(window.location.search).get('error');
if (codigoError && ERRORES_INSCRIPCION[codigoError]) {
    const contenedor = document.getElementById('mensaje-servidor');
    const alerta = document.createElement('div');
    alerta.className = 'alert alert-danger';
    alerta.setAttribute('role', 'alert');
    alerta.textContent = ERRORES_INSCRIPCION[codigoError];
    contenedor.appendChild(alerta);
}

// La página se sirve desde el backend: se consulta la sesión al backend.
fetch('http://localhost:3000/api/session', { credentials: 'include' })
    .then((respuesta) => respuesta.json())
    .then((datos) => {
        if (!datos.usuario) {
            window.location.href = 'http://localhost:8080/login.html';
        }
    })
    .catch(() => {});
