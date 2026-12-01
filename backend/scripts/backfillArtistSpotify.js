const mongoose = require('mongoose');
const User = require('../models/User');

// Perfiles confirmados en Spotify para las cuentas de demostración de VOY.
const verifiedArtists = new Map([
  ['lacrifagia.banda', { name: 'Lacrifagia', spotifyId: '06ZJEzUhv2UYBdooq60xfr' }],
  ['utopico.amanecer', { name: 'Utópico Amanecer', spotifyId: '3ugNwjOt7pps31i0hwuZE6' }],
  ['bmblackmidi', { name: 'black midi', spotifyId: '7Hvq85OU8T7Hsd63zNBwaL' }],
  ['bogardus.ok', { name: 'Bogardus', spotifyId: '0rQ8VnGVzc9oRWxWlwxWOn' }],
  ['entrepenumbras', { name: 'Entre Penumbras', spotifyId: '1XBv4stmTrJnelJU91ur9C' }],
  ['parasalirdelaoscuridad', { name: 'Para Salir de la Oscuridad', spotifyId: '2S27Y08rU1ltdqtK5PVVld' }],
  ['lascosasinexplicables', { name: 'Las Cosas Inexplicables', spotifyId: '4S6DOEJXSO1jr9wbxFWpQY' }],
  ['mientraselobo', { name: 'Mientras el Lobo', spotifyId: '3CWNLAzivm10vcJdMdUUcr' }]
]);

// Enlaces de muestra para probar el reproductor en la base local.
const demoArtists = new Map([
  ['corpusculosdekrause', { name: 'Corpúsculos de Krause', spotifyId: '2CFs2iNc5JBk9DZES0hlD3' }],
  ['costas', { name: 'Costas', spotifyId: '7J4QsLCXzX1JVzmmt9pW6B' }],
  ['danny_proyectil', { name: 'Danny Proyectil', spotifyId: '5H1nN1SzW0qNeUEZvuXjAj' }],
  ['lamugre', { name: 'La Mugre', spotifyId: '2mJNVPV7WxtrVrPSddTW6V' }],
  ['las.maldiciones', { name: 'Las Maldiciones', spotifyId: '2lsGa69owtbayY3noAc35m' }],
  ['maleza', { name: 'Maleza', spotifyId: '7Kq2usatIEVQ8mHpCDIMqu' }],
  ['palcoroto', { name: 'Palco Roto', spotifyId: '30c2nKte5Slupxs9rY21CY' }],
  ['plutoniojam', { name: 'Plutonio Jam', spotifyId: '39HJXjH5hKcCzaU0g6mv8G' }],
  ['siestadeagosto', { name: 'Siesta de Agosto', spotifyId: '0RcaXiJ9Tet92m1ZV0TCy7' }]
]);

async function backfill() {
  const args = process.argv.slice(2);
  if (args.some(arg => !['--apply', '--include-demo'].includes(arg))) {
    throw new Error('Uso: node backend/scripts/backfillArtistSpotify.js [--apply] [--include-demo]');
  }
  const apply = args.includes('--apply');
  const includeDemo = args.includes('--include-demo');
  await mongoose.connect('mongodb://127.0.0.1:27017/voyproject_local', { serverSelectionTimeoutMS: 5000 });
  try {
    const artists = await User.find({ role: 'artist', isSuspended: { $ne: true } })
      .select('nombre username redesSociales.spotify')
      .sort({ username: 1 })
      .lean();
    const summary = { artistas: artists.length, conEnlacePrevio: 0, porAgregar: 0, agregados: 0, omitidos: 0 };
    const pending = [];

    for (const artist of artists) {
      if (artist.redesSociales?.spotify) {
        summary.conEnlacePrevio++;
        continue;
      }
      const demo = includeDemo ? demoArtists.get(artist.username) : undefined;
      const match = verifiedArtists.get(artist.username) || demo;
      if (artist.nombre !== match?.name) {
        pending.push(artist.nombre);
        continue;
      }

      const spotify = `https://open.spotify.com/artist/${match.spotifyId}`;
      if (!apply) {
        summary.porAgregar++;
        console.log(`${artist.username} → ${spotify}${demo ? ' (demo)' : ''}`);
        continue;
      }
      const result = await User.updateOne(
        {
          _id: artist._id, role: 'artist', username: artist.username, nombre: artist.nombre,
          isSuspended: { $ne: true },
          'redesSociales.spotify': { $in: [null, ''] }
        },
        { $set: { 'redesSociales.spotify': spotify } },
        { runValidators: true }
      );
      if (result.modifiedCount) summary.agregados++;
      else summary.omitidos++;
    }
    console.log(JSON.stringify({ ...summary, sinCoincidenciaVerificada: pending }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

backfill().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
