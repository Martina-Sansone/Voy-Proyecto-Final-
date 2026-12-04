const { Types: { ObjectId } } = require('mongoose');
const Event = require('../models/Event');
const User = require('../models/User');

const ARTIST_POPULATE_FIELDS = 'nombre nombreArtistico username avatar avatarUrl fotoPerfil avatarColor bannerImagen bannerGradiente bannerColor lema bio role rol redesSociales perfilPublico isSuspended';

const localDateTime = (now = new Date()) =>
  now.toLocaleString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).slice(0, 16);

const isPublished = event => !['PAUSADO', 'CANCELADO'].includes(event.estadoPublicacion);

const eventDateTime = ({ fecha, hora }) => `${fecha.toISOString().slice(0, 10)} ${hora.padStart(5, '0')}`;

const isUpcomingEvent = (event, now = new Date()) =>
  isPublished(event) && eventDateTime(event) >= localDateTime(now);

const validateEventSchedule = (rawDate, hora) => {
  const fecha = rawDate instanceof Date || typeof rawDate === 'string' ? new Date(rawDate) : new Date(NaN);
  if (Number.isNaN(fecha.getTime()) || (typeof rawDate === 'string' && rawDate.slice(0, 10) !== fecha.toISOString().slice(0, 10))) {
    throw new Error('Ingresá una fecha válida para el evento.');
  }
  if (typeof hora !== 'string' || !/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(hora)) {
    throw new Error('Ingresá una hora válida para el evento.');
  }
  if (eventDateTime({ fecha, hora }) <= localDateTime()) {
    throw new Error('La fecha y hora del evento deben ser futuras, no pueden estar en el pasado.');
  }
};

const getArtistEvents = async (artistId) => {
  const events = await Event.find({
    'artistas.usuario': artistId,
    estadoPublicacion: { $ne: 'PAUSADO' }
  }).select('nombre imagen fecha hora lugar precio generos artistas estadoPublicacion stock capacidadTotal')
    .sort({ fecha: 1, hora: 1, _id: 1 });

  const upcoming = [];
  const other = [];
  const now = new Date();
  for (const event of events) {
    (isUpcomingEvent(event, now) ? upcoming : other).push(event);
  }
  return { upcoming, other: other.reverse() };
};

const validateArtistLinks = async (artists) => {
  if (!Array.isArray(artists)) throw new Error('El Lineup debe ser una lista.');
  const ids = [...new Set(artists.map(artist => artist?.usuario).filter(Boolean))];
  if (ids.some(id => typeof id !== 'string' || !ObjectId.isValid(id))) {
    throw new Error('El perfil vinculado de un artista no es válido.');
  }
  if (!ids.length) return;
  const count = await User.countDocuments({ _id: { $in: ids }, role: 'artist' });
  if (count !== ids.length) throw new Error('Uno de los perfiles vinculados ya no corresponde a un artista.');
};

const fetchEventsWithFilter = async (queryParams) => {
  const { genero, lugar, fecha, limit, artist, maxPrice } = queryParams;
  let filter = {};

  if (genero) {
    const generosArray = genero.split(',').map(g => g.trim());
    filter.generos = { $in: generosArray.map(g => new RegExp(`^${g}$`, 'i')) };
  }

  if (lugar) {
    filter.lugar = new RegExp(lugar, 'i');
  }

  if (artist) {
    filter['artistas.nombre'] = new RegExp(artist, 'i');
  }

  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' });
  const startOfToday = new Date(today + 'T00:00:00.000Z');
  filter.fecha = { $gte: startOfToday };
  if (fecha) {
    const parsedDate = new Date(fecha);
    if (!isNaN(parsedDate.getTime())) {
      const startOfDay = new Date(fecha);
      startOfDay.setUTCHours(0, 0, 0, 0);
      const endOfDay = new Date(fecha);
      endOfDay.setUTCHours(23, 59, 59, 999);
      filter.fecha = { $gte: startOfDay > startOfToday ? startOfDay : startOfToday, $lte: endOfDay };
    }
  }

  if (maxPrice) {
    filter.precio = { $lte: Number(maxPrice) };
  }

  filter.estadoPublicacion = { $nin: ['PAUSADO', 'CANCELADO'] };

  let query = Event.find(filter)
    .sort({ fecha: 1 })
    .populate('creador', 'nombre username avatar')
    .populate('artistas.usuario', ARTIST_POPULATE_FIELDS);

  const parsedLimit = parseInt(limit);
  if (!isNaN(parsedLimit) && parsedLimit > 0) {
    query = query.limit(parsedLimit);
  }

  return await query;
};

const findEventById = async (id) => {
  if (!ObjectId.isValid(id)) return null;
  return await Event.findById(id)
    .populate('creador', 'nombre username avatar')
    .populate('artistas.usuario', ARTIST_POPULATE_FIELDS)
    .populate('comentarios.usuario', 'nombre username avatar avatarUrl fotoPerfil avatarColor role rol');
};

module.exports = {
  fetchEventsWithFilter,
  findEventById,
  getArtistEvents,
  isUpcomingEvent,
  validateEventSchedule,
  validateArtistLinks
};
