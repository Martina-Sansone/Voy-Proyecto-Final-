const { withArtistAvatar, artistAvatarProjection } = require('../services/artistAvatar');
const express = require('express');
const { performance } = require('node:perf_hooks');
const multer = require('multer');
const { Types: { ObjectId } } = require('mongoose');
const User = require('../models/User');
const { Post, REACTIONS, MAX_POST_TEXT, POLL_LIMITS } = require('../models/Post');
const { protect, authorizeRoles, optionalAuth } = require('../middlewares/authMiddleware');
const { savePostImage, MAX_POST_IMAGES, MAX_POST_IMAGE_BYTES } = require('../services/eventImageService');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_POST_IMAGE_BYTES + 1, files: MAX_POST_IMAGES, fields: 3 }
}).array('images', MAX_POST_IMAGES);
const authorFields = 'nombre nombreArtistico username avatar avatarUrl fotoPerfil perfilPublico';
const publicArtists = { role: 'artist', perfilPublico: { $ne: false }, isSuspended: { $ne: true } };
const postNotFound = { mensaje: 'Publicación no encontrada.' };

function serializePoll(poll, userId) {
  const counts = poll.options.map(() => 0);
  let myVote = null;
  for (const { user, option } of poll.votes ?? []) {
    counts[option] += 1;
    if (String(user) === String(userId)) myVote = option;
  }
  return { question: poll.question, options: poll.options, counts, myVote };
}

function serialize(post, userId) {
  const reactionCounts = {};
  let myReaction = null;
  for (const { emoji, user } of post.reactions) {
    reactionCounts[emoji] = (reactionCounts[emoji] || 0) + 1;
    if (String(user) === String(userId)) myReaction = emoji;
  }
  return {
    _id: post._id,
    author: post.author ? withArtistAvatar(post.author.toObject?.() ?? post.author) : undefined,
    text: post.text,
    images: post.images,
    ...(post.poll && { poll: serializePoll(post.poll, userId) }),
    createdAt: post.createdAt,
    reactionCounts,
    myReaction
  };
}

function readPage(req, filter) {
  const cursor = typeof req.query.before === 'string'
    ? /^(\d{13})-([a-f0-9]{24})$/.exec(req.query.before)
    : null;
  if (req.query.before && !cursor) throw Object.assign(new Error('Página inválida.'), { status: 400 });
  if (!cursor) return filter;
  const createdAt = new Date(Number(cursor[1]));
  return { ...filter, $or: [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: cursor[2] } }] };
}

async function sendPage(req, res, filter) {
  const started = performance.now();
  const pageSize = 12;
  const posts = await Post.find(readPage(req, filter)).sort({ createdAt: -1, _id: -1 })
    .limit(pageSize + 1).lean();
  const authors = await User.aggregate([
    { $match: { _id: { $in: posts.map(post => post.author) } } },
    { $project: { nombre: 1, nombreArtistico: 1, username: 1, avatarUrl: artistAvatarProjection, perfilPublico: 1 } }
  ]);
  const authorsById = new Map(authors.map(author => [String(author._id), author]));
  const hasMore = posts.length > pageSize;
  const page = posts.slice(0, pageSize);
  const last = page.at(-1);
  res.set('Server-Timing', 'posts-db;dur=' + (performance.now() - started).toFixed(1));
  res.json({
    posts: page.flatMap(post => {
      const author = authorsById.get(String(post.author));
      return author ? [serialize({ ...post, author }, req.user?._id)] : [];
    }),
    next: hasMore ? `${last.createdAt.getTime()}-${last._id}` : null
  });
}

router.get('/', optionalAuth, async (req, res) => {
  const artists = await User.distinct('_id', publicArtists);
  await sendPage(req, res, { author: { $in: artists } });
});

router.get('/following', protect, async (req, res) => {
  const artists = await User.distinct('_id', { ...publicArtists, _id: { $in: req.user.siguiendo } });
  await sendPage(req, res, { author: { $in: artists } });
});

router.get('/artist/:id', optionalAuth, async (req, res) => {
  const { id } = req.params;
  if (!ObjectId.isValid(id)) return res.status(404).json(postNotFound);
  const criteria = String(req.user?._id) === id
    ? { role: 'artist', isSuspended: { $ne: true } }
    : publicArtists;
  if (!await User.exists({ ...criteria, _id: id })) return res.status(404).json(postNotFound);
  await sendPage(req, res, { author: id });
});

const onlyArtists = [protect, authorizeRoles('artist')];
const receiveImages = (req, res, next) => {
  if (!req.is('multipart/form-data')) return next();
  upload(req, res, error => {
    if (!error) return next();
    const mensaje = error.code === 'LIMIT_FILE_SIZE'
      ? 'Cada imagen puede ocupar hasta 3 MB.'
      : 'Podés adjuntar hasta 3 imágenes por publicación.';
    res.status(400).json({ mensaje });
  });
};

function readPoll(value) {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const { question, options } = value ?? {};
  if (typeof question !== 'string' || !question.trim() || question.trim().length > POLL_LIMITS.question ||
      !Array.isArray(options) || options.length < POLL_LIMITS.minOptions || options.length > POLL_LIMITS.maxOptions ||
      options.some(option => typeof option !== 'string' || !option.trim() || option.trim().length > POLL_LIMITS.option)) {
    return null;
  }
  const cleaned = options.map(option => option.trim());
  if (new Set(cleaned.map(option => option.toLocaleLowerCase('es-AR'))).size !== cleaned.length) return null;
  return { question: question.trim(), options: cleaned };
}

async function savePost(req, res, current) {
  const { text = current?.text || '', keepImages, poll: rawPoll } = req.body ?? {};
  const files = req.files ?? [];
  if (typeof text !== 'string') {
    return res.status(400).json({ mensaje: 'Ingresá el texto de la publicación.' });
  }
  const cleanText = text.trim();
  if (cleanText.length > MAX_POST_TEXT) {
    return res.status(400).json({ mensaje: 'El texto puede tener hasta 1000 caracteres.' });
  }
  let poll;
  if (rawPoll !== undefined) {
    if (current?.poll) return res.status(400).json({ mensaje: 'La pregunta y las opciones de una encuesta publicada se conservan.' });
    poll = readPoll(rawPoll);
    if (!poll) return res.status(400).json({ mensaje: 'Ingresá una pregunta de hasta 180 caracteres y de 2 a 4 opciones diferentes de hasta 80 caracteres.' });
  }

  let retained = current?.images || [];
  if (current && keepImages !== undefined) {
    if (typeof keepImages !== 'string') return res.status(400).json({ mensaje: 'La selección de imágenes no es válida.' });
    const ids = keepImages ? keepImages.split(',') : [];
    retained = retained.filter(image => ids.includes(String(image._id)));
    if (retained.length !== ids.length) return res.status(400).json({ mensaje: 'La selección de imágenes no es válida.' });
  }
  if (retained.length + files.length > MAX_POST_IMAGES) {
    return res.status(400).json({ mensaje: 'Podés adjuntar hasta 3 imágenes por publicación.' });
  }
  if (!cleanText && !retained.length && !files.length && !poll && !current?.poll) {
    return res.status(400).json({ mensaje: 'Agregá texto, una imagen o una encuesta para publicar.' });
  }

  const images = [...retained];
  for (const file of files) images.push({ url: await savePostImage(file) });
  let post;
  if (current) {
    post = await Post.findOneAndUpdate(
      { _id: current._id, author: req.user._id, __v: current.__v },
      { $set: { text: cleanText, images, ...(poll && { poll }) }, $inc: { __v: 1 } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!post) return res.status(409).json({ mensaje: 'La publicación cambió. Actualizá la página e intentá de nuevo.' });
  } else {
    post = await Post.create({ author: req.user._id, text: cleanText, images, poll });
  }
  await post.populate('author', authorFields);
  res.status(current ? 200 : 201).json(serialize(post, req.user._id));
}

async function ownPost(req, res, next) {
  const { id } = req.params;
  const post = ObjectId.isValid(id) && await Post.findById(id);
  if (!post) return res.status(404).json(postNotFound);
  if (!post.author.equals(req.user._id)) return res.status(403).json({ mensaje: 'Solo el autor puede modificar la publicación.' });
  req.post = post;
  next();
}

router.post('/', ...onlyArtists, receiveImages, (req, res) => savePost(req, res));
router.put('/:id', ...onlyArtists, ownPost, receiveImages, (req, res) => savePost(req, res, req.post));
router.delete('/:id', ...onlyArtists, ownPost, async (req, res) => {
  await Post.deleteOne({ _id: req.post._id, author: req.user._id });
  res.sendStatus(204);
});

async function findVisiblePost(id) {
  if (!ObjectId.isValid(id)) return null;
  const [publicPost] = await Post.aggregate([
    { $match: { _id: new ObjectId(id) } },
    { $project: { author: 1 } },
    { $lookup: {
      from: User.collection.name, localField: 'author', foreignField: '_id',
      pipeline: [{ $match: publicArtists }, { $project: { _id: 1 } }],
      as: 'visibleAuthor'
    } },
    { $match: { 'visibleAuthor.0': { $exists: true } } }
  ]);
  return publicPost;
}

async function react(req, res) {
  const { id } = req.params;
  const emoji = req.method === 'PUT' ? req.body?.emoji : null;
  if (req.method === 'PUT' && !REACTIONS.includes(emoji)) return res.status(400).json({ mensaje: 'Reacción inválida.' });
  if (req.user.isSuspended) return res.status(403).json({ mensaje: 'Cuenta suspendida.' });
  const started = performance.now();
  if (!await findVisiblePost(id)) return res.status(404).json(postNotFound);

  const withoutMine = { $filter: { input: '$reactions', as: 'reaction', cond: { $ne: ['$$reaction.user', req.user._id] } } };
  const reactions = emoji ? { $concatArrays: [withoutMine, [{ user: req.user._id, emoji }]] } : withoutMine;
  const updated = await Post.findOneAndUpdate({ _id: id }, [{ $set: { reactions } }], {
    returnDocument: 'after', timestamps: false, updatePipeline: true, projection: { reactions: 1 }
  }).lean();
  if (!updated) return res.status(404).json(postNotFound);
  const { reactionCounts, myReaction } = serialize(updated, req.user._id);
  res.set('Server-Timing', 'reaction-db;dur=' + (performance.now() - started).toFixed(1));
  res.json({ reactionCounts, myReaction });
}

router.route('/:id/reaction').put(protect, react).delete(protect, react);

router.put('/:id/poll/vote', protect, async (req, res) => {
  const { id } = req.params;
  const { option } = req.body ?? {};
  if (!Number.isInteger(option) || option < 0 || option >= POLL_LIMITS.maxOptions) {
    return res.status(400).json({ mensaje: 'Elegí una opción válida de la encuesta.' });
  }
  if (req.user.isSuspended) return res.status(403).json({ mensaje: 'Cuenta suspendida.' });
  const post = await findVisiblePost(id);
  if (!post) return res.status(404).json(postNotFound);
  if (post.author.equals(req.user._id)) return res.status(403).json({ mensaje: 'El autor puede consultar los resultados de su encuesta.' });

  const otherVotes = {
    $filter: { input: { $ifNull: ['$poll.votes', []] }, as: 'vote', cond: { $ne: ['$$vote.user', req.user._id] } }
  };
  const updated = await Post.findOneAndUpdate(
    { _id: id, [`poll.options.${option}`]: { $exists: true } },
    [{ $set: { 'poll.votes': { $concatArrays: [otherVotes, [{ user: req.user._id, option }]] } } }],
    { returnDocument: 'after', timestamps: false, updatePipeline: true, projection: { poll: 1 } }
  ).lean();
  if (!updated) return res.status(404).json({ mensaje: 'Esa opción ya no está disponible.' });
  res.json({ poll: serializePoll(updated.poll, req.user._id) });
});

module.exports = router;
