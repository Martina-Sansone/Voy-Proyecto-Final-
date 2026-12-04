const { Types: { ObjectId } } = require('mongoose');
const User = require('../models/User');
const Event = require('../models/Event');
const { getArtistEvents } = require('../services/eventService');
const { findUserByIdWithSocial, findRegisteredArtists, findUserByUsernameOrId, findArtistDirectory } = require('../services/userService');

const SOCIAL_LINKS = {
  instagram: { label: 'Instagram', hosts: ['instagram.com', 'www.instagram.com'] },
  spotify: { label: 'Spotify', hosts: ['open.spotify.com', 'spotify.link'] },
  youtube: { label: 'YouTube', hosts: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'] },
  web: { label: 'Sitio web' }
};

const normalizeSocialLink = (network, value, role) => {
  if (typeof value !== 'string') return null;
  const link = value.trim();
  if (!link) return '';
  if (network === 'instagram' && /^@?[a-z0-9._]+$/i.test(link)) return link;
  const { hosts } = SOCIAL_LINKS[network];
  if (!/^https?:\/\/[^/\s]/i.test(link) || /\s/.test(link)) return null;
  try {
    const url = new URL(link);
    if (url.username || url.password) return null;
    if (network === 'spotify' && role === 'artist') {
      const artist = /^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?artist\/([a-zA-Z0-9]{22})\/?$/.exec(url.pathname);
      if (url.origin !== 'https://open.spotify.com' || !artist) return null;
      return `https://open.spotify.com/artist/${artist[1]}`;
    }
    if (hosts && (!hosts.includes(url.hostname) || url.port || url.pathname === '/')) return null;
    return url.href;
  } catch {
    return null;
  }
};

const getUserProfile = async (req, res) => {
  try {
    const user = await findUserByIdWithSocial(req.user._id);
    if (!user) {
      return res.status(401).json({ mensaje: 'No autorizado, usuario no encontrado' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener el perfil' });
  }
};

const getAllArtists = async (req, res) => {
  try {
    const artists = await findRegisteredArtists();
    res.json(artists);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener lista de artistas' });
  }
};

const getArtistDirectory = async (req, res) => {
  res.json(await findArtistDirectory(req.query, req.user));
};

const updateUserProfile = async (req, res) => {
  try {
    const whitelist = [
      'nombre',
      'nombreArtistico',
      'username',
      'perfilPublico',
      'avatar',
      'avatarUrl',
      'fotoPerfil',
      'artistasFavoritos',
      'recitalMemorable',
      'bio',
      'ubicacion',
      'redesSociales',
      'favoritos',
      'avatarColor',
      'bannerGradiente',
      'bannerColor',
      'bannerImagen',
      'lema',
      'generosMusicales',
      'vibeEnShows',
      'role',
      'onboardingCompleted'
    ];
    const updates = {};
    let filter = { _id: req.user._id };
    const startingArtistOnboarding = req.body.role === 'artist' && req.body.onboardingCompleted === false;

    for (const key of Object.keys(req.body)) {
      if (whitelist.includes(key)) {
        if (key === 'username') {
          const rawUsername = req.body.username;
          if (rawUsername === undefined || rawUsername === null || rawUsername.trim() === '') {
            if (req.user.username) {
              return res.status(400).json({ mensaje: 'El nombre de usuario es obligatorio.' });
            }
            // Si no tiene, no lo agregamos a updates para evitar guardar "" y causar conflicto de índice único
          } else {
            const cleanedUsername = rawUsername.trim().toLowerCase();
            
            if (!/^[a-zA-Z0-9._]+$/.test(cleanedUsername)) {
              return res.status(400).json({ mensaje: 'Nombre de usuario inválido. Solo letras, números, puntos y guión bajo.' });
            }

            const existingUser = await User.findOne({ username: cleanedUsername });
            if (existingUser && existingUser._id.toString() !== req.user._id.toString()) {
              return res.status(400).json({ mensaje: 'El nombre de usuario ya está en uso' });
            }
            
            updates[key] = cleanedUsername;
          }
        } else if (key === 'nombreArtistico') {
          if (req.user.role !== 'artist') {
            return res.status(403).json({ mensaje: 'El nombre artístico solo está disponible para cuentas de artista.' });
          }
          if (typeof req.body.nombreArtistico !== 'string') {
            return res.status(400).json({ mensaje: 'Ingresá un nombre artístico en formato de texto.' });
          }
          updates[key] = req.body.nombreArtistico;
        } else if (key === 'bio') {
          if (typeof req.body.bio !== 'string') {
            return res.status(400).json({ mensaje: 'Ingresá una biografía en formato de texto.' });
          }
          updates[key] = req.body.bio.trim();
        } else if (key === 'generosMusicales') {
          const genres = req.body.generosMusicales;
          if (!Array.isArray(genres) || genres.some(genre => typeof genre !== 'string')) {
            return res.status(400).json({ mensaje: 'Seleccioná uno o varios géneros musicales válidos.' });
          }
          const normalized = [...new Set(genres.map(genre => genre.trim()).filter(Boolean))];
          if (req.user.role === 'client' && normalized.length > 3 &&
              normalized.some(genre => !req.user.generosMusicales.includes(genre))) {
            return res.status(400).json({ mensaje: 'Podés seleccionar hasta 3 géneros musicales.' });
          }
          updates[key] = normalized;
        } else if (key === 'redesSociales') {
          const links = req.body.redesSociales;
          if (!links || typeof links !== 'object' || Array.isArray(links)) {
            return res.status(400).json({ mensaje: 'Ingresá enlaces de redes sociales válidos.' });
          }
          for (const [network, { label }] of Object.entries(SOCIAL_LINKS)) {
            if (!Object.hasOwn(links, network)) continue;
            const link = normalizeSocialLink(network, links[network], req.user.role);
            if (link === null) {
              if (network === 'spotify' && req.user.role === 'artist') {
                return res.status(400).json({ mensaje: 'Ingresá un enlace de perfil de artista de Spotify (https://open.spotify.com/artist/…).'});
              }
              return res.status(400).json({ mensaje: `Ingresá un enlace válido para ${label}.` });
            }
            updates[`redesSociales.${network}`] = link;
          }
          if (Object.hasOwn(links, 'spotifyTrack')) {
            if (typeof links.spotifyTrack !== 'string') {
              return res.status(400).json({ mensaje: 'Ingresá la pista de Spotify en formato de texto.' });
            }
            updates['redesSociales.spotifyTrack'] = links.spotifyTrack.trim();
          }
        } else if (key === 'role') {
          if (!['producer', 'client', 'artist'].includes(req.body.role)) {
            return res.status(400).json({ mensaje: 'El rol seleccionado no es válido.' });
          }
          if (req.body.role === req.user.role) continue;
          if (req.user.role !== 'client' || req.user.isSuspended ||
              (req.body.onboardingCompleted !== true && !startingArtistOnboarding)) {
            return res.status(403).json({ mensaje: 'El rol solo puede elegirse durante el registro.' });
          }
          filter = { ...filter, googleSub: { $type: 'string' }, onboardingCompleted: { $ne: true }, role: 'client' };
          updates[key] = req.body.role;
          if (startingArtistOnboarding) updates.onboardingCompleted = false;
        } else if (key === 'onboardingCompleted') {
          if (req.body.onboardingCompleted === true) updates[key] = true;
        } else {
          updates[key] = req.body[key];
        }
      }
    }

    if (req.user.role === 'artist' && req.user.onboardingCompleted === false && updates.onboardingCompleted) {
      const name = updates.nombreArtistico ?? req.user.nombreArtistico;
      const username = updates.username ?? req.user.username;
      if (!name?.trim() || !username || ['me', 'edit', '.', '..'].includes(username)) {
        return res.status(400).json({ mensaje: 'Ingresá un nombre artístico y un usuario público válido.' });
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ mensaje: 'No hay campos válidos para actualizar' });
    }

    const updatedUser = await User.findOneAndUpdate(
      filter,
      { $set: updates },
      { returnDocument: 'after', runValidators: true }
    );

    if (!updatedUser) return res.status(403).json({ mensaje: 'El rol solo puede elegirse durante el registro.' });
    res.json(updatedUser);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ mensaje: 'El nombre de usuario ya está en uso' });
    }
    if (error.name === 'ValidationError') {
      return res.status(400).json({ mensaje: Object.values(error.errors)[0].message });
    }
    res.status(500).json({ mensaje: 'Error al actualizar el perfil', error: error.message, stack: error.stack });
  }
};

const getPublicProfile = async (req, res) => {
  try {
    const { id, username } = req.params;
    const user = id
      ? (ObjectId.isValid(id) && await findUserByIdWithSocial(id))
      : await findUserByUsernameOrId(username.trim());

    if (!user) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    }

    if (user.perfilPublico === false || user.isSuspended) {
      return res.status(403).json({ mensaje: 'Acceso denegado, este perfil es privado' });
    }

    const publicProfile = {
      _id: user._id,
      nombre: user.nombre,
      nombreArtistico: user.role === 'artist' ? user.nombreArtistico : undefined,
      username: user.username,
      avatar: user.avatar,
      avatarUrl: user.avatarUrl || user.avatar,
      fotoPerfil: user.fotoPerfil || user.avatar,
      artistasFavoritos: user.artistasFavoritos,
      recitalMemorable: user.recitalMemorable,
      bio: user.bio,
      ubicacion: user.ubicacion,
      role: user.role,
      rol: user.rol || user.role,
      redesSociales: user.redesSociales,
      seguidores: user.seguidores,
      siguiendo: user.siguiendo,
      favoritos: user.favoritos,
      avatarColor: user.avatarColor,
      bannerGradiente: user.bannerGradiente,
      bannerColor: user.bannerColor,
      bannerImagen: user.bannerImagen,
      lema: user.lema,
      vibeEnShows: user.vibeEnShows,
      generosMusicales: user.generosMusicales,
      createdAt: user.createdAt
    };

    res.json(publicProfile);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al obtener el perfil público' });
  }
};

const listArtistEvents = async (req, res) => {
  const { id } = req.params;
  if (!ObjectId.isValid(id)) return res.status(404).json({ mensaje: 'Artista no encontrado' });
  const artist = await User.findOne({ _id: id, role: 'artist', isSuspended: { $ne: true } }).select('perfilPublico');
  if (!artist || (artist.perfilPublico === false && String(req.user?._id) !== id)) {
    return res.status(404).json({ mensaje: 'Artista no encontrado' });
  }
  res.json(await getArtistEvents(id));
};

const checkUsername = async (req, res) => {
  try {
    const username = req.params.username.trim().toLowerCase();

    if (!/^[a-zA-Z0-9._]+$/.test(username)) {
      return res.status(400).json({ mensaje: 'Nombre de usuario inválido. Solo letras, números, puntos y guión bajo.' });
    }

    const user = await User.findOne({ username });
    res.json({ disponible: !user });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al verificar el nombre de usuario' });
  }
};

const changeFollow = async (req, res) => {
  const targetId = req.params.id;
  const loggedUserId = req.user._id;
  if (!ObjectId.isValid(targetId)) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
  if (loggedUserId.equals(targetId)) return res.status(400).json({ mensaje: 'No podés seguirte a vos mismo.' });
  if (req.user.isSuspended) return res.status(403).json({ mensaje: 'Cuenta suspendida.' });
  const target = await User.findById(targetId).select('isSuspended');
  if (!target || target.isSuspended) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
  const isFollowing = req.method === 'POST';
  const operation = isFollowing ? '$addToSet' : '$pull';
  await User.updateOne({ _id: loggedUserId }, { [operation]: { siguiendo: targetId } });
  res.json({ isFollowing, followersCount: await User.countDocuments({ siguiendo: targetId }) });
};

const listFavoriteEvents = async (req, res) => {
  try {
    const events = await Event.find({ _id: { $in: req.user.favoritos } })
      .select('nombre imagen fecha hora lugar precio generos artistas estadoPublicacion stock capacidadTotal')
      .sort({ fecha: 1, hora: 1, _id: 1 });
    res.json(events);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al cargar tus eventos guardados' });
  }
};

const toggleFavorite = async (req, res) => {
  try {
    const eventId = req.params.eventId;
    if (!ObjectId.isValid(eventId)) {
      return res.status(400).json({ mensaje: 'ID de evento inválido' });
    }
    const id = new ObjectId(eventId);
    if (!req.user.favoritos.includes(id) && !await Event.exists({ _id: id })) {
      return res.status(404).json({ mensaje: 'Evento no encontrado' });
    }
    const saved = { $ifNull: ['$favoritos', []] };
    const user = await User.findByIdAndUpdate(req.user._id, [{
      $set: {
        favoritos: {
          $cond: [
            { $in: [id, saved] },
            { $setDifference: [saved, [id]] },
            { $concatArrays: [saved, [id]] }
          ]
        }
      }
    }], { updatePipeline: true, returnDocument: 'after', projection: 'favoritos' });
    if (!user) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    res.json({ favoritos: user.favoritos });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error al actualizar favoritos' });
  }
};

module.exports = {
  getUserProfile,
  getAllArtists,
  getArtistDirectory,
  updateUserProfile,
  getPublicProfile,
  listArtistEvents,
  checkUsername,
  changeFollow,
  listFavoriteEvents,
  toggleFavorite
};

