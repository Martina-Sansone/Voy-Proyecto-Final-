const { randomBytes } = require('node:crypto');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Event = require('../models/Event');

async function seedDemo() {
  if (mongoose.connection.name !== 'voy_demo') {
    throw new Error('SEED_DEMO requiere una base llamada voy_demo.');
  }

  const producerId = '00000000000000000000d001';
  const eventId = '00000000000000000000d011';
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

  const fecha = new Date();
  fecha.setUTCDate(fecha.getUTCDate() + 30);
  fecha.setUTCHours(22, 0, 0, 0);

  await Event.updateOne({ _id: eventId }, {
    $setOnInsert: {
      nombre: 'Sesión VOY — Demo universitaria',
      descripcion: 'Evento ficticio para recorrer el sitio y abrir el checkout de prueba.',
      imagen: '/flyer-sabbath-fest.png',
      generos: ['Rock', 'Indie'],
      fecha,
      hora: '22:00',
      lugar: 'San Miguel de Tucumán — sede ficticia',
      precio: 6000,
      capacidadTotal: 100,
      stock: 100,
      destacado: true,
      creador: producerId,
    },
  }, { upsert: true, runValidators: true });

  console.log('Datos de demostración disponibles en voy_demo.');
}

module.exports = seedDemo;
