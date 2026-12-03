const express = require('express');
const path = require('path');
const app = express();
const port = 8080;

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'frontend', 'index.html'));
});

app.use(express.static(path.join(__dirname, 'frontend')));

app.listen(port, 'localhost', () => {
    console.log(`Frontend (archivos estáticos) en http://localhost:${port}`);
});
