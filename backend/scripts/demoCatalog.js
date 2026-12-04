const { randomBytes } = require('node:crypto');
const { mkdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Event = require('../models/Event');
const { Post } = require('../models/Post');
const User = require('../models/User');

const { EJSON } = mongoose.mongo.BSON;
const localUri = 'mongodb://127.0.0.1:27017/voyproject_local';
const defaultFile = path.resolve(__dirname, '../../.runtime/voy-demo-catalog.json');
const organizerId = new mongoose.Types.ObjectId('00000000000000000000d001');
const organizer = { _id: organizerId, nombre: 'VOY Demo Universitaria', username: 'voy.demo', role: 'producer' };
const artistFields = 'nombre nombreArtistico username avatar avatarUrl fotoPerfil bio lema ubicacion generosMusicales avatarColor bannerGradiente bannerColor bannerImagen redesSociales.instagram redesSociales.spotify redesSociales.youtube redesSociales.web createdAt';
const eventFields = 'nombre imagen generos fecha hora lugar location precio descripcion informacionAdicional artistas stock capacidadTotal destacado estadoPublicacion createdAt updatedAt';
const postFields = 'author text images poll.question poll.options createdAt updatedAt';

async function exportCatalog(filename) {
  await mongoose.connect(localUri, { serverSelectionTimeoutMS: 5000 });
  const artists = await User.find({ role: 'artist', perfilPublico: { $ne: false }, isSuspended: { $ne: true } })
    .select(artistFields).lean();
  if (!artists.length) throw new Error('La base local no tiene perfiles de artista públicos.');
  const artistIds = artists.map(artist => artist._id);
  const artistIdStrings = new Set(artistIds.map(String));
  const [events, posts] = await Promise.all([
    Event.find({ estadoPublicacion: { $ne: 'PAUSADO' } }).select(eventFields).lean(),
    Post.find({ author: { $in: artistIds } }).select(postFields).lean()
  ]);
  const catalog = {
    version: 1,
    artists,
    events: events.map(event => ({
      ...event,
      // Se conservan los nombres del lineup, incluidas las bandas sin perfil público.
      artistas: (event.artistas || []).map(({ usuario, ...artist }) => ({
        ...artist,
        ...(artistIdStrings.has(String(usuario)) && { usuario })
      }))
    })),
    posts
  };
  await mkdir(path.dirname(filename), { recursive: true });
  await writeFile(filename, EJSON.stringify(catalog), { flag: 'wx' });
  return catalog;
}

function insertMissing(Model, documents) {
  if (!documents.length) return Promise.resolve(null);
  return Model.bulkWrite(documents.map(document => ({
    updateOne: {
      filter: { _id: document._id },
      update: { $setOnInsert: document },
      upsert: true,
      timestamps: false
    }
  })));
}

function demoEmail(user) {
  return `demo-${user._id}@voy.example`;
}

async function importCatalog(filename) {
  const catalog = EJSON.parse(await readFile(filename, 'utf8'));
  if (catalog.version !== 1 || !Array.isArray(catalog.artists) || !Array.isArray(catalog.events) || !Array.isArray(catalog.posts)) {
    throw new Error('El archivo no es un catálogo de VOY válido.');
  }
  if (!process.env.DEMO_MONGO_URI) throw new Error('Configurá DEMO_MONGO_URI para la base de la demo.');
  await mongoose.connect(process.env.DEMO_MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  if (!['voy_demo', 'voy_demo_artistas'].includes(mongoose.connection.name)) {
    throw new Error('La importación solo admite las bases voy_demo y voy_demo_artistas.');
  }

  const accounts = [organizer, ...catalog.artists.map(artist => ({ ...artist, role: 'artist' }))];
  const existing = await User.find({
    $or: [
      { _id: { $in: accounts.map(user => user._id) } },
      { username: { $in: accounts.map(user => user.username).filter(Boolean) } },
      { email: { $in: accounts.map(demoEmail) } }
    ]
  }).select('username email role').lean();
  const byId = new Map(existing.map(user => [String(user._id), user]));
  for (const user of accounts) {
    const stored = byId.get(String(user._id));
    if (stored && (stored.username !== user.username || stored.role !== user.role)) {
      throw new Error(`El ID de ${user.nombre} ya corresponde a otra cuenta en la demo.`);
    }
    if (existing.some(record => !record._id.equals(user._id) &&
      (record.email === demoEmail(user) || (user.username && record.username === user.username)))) {
      throw new Error(`Ya hay otra cuenta con los datos de ${user.nombre} en la demo.`);
    }
  }

  const missing = [];
  for (const user of accounts) {
    if (byId.has(String(user._id))) continue;
    const password = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
    missing.push({ ...user, email: demoEmail(user), password, perfilPublico: true });
  }
  await insertMissing(User, missing);
  await insertMissing(Event, catalog.events.map(event => ({ ...event, creador: organizerId, comentarios: [] })));
  await insertMissing(Post, catalog.posts.map(post => ({
    ...post, reactions: [],
    ...(post.poll && { poll: { question: post.poll.question, options: post.poll.options, votes: [] } })
  })));
  return catalog;
}

async function main() {
  const [action, argument, ...extra] = process.argv.slice(2);
  if (!['export', 'import'].includes(action) || extra.length) {
    throw new Error('Uso: node backend/scripts/demoCatalog.js <export|import> [archivo]');
  }
  const filename = argument ? path.resolve(argument) : defaultFile;
  try {
    const catalog = action === 'export' ? await exportCatalog(filename) : await importCatalog(filename);
    console.log(`${catalog.artists.length} artistas, ${catalog.events.length} eventos y ${catalog.posts.length} publicaciones · ${filename}`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(error.code === 'EEXIST' ? 'El archivo ya existe. Elegí un nombre distinto para la exportación.' : error.message);
  process.exitCode = 1;
});
