const { withArtistAvatar } = require('./artistAvatar');
const User = require('../models/User');

const POPULATE_FOLLOW_FIELDS = 'nombre nombreArtistico username avatar avatarUrl fotoPerfil avatarColor role rol lema bio';
const publicArtists = { role: 'artist', perfilPublico: { $ne: false }, isSuspended: { $ne: true } };

async function withSocial(query) {
  const user = await query.populate('siguiendo', POPULATE_FOLLOW_FIELDS).lean();
  if (!user) return null;
  user.seguidores = await User.find({ siguiendo: user._id }).select(POPULATE_FOLLOW_FIELDS).lean();
  return user;
}

const findUserByIdWithSocial = (userId) => {
  return withSocial(User.findById(userId));
};

const findRegisteredArtists = async () => {
  return await User.find({ role: 'artist', isSuspended: { $ne: true } })
    .select('nombre nombreArtistico username avatar avatarUrl fotoPerfil lema bio');
};

const findUserByUsernameOrId = async (identifier) => {
  const user = await withSocial(User.findOne({ username: identifier.toLowerCase() }));

  if (!user && identifier.match(/^[0-9a-fA-F]{24}$/)) {
    return findUserByIdWithSocial(identifier);
  }

  return user;
};

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findArtistDirectory = async ({ q, genre, sort, page }, viewer) => {
  const search = typeof q === 'string' ? q.trim().slice(0, 100) : '';
  const selectedGenre = typeof genre === 'string' ? genre.trim().slice(0, 80) : '';
  const pageSize = 18;
  const pageNumber = /^\d{1,5}$/.test(page) ? Math.max(1, Number(page)) : 1;
  const filters = [];
  if (search) filters.push({ displayName: { $regex: escapeRegex(search), $options: 'i' } });
  if (selectedGenre) filters.push({ generosMusicales: { $regex: `^${escapeRegex(selectedGenre)}$`, $options: 'i' } });
  const sortFields = sort === 'popular'
    ? { followersCount: -1, displayName: 1, _id: 1 }
    : { displayName: 1, _id: 1 };

  const [results, genres] = await Promise.all([
    User.aggregate([
      { $match: publicArtists },
      { $project: {
        displayName: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ['$nombreArtistico', ''] } }, 0] }, '$nombreArtistico', '$nombre'] },
        username: 1, avatar: 1, avatarUrl: 1, fotoPerfil: 1, generosMusicales: 1
      } },
      ...(filters.length ? [{ $match: { $and: filters } }] : []),
      { $lookup: { from: 'users', localField: '_id', foreignField: 'siguiendo', pipeline: [{ $count: 'total' }], as: 'followers' } },
      { $set: { followersCount: { $ifNull: [{ $first: '$followers.total' }, 0] } } },
      { $unset: 'followers' },
      { $sort: sortFields },
      { $skip: (pageNumber - 1) * pageSize },
      { $limit: pageSize + 1 }
    ]).collation({ locale: 'es', strength: 2 }),
    User.distinct('generosMusicales', publicArtists)
  ]);
  const followed = new Set((viewer?.siguiendo || []).map(String));
  return {
    artists: results.slice(0, pageSize).map(artist => ({ ...withArtistAvatar(artist), isFollowing: followed.has(String(artist._id)) })),
    genres: genres.sort((a, b) => a.localeCompare(b, 'es')),
    nextPage: results.length > pageSize ? pageNumber + 1 : null
  };
};

module.exports = {
  findUserByIdWithSocial,
  findRegisteredArtists,
  findUserByUsernameOrId,
  findArtistDirectory
};
