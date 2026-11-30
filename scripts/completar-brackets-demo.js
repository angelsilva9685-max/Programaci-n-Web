// ============================================================
// Completa los brackets con inscripciones de demostración.
//
// - Conserva las inscripciones reales que ya existen.
// - Agrega solo las que faltan para llegar a 8 por modalidad.
// - Las filas de demostración se reconocen porque su usuario
//   empieza con "demo_bracket_".
//
// Uso:
//   node scripts/completar-brackets-demo.js
//   node scripts/completar-brackets-demo.js --limpiar
// ============================================================
const mysql = require('mysql2/promise');

const PREFIJO = 'demo_bracket_';
const META = 8;

const MODALIDADES = [
    {
        juego: 'fortnite',
        modalidad: 'fortnite-solos',
        cupos: 1,
        participantes: [
            { equipo: 'Solo Ghost', capitan: 'Ghost', integrantes: [] },
            { equipo: 'Solo Vortex', capitan: 'Vortex', integrantes: [] },
            { equipo: 'Solo Nova', capitan: 'Nova', integrantes: [] },
            { equipo: 'Solo Blaze', capitan: 'Blaze', integrantes: [] },
            { equipo: 'Solo Frost', capitan: 'Frost', integrantes: [] },
            { equipo: 'Solo Raven', capitan: 'Raven', integrantes: [] },
            { equipo: 'Solo Nitro', capitan: 'Nitro', integrantes: [] },
            { equipo: 'Solo Pulse', capitan: 'Pulse', integrantes: [] }
        ]
    },
    {
        juego: 'fortnite',
        modalidad: 'fortnite-duos',
        cupos: 2,
        participantes: [
            { equipo: 'Neon Wolves', capitan: 'NeonWolf', integrantes: ['WolfPack'] },
            { equipo: 'Crimson Duo', capitan: 'CrimsonX', integrantes: ['RedArrow'] },
            { equipo: 'Storm Pair', capitan: 'StormEye', integrantes: ['Thunder'] },
            { equipo: 'Pixel Hunters', capitan: 'PixelKing', integrantes: ['ByteMe'] },
            { equipo: 'Dark Echo', capitan: 'DarkEcho', integrantes: ['EchoTwo'] },
            { equipo: 'Turbo Twins', capitan: 'TurboMax', integrantes: ['TurboJet'] },
            { equipo: 'Iron Wing', capitan: 'IronFist', integrantes: ['WingMan'] },
            { equipo: 'Lava Duo', capitan: 'LavaCore', integrantes: ['Magma'] }
        ]
    },
    {
        juego: 'fortnite',
        modalidad: 'fortnite-squad',
        cupos: 4,
        participantes: [
            { equipo: 'Red Squad', capitan: 'RedLeader', integrantes: ['RedTwo', 'RedThree', 'RedFour'] },
            { equipo: 'Phantom Four', capitan: 'PhantomLead', integrantes: ['Phantom2', 'Phantom3', 'Phantom4'] },
            { equipo: 'Nova Squad', capitan: 'NovaLead', integrantes: ['Nova2', 'Nova3', 'Nova4'] },
            { equipo: 'Titan Squad', capitan: 'TitanLead', integrantes: ['Titan2', 'Titan3', 'Titan4'] },
            { equipo: 'Venom Squad', capitan: 'VenomLead', integrantes: ['Venom2', 'Venom3', 'Venom4'] },
            { equipo: 'Apex Squad', capitan: 'ApexLead', integrantes: ['Apex2', 'Apex3', 'Apex4'] },
            { equipo: 'Fury Squad', capitan: 'FuryLead', integrantes: ['Fury2', 'Fury3', 'Fury4'] },
            { equipo: 'Zero Squad', capitan: 'ZeroLead', integrantes: ['Zero2', 'Zero3', 'Zero4'] }
        ]
    },
    {
        juego: 'counter-strike',
        modalidad: 'cs-5v5',
        cupos: 5,
        participantes: [
            { equipo: 'Team Alpha', capitan: 'AlphaLead', integrantes: ['Alpha2', 'Alpha3', 'Alpha4', 'Alpha5'] },
            { equipo: 'Team Bravo', capitan: 'BravoLead', integrantes: ['Bravo2', 'Bravo3', 'Bravo4', 'Bravo5'] },
            { equipo: 'Team Charlie', capitan: 'CharlieLead', integrantes: ['Charlie2', 'Charlie3', 'Charlie4', 'Charlie5'] },
            { equipo: 'Team Delta', capitan: 'DeltaLead', integrantes: ['Delta2', 'Delta3', 'Delta4', 'Delta5'] },
            { equipo: 'Team Echo', capitan: 'EchoLead', integrantes: ['Echo2', 'Echo3', 'Echo4', 'Echo5'] },
            { equipo: 'Team Foxtrot', capitan: 'FoxtrotLead', integrantes: ['Foxtrot2', 'Foxtrot3', 'Foxtrot4', 'Foxtrot5'] },
            { equipo: 'Team Golf', capitan: 'GolfLead', integrantes: ['Golf2', 'Golf3', 'Golf4', 'Golf5'] },
            { equipo: 'Team Hotel', capitan: 'HotelLead', integrantes: ['Hotel2', 'Hotel3', 'Hotel4', 'Hotel5'] }
        ]
    },
    {
        juego: 'mobile-legends',
        modalidad: 'ml-5v5',
        cupos: 5,
        participantes: [
            { equipo: 'Lunar Five', capitan: 'LunarLead', integrantes: ['Lunar2', 'Lunar3', 'Lunar4', 'Lunar5'] },
            { equipo: 'Solar Five', capitan: 'SolarLead', integrantes: ['Solar2', 'Solar3', 'Solar4', 'Solar5'] },
            { equipo: 'Mystic Five', capitan: 'MysticLead', integrantes: ['Mystic2', 'Mystic3', 'Mystic4', 'Mystic5'] },
            { equipo: 'Dragon Five', capitan: 'DragonLead', integrantes: ['Dragon2', 'Dragon3', 'Dragon4', 'Dragon5'] },
            { equipo: 'Shadow Five', capitan: 'ShadowLead', integrantes: ['Shadow2', 'Shadow3', 'Shadow4', 'Shadow5'] },
            { equipo: 'Tiger Five', capitan: 'TigerLead', integrantes: ['Tiger2', 'Tiger3', 'Tiger4', 'Tiger5'] },
            { equipo: 'Phoenix Five', capitan: 'PhoenixLead', integrantes: ['Phoenix2', 'Phoenix3', 'Phoenix4', 'Phoenix5'] },
            { equipo: 'Storm Five', capitan: 'StormLead', integrantes: ['Storm2', 'Storm3', 'Storm4', 'Storm5'] }
        ]
    },
    {
        juego: 'left-4-dead',
        modalidad: 'l4d-squad4',
        cupos: 4,
        participantes: [
            { equipo: 'Survivors Alpha', capitan: 'AlphaSurvivor', integrantes: ['Alpha2', 'Alpha3', 'Alpha4'] },
            { equipo: 'Survivors Bravo', capitan: 'BravoSurvivor', integrantes: ['Bravo2', 'Bravo3', 'Bravo4'] },
            { equipo: 'Survivors Charlie', capitan: 'CharlieSurvivor', integrantes: ['Charlie2', 'Charlie3', 'Charlie4'] },
            { equipo: 'Survivors Delta', capitan: 'DeltaSurvivor', integrantes: ['Delta2', 'Delta3', 'Delta4'] },
            { equipo: 'Survivors Echo', capitan: 'EchoSurvivor', integrantes: ['Echo2', 'Echo3', 'Echo4'] },
            { equipo: 'Survivors Foxtrot', capitan: 'FoxtrotSurvivor', integrantes: ['Foxtrot2', 'Foxtrot3', 'Foxtrot4'] },
            { equipo: 'Survivors Golf', capitan: 'GolfSurvivor', integrantes: ['Golf2', 'Golf3', 'Golf4'] },
            { equipo: 'Survivors Hotel', capitan: 'HotelSurvivor', integrantes: ['Hotel2', 'Hotel3', 'Hotel4'] }
        ]
    }
];

function claveDemo(juego, modalidad, indice) {
    const corto = {
        'fortnite-solos': 'ft_solo',
        'fortnite-duos': 'ft_duo',
        'fortnite-squad': 'ft_squad',
        'cs-5v5': 'cs',
        'ml-5v5': 'ml',
        'l4d-squad4': 'l4d'
    }[modalidad] || modalidad.replace(/[^a-z0-9]+/gi, '_');
    return `${PREFIJO}${corto}_${String(indice + 1).padStart(2, '0')}`;
}

async function main() {
    const limpiar = process.argv.includes('--limpiar');
    const db = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: process.env.DB_PASSWORD || '1234567890',
        database: 'login'
    });

    const [borrados] = await db.query('DELETE FROM inscripciones WHERE usuario LIKE ?', [PREFIJO + '%']);
    console.log(`Filas de demostración eliminadas: ${borrados.affectedRows}`);

    if (limpiar) {
        const [filas] = await db.query(
            'SELECT juego, modalidad, COUNT(*) AS total FROM inscripciones GROUP BY juego, modalidad ORDER BY juego, modalidad'
        );
        console.log('\nConteo actual:');
        console.table(filas);
        await db.end();
        return;
    }

    for (const grupo of MODALIDADES) {
        const [[conteo]] = await db.query(
            'SELECT COUNT(*) AS total FROM inscripciones WHERE juego = ? AND modalidad = ?',
            [grupo.juego, grupo.modalidad]
        );
        const existentes = Number(conteo.total);
        const faltan = Math.max(0, META - existentes);

        if (faltan === 0) {
            console.log(`\n${grupo.juego} / ${grupo.modalidad}: ya tiene ${existentes}, no se agrega nada.`);
            continue;
        }

        let insertados = 0;
        for (let i = 0; i < grupo.participantes.length && insertados < faltan; i++) {
            const p = grupo.participantes[i];
            const usuario = claveDemo(grupo.juego, grupo.modalidad, i);
            const correo = `${usuario}@vsgame.test`;

            try {
                await db.query(
                    `INSERT INTO inscripciones
                        (usuario, juego, modalidad, equipo, nombre_capitan, nickname_capitan,
                         correo, contacto, cupos, integrantes)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        usuario,
                        grupo.juego,
                        grupo.modalidad,
                        p.equipo,
                        p.capitan,
                        p.capitan,
                        correo,
                        'Datos de demostración',
                        grupo.cupos,
                        JSON.stringify(p.integrantes)
                    ]
                );
                insertados++;
            } catch (error) {
                if (error.code === 'ER_DUP_ENTRY') {
                    console.warn(`  Aviso: "${p.equipo}" ya existe; se omite.`);
                    continue;
                }
                throw error;
            }
        }

        console.log(`\n${grupo.juego} / ${grupo.modalidad}: existían ${existentes}, se agregaron ${insertados}.`);
    }

    const [filas] = await db.query(
        'SELECT juego, modalidad, COUNT(*) AS total FROM inscripciones GROUP BY juego, modalidad ORDER BY juego, modalidad'
    );
    console.log('\nConteo final:');
    console.table(filas);

    await db.end();
}

main().catch((error) => {
    console.error('Error al completar los brackets:', error);
    process.exit(1);
});
