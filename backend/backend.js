// ============================================================
// BACKEND · toda la lógica del programa
// Puerto 3000. Base de datos, bcrypt, sesiones, rutas de/login,
// registro y logout, y renderizado de la página protegida
// torneos.html con el nombre del jugador.
// El frontend (server.js, puerto 8080) solo sirve archivos estáticos.
// ============================================================
const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const mysql = require('mysql2');
const session = require('express-session');

const app = express();
const port = 3000;
const FRONTEND = 'http://localhost:8080';

// Un bracket necesita 8 participantes como mínimo y admite hasta 16.
const MIN_PARTICIPANTES = 8;
const MAX_PARTICIPANTES = 16;

const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    // Contraseña local de MySQL. Para publicar, usa la variable DB_PASSWORD
    // o el valor que tenga configurado el equipo.
    password: process.env.DB_PASSWORD || '1234567890',
    database: 'login'
});

db.connect((err) => {
    if (err) {
        console.error('Error connecting to the database:', err);
        return;
    }
    console.log('Backend conectado a la base de datos');
});

// El navegador carga las páginas desde el puerto 8080 y llama a este backend
app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', FRONTEND);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
    }
    next();
});

app.use(express.urlencoded({ extended: true }));
app.use(session({
    secret: 'vsgame-secreto-dev',
    resave: false,
    saveUninitialized: false
}));

function escapeHTML(texto) {
    return String(texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// Catálogo de juegos y modalidades. El servidor es la fuente de verdad:
// el navegador solo muestra u oculta campos, aquí se valida lo que realmente llega.
const JUEGOS = {
    'fortnite': {
        nombre: 'Fortnite',
        modalidades: {
            'fortnite-solos': { nombre: 'Solos', cupos: 1 },
            'fortnite-duos': { nombre: 'Dúos', cupos: 2 },
            'fortnite-squad': { nombre: 'Squad', cupos: 4 }
        }
    },
    'counter-strike': {
        nombre: 'Counter-Strike 2',
        modalidades: { 'cs-5v5': { nombre: '5 vs 5', cupos: 5 } }
    },
    'mobile-legends': {
        nombre: 'Mobile Legends',
        modalidades: { 'ml-5v5': { nombre: '5 vs 5', cupos: 5 } }
    },
    'left-4-dead': {
        nombre: 'Left 4 Dead 2',
        modalidades: { 'l4d-squad4': { nombre: 'Squad de 4', cupos: 4 } }
    }
};

// Ordena al azar los participantes del bracket (algoritmo Fisher-Yates).
function mezclar(lista) {
    for (let i = lista.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    return lista;
}

function potenciaDeDos(cantidad) {
    let tamano = 2;
    while (tamano < cantidad) {
        tamano *= 2;
    }
    return tamano;
}

function nombreRonda(cantidad) {
    const nombres = {
        2: 'Final',
        4: 'Semifinal',
        8: 'Cuartos de final',
        16: 'Octavos de final',
        32: 'Dieciseisavos de final'
    };
    return nombres[cantidad] || ('Ronda de ' + cantidad);
}

// Devuelve la sesión activa (por si otra vista la necesita)
app.get('/api/session', (req, res) => {
    res.json({ usuario: req.session.usuario || null });
});

// Bracket de un torneo: junta las inscripciones, las ordena al azar
// y completa hasta un mínimo de 8 participantes (máximo 16).
app.get('/api/bracket', (req, res) => {
    const juegoClave = typeof req.query.juego === 'string' ? req.query.juego : '';
    const juego = JUEGOS[juegoClave];
    if (!juego) {
        res.status(400).json({ ok: false, mensaje: 'Juego no válido' });
        return;
    }

    const clavesModalidad = Object.keys(juego.modalidades);
    const modalidadClave = (typeof req.query.modalidad === 'string' && req.query.modalidad)
        ? req.query.modalidad
        : clavesModalidad[0];
    const modalidad = juego.modalidades[modalidadClave];
    if (!modalidad) {
        res.status(400).json({ ok: false, mensaje: 'Modalidad no válida para este juego' });
        return;
    }

    const sql = 'SELECT usuario, equipo, nickname_capitan FROM inscripciones WHERE juego = ? AND modalidad = ?';
    db.query(sql, [juegoClave, modalidadClave], (err, filas) => {
        if (err) {
            console.error('Error al consultar inscripciones para el bracket:', err);
            res.status(500).json({ ok: false, mensaje: 'No se pudo cargar el bracket' });
            return;
        }

        // Las inscripciones reales tienen prioridad. Los datos de demostración
        // (usuario que empieza con demo_bracket_) solo ocupan los cupos que
        // faltan para llegar a 8, así una inscripción nueva no agranda el
        // bracket mientras haya espacios demo que retirar. El bracket nunca
        // supera los 16 participantes.
        const reales = filas.filter((fila) => !String(fila.usuario).startsWith('demo_bracket_'));
        const demo = filas.filter((fila) => String(fila.usuario).startsWith('demo_bracket_'));
        const realesSeleccionados = reales.slice(0, MAX_PARTICIPANTES);
        const excedidos = Math.max(0, reales.length - MAX_PARTICIPANTES);
        const seleccion = realesSeleccionados.length >= MIN_PARTICIPANTES
            ? realesSeleccionados
            : realesSeleccionados.concat(demo.slice(0, MIN_PARTICIPANTES - realesSeleccionados.length));

        const participantes = mezclar(seleccion.map((fila) => ({
            nombre: modalidad.cupos === 1 ? fila.nickname_capitan : fila.equipo,
            detalle: modalidad.cupos === 1
                ? (fila.equipo && fila.equipo !== fila.nickname_capitan ? 'Equipo: ' + fila.equipo : 'Jugador individual')
                : ('Capitán: ' + fila.nickname_capitan),
            vacio: false
        })));

        const tamano = Math.max(MIN_PARTICIPANTES, potenciaDeDos(Math.max(participantes.length, 2)));
        while (participantes.length < tamano) {
            participantes.push({ nombre: 'Por definir', detalle: 'Espacio libre', vacio: true });
        }

        const rondas = [];
        let actuales = participantes.slice(0, tamano);
        while (actuales.length >= 2) {
            const partidos = [];
            for (let i = 0; i < actuales.length; i += 2) {
                partidos.push({ a: actuales[i], b: actuales[i + 1] });
            }
            rondas.push({ titulo: nombreRonda(actuales.length), partidos });
            actuales = new Array(actuales.length / 2).fill(null);
        }

        res.json({
            ok: true,
            juego: juego.nombre,
            juegoClave: juegoClave,
            modalidad: modalidad.nombre,
            modalidadClave: modalidadClave,
            modalidades: clavesModalidad.map((clave) => ({
                clave: clave,
                nombre: juego.modalidades[clave].nombre
            })),
            cuposPorEquipo: modalidad.cupos,
            registrados: seleccion.length,
            reales: reales.length,
            demo: seleccion.length - realesSeleccionados.length,
            limite: MAX_PARTICIPANTES,
            excedidos: excedidos,
            tamano: tamano,
            rondas: rondas
        });
    });
});

// Iniciar sesión: verifica credenciales en MySQL y crea la sesión
app.post('/login', (req, res) => {
    const user = req.body.usuario;
    const pass = req.body.contraseña;
    const sql = 'SELECT * FROM usuarios WHERE usuario = ?';

    db.query(sql, [user], (err, results) => {
        if (err) {
            console.error('Error al consultar la base de datos:', err);
            res.json({ ok: false, mensaje: 'Error al consultar la base de datos' });
            return;
        }
        if (results.length === 0) {
            res.json({ ok: false, mensaje: 'Usuario no encontrado' });
            return;
        }
        if (!bcrypt.compareSync(pass, results[0].contraseña)) {
            res.json({ ok: false, mensaje: 'Contraseña incorrecta' });
            return;
        }
        req.session.usuario = user;
        res.redirect('/torneos.html');
    });
});

// Registro: crea el usuario con contraseña hasheada
app.post('/nuevo-registro', (req, res) => {
    const user = req.body.usuario;
    const pass = req.body.contraseña;
    const hash = bcrypt.hashSync(pass, 10);
    const sql = 'INSERT INTO usuarios (usuario, contraseña) VALUES (?, ?)';

    db.query(sql, [user, hash], (err) => {
        if (err) {
            console.error('Error al registrar usuario:', err);
            res.json({ ok: false, mensaje: 'Error al registrar. Es posible que el usuario ya exista' });
            return;
        }
        res.redirect(FRONTEND + '/registro-exitoso.html');
    });
});

// Cerrar sesión: destruye la sesión en el servidor
app.get('/logout', (req, res) => {
    req.session.destroy(() => res.redirect(FRONTEND + '/index.html'));
});

// Página protegida: torneos.html con el nombre del jugador inyectado
app.get('/torneos.html', (req, res) => {
    if (!req.session.usuario) {
        res.redirect(FRONTEND + '/login.html');
        return;
    }

    fs.readFile(path.join(__dirname, 'pages', 'torneos.html'), 'utf8', (err, html) => {
        if (err) {
            res.status(500).send('No se pudo cargar la página');
            return;
        }
        html = html.split('__NOMBRE__').join(escapeHTML(req.session.usuario));
        // Los enlaces a otras páginas viven en el frontend (puerto 8080)
        html = html.split('href="index.html"').join(`href="${FRONTEND}/index.html"`);
        html = html.split('href="./inscripcion-juegos.html"').join(`href="http://localhost:${port}/inscripcion-juegos.html"`);
        res.send(html);
    });
});

// Inscripci├│n de juegos: tambi├®n exige sesi├│n y se sirve desde el backend
app.get('/inscripcion-juegos.html', (req, res) => {
    if (!req.session.usuario) {
        res.redirect(FRONTEND + '/login.html');
        return;
    }
    res.sendFile(path.join(__dirname, 'pages', 'inscripcion-juegos.html'));
});

// Recursos que usa torneos.html (el resto lo sirve el frontend)
app.get('/css/torneos.css', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'css', 'torneos.css'));
});

app.get('/css/inscripcion-juegos.css', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'css', 'inscripcion-juegos.css'));
});

app.get('/imagenes/:nombre', (req, res) => {
    const nombre = path.basename(req.params.nombre);
    res.sendFile(path.join(__dirname, '..', 'frontend', 'imagenes', nombre), (err) => {
        if (err && !res.headersSent) res.status(404).end();
    });
});

// Inscripción de equipos: valida en el servidor y guarda en MySQL.
app.post('/inscripcion-juegos', (req, res) => {
    if (!req.session.usuario) {
        res.redirect(FRONTEND + '/login.html');
        return;
    }

    const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '');
    const nombre = texto(req.body.nombre);
    const nickname = texto(req.body.nickname);
    const correo = texto(req.body.correo);
    const contacto = texto(req.body.contacto);
    const juegoClave = texto(req.body.juego);
    const modalidadClave = texto(req.body.modalidad);
    const equipo = texto(req.body.equipo);

    // La página de inscripción ahora se sirve desde este mismo backend.
    const fallo = (codigo) => res.redirect('/inscripcion-juegos.html?error=' + codigo);

    if (!nombre || !nickname || !correo || !juegoClave || !modalidadClave || !equipo) {
        return fallo('datos');
    }

    const juego = JUEGOS[juegoClave];
    if (!juego) {
        return fallo('juego');
    }

    const modalidad = juego.modalidades[modalidadClave];
    if (!modalidad) {
        return fallo('modalidad');
    }

    if (!req.body.reglas) {
        return fallo('reglas');
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        return fallo('correo');
    }

    if (equipo.length < 3 || equipo.length > 100) {
        return fallo('equipo');
    }

    // El capitán ocupa el cupo 1; se exigen los cupos restantes según la modalidad.
    const integrantes = [];
    for (let cupo = 2; cupo <= modalidad.cupos; cupo++) {
        const integrante = texto(req.body['integrante' + cupo]);
        if (!integrante) {
            return fallo('integrantes');
        }
        integrantes.push(integrante);
    }

    const jugadores = [nickname, ...integrantes].map((jugador) => jugador.toLowerCase());
    if (new Set(jugadores).size !== jugadores.length) {
        return fallo('integrantes');
    }

    const sqlDuplicados = `
        SELECT
            MAX(juego = ? AND equipo = ?) AS equipo_repetido,
            MAX(usuario = ? AND juego = ?) AS usuario_repetido,
            SUM(juego = ? AND modalidad = ? AND usuario NOT LIKE 'demo_bracket_%') AS inscritos
        FROM inscripciones`;
    db.query(sqlDuplicados, [juegoClave, equipo, req.session.usuario, juegoClave, juegoClave, modalidadClave], (err, filas) => {
        if (err) {
            console.error('Error al comprobar duplicados:', err);
            return fallo('bd');
        }

        const fila = filas[0] || {};
        if (Number(fila.equipo_repetido) === 1) {
            return fallo('duplicado-equipo');
        }
        if (Number(fila.usuario_repetido) === 1) {
            return fallo('duplicado-usuario');
        }
        // El cupo máximo del bracket es de 16 equipos reales; los datos de
        // demostración no cuentan porque se retiran cuando llegan inscripciones.
        if (Number(fila.inscritos) >= MAX_PARTICIPANTES) {
            return fallo('lleno');
        }

        const sqlInsertar = `
            INSERT INTO inscripciones
                (usuario, juego, modalidad, equipo, nombre_capitan, nickname_capitan, correo, contacto, cupos, integrantes)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
        const valores = [
            req.session.usuario, juegoClave, modalidadClave, equipo, nombre, nickname,
            correo, contacto || null, modalidad.cupos, JSON.stringify(integrantes)
        ];

        db.query(sqlInsertar, valores, (errorInsert) => {
            if (errorInsert) {
                console.error('Error al guardar la inscripción:', errorInsert);
                if (errorInsert.code === 'ER_DUP_ENTRY') {
                    return fallo('duplicado-equipo');
                }
                return fallo('bd');
            }

            req.session.ultimaInscripcion = {
                equipo: equipo,
                juego: juego.nombre,
                modalidad: modalidad.nombre,
                cupos: modalidad.cupos
            };
            res.redirect('/inscripcion-exitosa.html');
        });
    });
});

// Confirmación de la inscripción guardada; se renderiza desde el backend.
app.get('/inscripcion-exitosa.html', (req, res) => {
    if (!req.session.usuario) {
        res.redirect(FRONTEND + '/login.html');
        return;
    }

    const inscripcion = req.session.ultimaInscripcion;
    if (!inscripcion) {
        res.redirect('/torneos.html');
        return;
    }

    fs.readFile(path.join(__dirname, '..', 'frontend', 'inscripcion-exitosa.html'), 'utf8', (err, html) => {
        if (err) {
            res.status(500).send('No se pudo cargar la página');
            return;
        }
        html = html.split('__EQUIPO__').join(escapeHTML(inscripcion.equipo))
                   .split('__JUEGO__').join(escapeHTML(inscripcion.juego))
                   .split('__MODALIDAD__').join(escapeHTML(inscripcion.modalidad))
                   .split('__CUPOS__').join(escapeHTML(inscripcion.cupos));
        res.send(html);
    });
});

app.listen(port, 'localhost', () => {
    console.log(`Backend corriendo en http://localhost:${port}`);
});
