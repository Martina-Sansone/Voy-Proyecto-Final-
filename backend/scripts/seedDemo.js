const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Event = require('../models/Event');

const demoEvents = [
  {
    id: '00000000000000000000d011',
    nombre: 'Sesión VOY — Demo universitaria',
    imagen: '/flyer-sabbath-fest.png',
    generos: ['Rock', 'Indie'],
    dias: 30,
    hora: '22:00',
    precio: 6000,
    capacidadTotal: 100,
    destacado: true,
  },
  {
    id: '00000000000000000000d012',
    nombre: 'Los Días No Vividos',
    imagen: '/flyer-las-cosas-inexplicables.png',
    generos: ['Post-Hardcore', 'Emo', 'Screamo'],
    artistas: ['Lacrifagia', 'Para Salir de la Oscuridad', 'Las Cosas Inexplicables'],
    dias: 5,
    hora: '21:00',
    precio: 2500,
    capacidadTotal: 70,
    destacado: true,
  },
  {
    id: '00000000000000000000d013',
    nombre: 'Sabbath Fest, Edición Tucumán',
    imagen: '/flyer-sabbath-fest.png',
    generos: ['Metal', 'Stoner', 'Doom'],
    artistas: ['Lacrifagia', 'Las Maldiciones', 'Danny Proyectil'],
    dias: 12,
    hora: '21:00',
    precio: 5000,
    capacidadTotal: 150,
    destacado: true,
  },
  {
    id: '00000000000000000000d014',
    nombre: 'New Direction Show',
    imagen: '/flyer-danny-proyectil.png',
    generos: ['Post-Punk', 'Grunge', 'Alternativo'],
    artistas: ['Danny Proyectil', 'Entre Penumbras', 'Lacrifagia'],
    dias: 19,
    hora: '22:00',
    precio: 3500,
    capacidadTotal: 80,
    destacado: true,
  },
  {
    id: '00000000000000000000d015',
    nombre: 'Para Salir de la Oscuridad, Lacrifagia',
    imagen: '/flyer-lacrifagia.png',
    generos: ['Post-Hardcore', 'Emotional Hardcore', 'Rock Alternativo'],
    artistas: ['Lacrifagia', 'Para Salir de la Oscuridad', 'Corpúsculos de Krause'],
    dias: 26,
    hora: '21:00',
    precio: 4500,
    capacidadTotal: 120,
    destacado: false,
  },
];

async function seedDemo() {
  if (mongoose.connection.name !== 'voy_demo') {
    throw new Error('SEED_DEMO requiere una base llamada voy_demo.');
  }

  const producerId = '00000000000000000000d001';
  // El organizador se usa para atribuir el evento. Su contraseña no se publica.
  const password = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
  await User.updateOne({ _id: producerId }, {
    $setOnInsert: {
      nombre: 'VOY Demo Universitaria',
      email: 'organizador-demo@voy.example',
      username: 'voy.demo',
      role: 'producer',
      password,
    },
  }, { upsert: true, runValidators: true });

  const now = new Date();
  for (const { id, dias, artistas = [], ...datos } of demoEvents) {
    const fecha = new Date(now);
    fecha.setUTCDate(fecha.getUTCDate() + dias);
    fecha.setUTCHours(22, 0, 0, 0);

    await Event.updateOne({ _id: id }, {
      $setOnInsert: {
        ...datos,
        descripcion: 'Evento ficticio de la demo universitaria. La fecha, la programación y las entradas son ilustrativas.',
        fecha,
        lugar: 'San Miguel de Tucumán — sede ficticia',
        stock: datos.capacidadTotal,
        artistas: artistas.map((nombre, indice) => ({ nombre, headliner: indice === 0 })),
        creador: producerId,
        createdAt: now,
        updatedAt: now,
      },
    }, { upsert: true, runValidators: true, timestamps: false });
  }

  console.log('Datos de demostración disponibles en voy_demo.');
}

module.exports = seedDemo;
