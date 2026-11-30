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

const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '123456789',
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

// Devuelve la sesión activa (por si otra vista la necesita)
app.get('/api/session', (req, res) => {
    res.json({ usuario: req.session.usuario || null });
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

// Inscripción de juegos: también exige sesión y se sirve desde el backend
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

app.listen(port, 'localhost', () => {
    console.log(`Backend corriendo en http://localhost:${port}`);
});
