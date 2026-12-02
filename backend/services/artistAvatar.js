const pickArtistAvatar = ({ avatarUrl, fotoPerfil, avatar }) => avatarUrl || fotoPerfil || avatar;

function withArtistAvatar({ avatarUrl, fotoPerfil, avatar, perfilPublico, ...artist }) {
  const source = pickArtistAvatar({ avatarUrl, fotoPerfil, avatar });
  return { ...artist, avatarUrl: perfilPublico !== false && typeof source === 'string' && source.startsWith('data:')
    ? '/api/users/artists/' + artist._id + '/avatar'
    : source };
}

// Resolve legacy avatar fields before returning any artist documents to Node.
const artistAvatarSource = {
  $arrayElemAt: [{
    $filter: {
      input: ['$avatarUrl', '$fotoPerfil', '$avatar'],
      cond: { $and: [{ $ne: ['$$this', null] }, { $ne: ['$$this', ''] }] }
    }
  }, 0]
};

const artistAvatarProjection = {
  $let: {
    vars: { source: { $ifNull: [artistAvatarSource, ''] } },
    in: {
      $cond: [
        { $and: [
          { $ne: [{ $ifNull: ['$perfilPublico', true] }, false] },
          { $eq: [{ $substrCP: ['$$source', 0, 5] }, 'data:'] }
        ] },
        { $concat: ['/api/users/artists/', { $toString: '$_id' }, '/avatar'] },
        '$$source'
      ]
    }
  }
};

module.exports = { pickArtistAvatar, withArtistAvatar, artistAvatarSource, artistAvatarProjection };
