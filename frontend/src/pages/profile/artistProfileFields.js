export const GENRES = [
  "PUNK", "METAL", "HARDCORE", "GRUNGE", "ROCK", "POST-ROCK",
  "POST-PUNK", "NOISE ROCK", "STONER ROCK", "HEAVY ROCK", "INDIE ROCK", "ALTERNATIVO",
];

export const ARTIST_SOCIAL_LINKS = [
  { key: "spotify", label: "Perfil de artista en Spotify", placeholder: "https://open.spotify.com/artist/…" },
  { key: "instagram", label: "Instagram", placeholder: "@tu_proyecto o enlace del perfil" },
  { key: "youtube", label: "YouTube", placeholder: "https://www.youtube.com/@tu_canal" },
  { key: "web", label: "Sitio web", placeholder: "https://tu-sitio.com" },
];

export function getSpotifyArtistLink(raw) {
  const match = raw?.trim().match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?artist\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/);
  return match ? { id: match[1], href: `https://open.spotify.com/artist/${match[1]}` } : null;
}
