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
    password: process.env.DB_PASSWORD || '123456789',
    database: 'login'
});

db.connect((err) => {
    if (err) {
        console.error('Error connecting to the database:', err);
        return;
    }
    console.log('Backend conectado a la base de datos');
});

// Acceso prometificado para las consultas del bracket
const dbp = db.promise();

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

// El administrador se reconoce por la cuenta "admin" de la sesión.
function esAdmin(req) {
    return Boolean(req.session && req.session.usuario === 'admin');
}

function soloAdmin(req, res) {
    if (esAdmin(req)) return true;
    res.status(403).json({ ok: false, mensaje: 'Solo el administrador puede hacer esto' });
    return false;
}

// Traduce los parámetros de juego/modalidad a las claves del catálogo.
function leerTorneo(datos) {
    const juegoClave = typeof datos.juego === 'string' ? datos.juego.trim() : '';
    const juego = JUEGOS[juegoClave];
    if (!juego) return null;
    const claves = Object.keys(juego.modalidades);
    const modalidadClave = (typeof datos.modalidad === 'string' && datos.modalidad.trim())
        ? datos.modalidad.trim()
        : claves[0];
    const modalidad = juego.modalidades[modalidadClave];
    if (!modalidad) return null;
    return { juegoClave, juego, modalidadClave, modalidad, claves };
}

// Participantes reales (demo solo para llenar hasta 8).
function participantesDe(filas, modalidad) {
    const reales = filas.filter((f) => !String(f.usuario).startsWith('demo_bracket_'));
    const demo = filas.filter((f) => String(f.usuario).startsWith('demo_bracket_'));
    const elegidos = reales.slice(0, MAX_PARTICIPANTES);
    const excedidos = Math.max(0, reales.length - MAX_PARTICIPANTES);
    const seleccion = elegidos.length >= MIN_PARTICIPANTES
        ? elegidos
        : elegidos.concat(demo.slice(0, MIN_PARTICIPANTES - elegidos.length));
    return {
        participantes: seleccion.map((fila) => ({
            nombre: modalidad.cupos === 1 ? fila.nickname_capitan : fila.equipo,
            detalle: modalidad.cupos === 1
                ? (fila.equipo && fila.equipo !== fila.nickname_capitan ? 'Equipo: ' + fila.equipo : 'Jugador individual')
                : ('Capitán: ' + fila.nickname_capitan),
            vacio: false
        })),
        reales: elegidos.length,
        registrados: seleccion.length,
        excedidos
    };
}

// Consulta el estado completo del bracket (inscripciones + sorteo + resultados).
async function estadoBracket(torneo) {
    const [filas] = await dbp.query(
        'SELECT usuario, equipo, nickname_capitan FROM inscripciones WHERE juego = ? AND modalidad = ?',
        [torneo.juegoClave, torneo.modalidadClave]
    );
    const base = participantesDe(filas, torneo.modalidad);
    const [sorteos] = await dbp.query(
        'SELECT orden FROM bracket_sorteos WHERE juego = ? AND modalidad = ?',
        [torneo.juegoClave, torneo.modalidadClave]
    );
    const [resultados] = await dbp.query(
        'SELECT ronda, partido, ganador FROM bracket_resultados WHERE juego = ? AND modalidad = ? ORDER BY ronda, partido',
        [torneo.juegoClave, torneo.modalidadClave]
    );

    const guardado = sorteos.length ? sorteos[0].orden : null;
    const orden = typeof guardado === 'string' ? JSON.parse(guardado) : guardado;
    const tamano = Math.max(MIN_PARTICIPANTES, potenciaDeDos(Math.max(base.participantes.length, 2)));

    let participantes;
    if (Array.isArray(orden) && orden.length) {
        const porNombre = new Map(base.participantes.map((p) => [p.nombre, p]));
        participantes = orden.map((slot) => porNombre.get(slot.nombre) || {
            nombre: slot.nombre || 'Por definir', detalle: slot.detalle || 'Espacio libre', vacio: true
        });
    } else {
        participantes = mezclar(base.participantes.slice());
    }
    while (participantes.length < tamano) {
        participantes.push({ nombre: 'Por definir', detalle: 'Espacio libre', vacio: true });
    }

    const rondas = [];
    let actuales = participantes.slice(0, tamano);
    let indiceRonda = 0;
    while (actuales.length >= 2) {
        const partidos = [];
        for (let i = 0; i < actuales.length; i += 2) {
            const a = actuales[i];
            const b = actuales[i + 1];
            const idx = i / 2;
            const guardado = resultados.find((r) =>
                Number(r.ronda) === indiceRonda && Number(r.partido) === idx &&
                !a.vacio && !b.vacio && (r.ganador === a.nombre || r.ganador === b.nombre)
            );
            partidos.push({
                ronda: indiceRonda,
                partido: idx,
                a,
                b,
                ganador: guardado ? guardado.ganador : null
            });
        }
        rondas.push({ titulo: nombreRonda(actuales.length), partidos });
        actuales = partidos.map((p) => p.ganador
            ? { nombre: p.ganador, detalle: 'Clasificado de ' + p.a.nombre + ' vs ' + p.b.nombre, vacio: false }
            : { nombre: 'Por definir', detalle: 'Ganador pendiente', vacio: true });
        indiceRonda++;
    }

    const ultima = rondas[rondas.length - 1];
    return {
        ...base,
        tamano,
        rondas,
        campeon: ultima && ultima.partidos[0] && ultima.partidos[0].ganador
            ? ultima.partidos[0].ganador
            : null,
        sorteoGuardado: Array.isArray(orden) && orden.length > 0
    };
}

// Devuelve la sesión activa (por si otra vista la necesita)
app.get('/api/session', (req, res) => {
    res.json({ usuario: req.session.usuario || null, esAdmin: esAdmin(req) });
});

// Bracket de un torneo: usa el orden sorteado y los ganadores guardados.
app.get('/api/bracket', async (req, res) => {
    const torneo = leerTorneo(req.query);
    if (!torneo) {
        res.status(400).json({ ok: false, mensaje: 'Juego o modalidad no válidos' });
        return;
    }
    try {
        const estado = await estadoBracket(torneo);
        res.json({
            ok: true,
            juego: torneo.juego.nombre,
            juegoClave: torneo.juegoClave,
            modalidad: torneo.modalidad.nombre,
            modalidadClave: torneo.modalidadClave,
            modalidades: torneo.claves.map((clave) => ({
                clave, nombre: torneo.juego.modalidades[clave].nombre
            })),
            cuposPorEquipo: torneo.modalidad.cupos,
            registrados: estado.registrados,
            reales: estado.reales,
            demo: estado.registrados - estado.reales,
            limite: MAX_PARTICIPANTES,
            excedidos: estado.excedidos,
            tamano: estado.tamano,
            rondas: estado.rondas,
            campeon: estado.campeon,
            sorteoGuardado: estado.sorteoGuardado,
            esAdmin: esAdmin(req)
        });
    } catch (error) {
        console.error('Error al cargar el bracket:', error);
        res.status(500).json({ ok: false, mensaje: 'No se pudo cargar el bracket' });
    }
});

// Sortear: solo admin. Guarda el orden y borra resultados anteriores.
app.post('/api/bracket/sortear', async (req, res) => {
    if (!soloAdmin(req, res)) return;
    const torneo = leerTorneo(req.body);
    if (!torneo) {
        res.status(400).json({ ok: false, mensaje: 'Juego o modalidad no válidos' });
        return;
    }
    try {
        const [filas] = await dbp.query(
            'SELECT usuario, equipo, nickname_capitan FROM inscripciones WHERE juego = ? AND modalidad = ?',
            [torneo.juegoClave, torneo.modalidadClave]
        );
        const base = participantesDe(filas, torneo.modalidad);
        const orden = mezclar(base.participantes.slice());
        await dbp.query(
            'INSERT INTO bracket_sorteos (juego, modalidad, orden) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE orden = VALUES(orden)',
            [torneo.juegoClave, torneo.modalidadClave, JSON.stringify(orden)]
        );
        await dbp.query(
            'DELETE FROM bracket_resultados WHERE juego = ? AND modalidad = ?',
            [torneo.juegoClave, torneo.modalidadClave]
        );
        res.json({ ok: true, participantes: orden.length });
    } catch (error) {
        console.error('Error al sortear el bracket:', error);
        res.status(500).json({ ok: false, mensaje: 'No se pudo sortear el bracket' });
    }
});

// Elegir ganador: solo admin. Corrige resultados y limpia las rondas posteriores.
app.post('/api/bracket/ganador', async (req, res) => {
    if (!soloAdmin(req, res)) return;
    const torneo = leerTorneo(req.body);
    if (!torneo) {
        res.status(400).json({ ok: false, mensaje: 'Juego o modalidad no válidos' });
        return;
    }
    const ronda = Number(req.body.ronda);
    const partido = Number(req.body.partido);
    const ganador = typeof req.body.ganador === 'string' ? req.body.ganador.trim() : '';

    if (!Number.isInteger(ronda) || ronda < 0 || !Number.isInteger(partido) || partido < 0 || !ganador) {
        res.status(400).json({ ok: false, mensaje: 'Datos del partido no válidos' });
        return;
    }

    try {
        const estado = await estadoBracket(torneo);
        if (!estado.sorteoGuardado) {
            res.status(409).json({ ok: false, mensaje: 'Primero debes sortear el bracket' });
            return;
        }
        const rondaObj = estado.rondas[ronda];
        const partidoObj = rondaObj && rondaObj.partidos[partido];
        if (!partidoObj || partidoObj.a.vacio || partidoObj.b.vacio ||
            (ganador !== partidoObj.a.nombre && ganador !== partidoObj.b.nombre)) {
            res.status(400).json({ ok: false, mensaje: 'El ganador debe ser uno de los dos participantes del partido' });
            return;
        }

        await dbp.query(
            `INSERT INTO bracket_resultados (juego, modalidad, ronda, partido, ganador)
             VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE ganador = VALUES(ganador)`,
            [torneo.juegoClave, torneo.modalidadClave, ronda, partido, ganador]
        );
        await dbp.query(
            'DELETE FROM bracket_resultados WHERE juego = ? AND modalidad = ? AND ronda > ?',
            [torneo.juegoClave, torneo.modalidadClave, ronda]
        );
        res.json({ ok: true, ganador });
    } catch (error) {
        console.error('Error al guardar el ganador:', error);
        res.status(500).json({ ok: false, mensaje: 'No se pudo guardar el ganador' });
    }
});

// Reiniciar resultados: solo admin (mantiene el orden sorteado).
app.post('/api/bracket/reiniciar', async (req, res) => {
    if (!soloAdmin(req, res)) return;
    const torneo = leerTorneo(req.body);
    if (!torneo) {
        res.status(400).json({ ok: false, mensaje: 'Juego o modalidad no válidos' });
        return;
    }
    try {
        await dbp.query(
            'DELETE FROM bracket_resultados WHERE juego = ? AND modalidad = ?',
            [torneo.juegoClave, torneo.modalidadClave]
        );
        res.json({ ok: true });
    } catch (error) {
        console.error('Error al reiniciar el bracket:', error);
        res.status(500).json({ ok: false, mensaje: 'No se pudo reiniciar el bracket' });
    }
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

app.get('/js/inscripcion-juegos.js', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'frontend', 'js', 'inscripcion-juegos.js'));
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
