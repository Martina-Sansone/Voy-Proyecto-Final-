const path = require('node:path');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Event = require('../models/Event');
const Order = require('../models/Order');
const { Post } = require('../models/Post');
const generateToken = require('../utils/generateToken');

const password = 'ClaveQA123!';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZigAAAAASUVORK5CYII=', 'base64');
const missingId = '000000000000000000000001';
const buyer = { nombre: 'Ana', apellido: 'Prueba', email: 'fan@example.invalid', dni: '12345678' };

function day(offset) {
  return new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
}

function eventData(overrides = {}) {
  return {
    nombre: 'Festival QA', fecha: day(7), hora: '22:00', lugar: 'Sala Norte',
    descripcion: 'Festival de prueba', generos: ['Rock'], precio: 1000,
    capacidadTotal: 5, stock: 5, coordinates: [-65.2, -26.8], ...overrides
  };
}

async function startFixture({ providerConfig = {} } = {}) {
  const settings = {
    NODE_ENV: 'test', JWT_SECRET: randomBytes(32).toString('hex'), ALLOWED_ORIGINS: '',
    GOOGLE_CLIENT_ID: '', MP_ACCESS_TOKEN: '', FRONTEND_URL: '',
    CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '',
    ...providerConfig
  };
  const saved = Object.fromEntries(Object.keys(settings).map(key => [key, process.env[key]]));
  Object.assign(process.env, settings);
  let mongo;
  let server;
  async function close() {
    try {
      if (server) await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    } finally {
      try {
        await mongoose.disconnect();
      } finally {
        try {
          if (mongo) await mongo.stop();
        } finally {
          for (const [key, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
          }
        }
      }
    }
  }
  try {
    mongo = await MongoMemoryReplSet.create({
      binary: { version: '8.0.16', downloadDir: path.resolve(__dirname, '../../.runtime/bin') },
      replSet: { ip: '127.0.0.1', count: 1, storageEngine: 'wiredTiger' }
    });
    await mongoose.connect(mongo.getUri('voy_suite'));
    await Promise.all([User.init(), Event.init(), Order.init(), Post.init()]);
    const app = require('../server');
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const hash = await bcrypt.hash(password, 4);

    async function reset() {
      await Promise.all([User, Event, Order, Post].map(model => model.deleteMany({})));
      const definitions = [
        ['fan', 'Fan QA', 'client'], ['other', 'Otro Fan QA', 'client'],
        ['producer', 'Productora QA', 'producer'], ['rival', 'Otra Productora QA', 'producer'],
        ['artist', 'Banda QA', 'artist'], ['guest', 'Otro Artista QA', 'artist'],
        ['private', 'Artista Privado QA', 'artist', { perfilPublico: false }],
        ['suspended', 'Suspendido QA', 'artist', { isSuspended: true }],
        ['admin', 'Admin QA', 'admin']
      ];
      // La API admite admins preexistentes aunque el esquema actual no los registra.
      const users = Object.fromEntries(definitions.map(([key, nombre, role, fields]) => [key, {
        _id: new mongoose.Types.ObjectId(), username: key, nombre, role,
        email: key + '@example.invalid', siguiendo: [], favoritos: [],
        generosMusicales: role === 'artist' ? ['Rock'] : [], ...fields
      }]));
      await User.collection.insertMany(Object.values(users).map(user => ({ ...user, password: hash })));
      for (const user of Object.values(users)) user.token = generateToken(user._id, user.role);
      const base = {
        creador: users.producer._id, artistas: [{ nombre: 'Banda QA', usuario: users.artist._id }],
        location: { type: 'Point', coordinates: [-65.2, -26.8] }, imagen: '/flyer-sabbath-fest.png'
      };
      const [paid, free, past, paused, soldOut] = await Event.create([
        { ...base, ...eventData() },
        { ...base, ...eventData({ nombre: 'Show Gratis QA', fecha: day(9), lugar: 'Sala Sur', generos: ['Punk'], precio: 0 }) },
        { ...base, ...eventData({ nombre: 'Show Pasado QA', fecha: day(-7) }) },
        { ...base, ...eventData({ nombre: 'Show Pausado QA', estadoPublicacion: 'PAUSADO' }) },
        { ...base, ...eventData({ nombre: 'Show Agotado QA', stock: 0 }) }
      ]);
      return { users, events: { paid, free, past, paused, soldOut } };
    }
    return { close, reset, url: 'http://127.0.0.1:' + server.address().port };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { startFixture, day, eventData, png, missingId, buyer, password };
