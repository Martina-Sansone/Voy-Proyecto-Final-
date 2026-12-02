const pickArtistAvatar = ({ avatarUrl, fotoPerfil, avatar }) => avatarUrl || fotoPerfil || avatar;

function withArtistAvatar({ avatarUrl, fotoPerfil, avatar, perfilPublico, ...artist }) {
  const source = pickArtistAvatar({ avatarUrl, fotoPerfil, avatar });
  return { ...artist, avatarUrl: perfilPublico !== false && typeof source === 'string' && source.startsWith('data:')
    ? '/api/users/artists/' + artist._id + '/avatar'
    : source };
}

module.exports = { pickArtistAvatar, withArtistAvatar };
