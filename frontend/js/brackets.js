// Bracket del torneo: consulta /api/bracket al backend y dibuja las rondas.
// El administrador puede sortear y elegir/clasificar ganadores.
const API = 'http://localhost:3000/api/bracket';
const parametros = new URLSearchParams(window.location.search);
const juegoClave = parametros.get('juego') || 'fortnite';
let modalidadClave = parametros.get('modalidad') || '';
let datosActuales = null;
let esAdmin = false;

const porId = (id) => document.getElementById(id);

function crearSlot(participante, ganador) {
    const vacio = !participante || participante.vacio;
    const slot = document.createElement('div');
    slot.className = 'bracket-slot' + (vacio ? ' vacio' : '') +
        (!vacio && ganador === participante.nombre ? ' border-success' : '');

    const nombre = document.createElement('span');
    nombre.className = 'bracket-name';
    nombre.textContent = (!vacio && participante.nombre) ? participante.nombre : 'Por definir';

    const detalle = document.createElement('span');
    detalle.className = 'bracket-detail';
    detalle.textContent = (!vacio && participante.detalle) ? participante.detalle : 'Ganador pendiente';

    slot.append(nombre, detalle);
    return slot;
}

function renderSelector(datos) {
    const contenedor = porId('selector-modalidades');
    contenedor.innerHTML = '';

    if (datos.modalidades.length <= 1) {
        const etiqueta = document.createElement('span');
        etiqueta.className = 'badge text-bg-danger text-uppercase letter-spacing-1';
        etiqueta.textContent = datos.modalidad;
        contenedor.appendChild(etiqueta);
        return;
    }

    datos.modalidades.forEach((modalidad) => {
        const boton = document.createElement('button');
        boton.type = 'button';
        boton.className = 'btn btn-sm text-uppercase fw-bold ' +
            (modalidad.clave === datos.modalidadClave ? 'btn-danger' : 'btn-outline-danger');
        boton.textContent = modalidad.nombre;
        boton.addEventListener('click', () => cargar(modalidad.clave));
        contenedor.appendChild(boton);
    });
}

function renderAlerta(datos) {
    const contenedor = porId('alerta');
    contenedor.innerHTML = '';

    let clase = 'alert-secondary';
    let mensaje = '';

    if (datos.registrados === 0) {
        clase = 'alert-warning';
        mensaje = 'Todavía no hay equipos inscritos en esta modalidad. El bracket muestra 8 espacios y se llenará automáticamente cuando se inscriban.';
    } else if (datos.excedidos > 0) {
        clase = 'alert-warning';
        mensaje = 'Hay ' + datos.reales + ' inscripciones reales, pero el bracket admite un máximo de ' +
            datos.limite + '. Se muestran ' + datos.limite + ' participantes.';
    } else if (!datos.sorteoGuardado) {
        mensaje = 'Hay ' + datos.registrados + ' inscrito(s). El orden se sorteará cuando el administrador lo indique.';
    } else if (datos.registrados < datos.tamano) {
        mensaje = 'Hay ' + datos.registrados + ' de ' + datos.tamano +
            ' espacios ocupados. Los cupos faltantes se muestran como “Por definir”.';
    } else {
        clase = 'alert-success';
        mensaje = 'Bracket completo con ' + datos.registrados + ' participantes (máximo ' +
            datos.limite + ').';
    }

    const alerta = document.createElement('div');
    alerta.className = 'alert ' + clase + ' py-2';
    alerta.setAttribute('role', 'alert');
    alerta.textContent = mensaje;
    contenedor.appendChild(alerta);
}

async function elegirGanador(ronda, partido, ganador) {
    const cuerpo = new URLSearchParams({
        juego: datosActuales.juegoClave,
        modalidad: datosActuales.modalidadClave,
        ronda: String(ronda),
        partido: String(partido),
        ganador: ganador
    });
    try {
        const respuesta = await fetch('http://localhost:3000/api/bracket/ganador', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: cuerpo
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) throw new Error(datos.mensaje || 'No se pudo guardar el ganador');
        await cargar(datosActuales.modalidadClave);
    } catch (error) {
        window.alert(error.message || 'No se pudo guardar el ganador');
    }
}

function renderBracket(datos) {
    const contenedor = porId('bracket');
    contenedor.innerHTML = '';

    datos.rondas.forEach((ronda, indiceRonda) => {
        const columna = document.createElement('div');
        columna.className = 'bracket-round';

        const titulo = document.createElement('h3');
        titulo.className = 'bracket-round-title';
        titulo.textContent = ronda.titulo;
        columna.appendChild(titulo);

        const partidos = document.createElement('div');
        partidos.className = 'bracket-matches';

        ronda.partidos.forEach((partido, indicePartido) => {
            const tarjeta = document.createElement('div');
            tarjeta.className = 'bracket-match';

            const etiqueta = document.createElement('span');
            etiqueta.className = 'bracket-match-label';
            etiqueta.textContent = 'Partido ' + (indicePartido + 1);
            tarjeta.appendChild(etiqueta);
            tarjeta.appendChild(crearSlot(partido.a, partido.ganador));
            tarjeta.appendChild(crearSlot(partido.b, partido.ganador));

            if (esAdmin && !partido.a.vacio && !partido.b.vacio) {
                const opciones = document.createElement('div');
                opciones.className = 'd-flex flex-wrap gap-1 mt-2';
                [partido.a.nombre, partido.b.nombre].forEach((nombre) => {
                    const boton = document.createElement('button');
                    boton.type = 'button';
                    boton.className = 'btn btn-sm ' +
                        (partido.ganador === nombre ? 'btn-success' : 'btn-outline-success');
                    boton.textContent = partido.ganador === nombre ? '✓ ' + nombre : 'Elegir ' + nombre;
                    boton.addEventListener('click', () =>
                        elegirGanador(indiceRonda, indicePartido, nombre));
                    opciones.appendChild(boton);
                });
                tarjeta.appendChild(opciones);
            }

            partidos.appendChild(tarjeta);
        });

        columna.appendChild(partidos);
        contenedor.appendChild(columna);
    });

    const campeon = document.createElement('div');
    campeon.className = 'bracket-round bracket-champion';

    const tituloCampeon = document.createElement('h3');
    tituloCampeon.className = 'bracket-round-title';
    tituloCampeon.textContent = 'Campeón';

    const tarjetaCampeon = document.createElement('div');
    tarjetaCampeon.className = 'champion-card';
    tarjetaCampeon.innerHTML = '<div class="icono" aria-hidden="true">🏆</div>' +
        '<div class="bracket-name">' + (datos.campeon || 'Por definir') + '</div>' +
        '<div class="bracket-detail">' + (datos.campeon ? 'Campeón del torneo' : 'Se define en la final') + '</div>';

    campeon.append(tituloCampeon, tarjetaCampeon);
    contenedor.appendChild(campeon);
}

async function cargar(modalidadElegida) {
    modalidadClave = modalidadElegida || modalidadClave;

    const url = new URL(API);
    url.searchParams.set('juego', juegoClave);
    if (modalidadClave) {
        url.searchParams.set('modalidad', modalidadClave);
    }
    url.searchParams.set('t', Date.now());

    porId('cargando').classList.remove('d-none');
    porId('btn-sortear').disabled = true;

    try {
        const respuesta = await fetch(url.toString(), { credentials: 'include', cache: 'no-store' });
        const datos = await respuesta.json();

        if (!respuesta.ok || !datos.ok) {
            throw new Error(datos.mensaje || 'No se pudo cargar el bracket');
        }

        datosActuales = datos;
        modalidadClave = datos.modalidadClave;

        const nuevaUrl = new URL(window.location.href);
        nuevaUrl.searchParams.set('juego', datos.juegoClave);
        nuevaUrl.searchParams.set('modalidad', datos.modalidadClave);
        history.replaceState(null, '', nuevaUrl);

        porId('subtitulo').textContent = datos.juego + ' · ' + datos.modalidad;
        const formato = datos.cuposPorEquipo === 1
            ? '1 jugador por equipo'
            : datos.cuposPorEquipo + ' jugadores por equipo';
        porId('resumen').textContent = datos.registrados + ' inscrito(s) · bracket de ' +
            datos.tamano + ' · ' + formato;

        renderSelector(datos);
        renderAlerta(datos);
        renderBracket(datos);
    } catch (error) {
        porId('bracket').innerHTML = '';
        porId('alerta').innerHTML = '';
        const alerta = document.createElement('div');
        alerta.className = 'alert alert-danger';
        alerta.setAttribute('role', 'alert');
        alerta.textContent = error.message || 'No se pudo cargar el bracket.';
        porId('alerta').appendChild(alerta);
        porId('subtitulo').textContent = 'Error al cargar';
    } finally {
        porId('cargando').classList.add('d-none');
        porId('btn-sortear').disabled = false;
    }
}

async function accionAdmin(ruta, exito) {
    const cuerpo = new URLSearchParams({
        juego: datosActuales ? datosActuales.juegoClave : juegoClave,
        modalidad: datosActuales ? datosActuales.modalidadClave : modalidadClave
    });
    try {
        const respuesta = await fetch('http://localhost:3000' + ruta, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: cuerpo
        });
        const datos = await respuesta.json();
        if (!respuesta.ok || !datos.ok) throw new Error(datos.mensaje || exito);
        await cargar(datosActuales ? datosActuales.modalidadClave : modalidadClave);
    } catch (error) {
        window.alert(error.message || 'No se pudo completar la acción');
    }
}

// Configura los controles que solo puede usar el administrador.
function configurarAdmin(datosSesion) {
    esAdmin = Boolean(datosSesion.esAdmin);
    const barra = porId('btn-sortear').parentElement;
    if (!esAdmin) {
        barra.classList.add('d-none');
        return;
    }
    const reiniciar = document.createElement('button');
    reiniciar.type = 'button';
    reiniciar.className = 'btn btn-outline-secondary btn-sm text-uppercase fw-bold';
    reiniciar.textContent = 'Reiniciar resultados';
    reiniciar.addEventListener('click', () => accionAdmin('/api/bracket/reiniciar', 'No se pudo reiniciar'));
    barra.appendChild(reiniciar);
}

porId('btn-sortear').addEventListener('click', () => accionAdmin('/api/bracket/sortear', 'No se pudo sortear'));

// Carga primero la sesión para saber si muestra los controles de administrador.
fetch('http://localhost:3000/api/session', { credentials: 'include' })
    .then((respuesta) => respuesta.json())
    .then(configurarAdmin)
    .catch(() => configurarAdmin({ esAdmin: false }))
    .finally(() => cargar(modalidadClave));
