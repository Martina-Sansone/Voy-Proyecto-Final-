import { useState } from "react";
import { AtSign } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { Card, PreviewPanel } from "../../design-system";
import { MapPinIcon } from "../../components/icons";
import { GRADIENTS } from "../../services/userService";
import { getSpotifyArtistLink } from "../profile/artistProfileFields";
import styles from "./OnboardingPage.module.css";

function PreviewAvatar({ name, photo, color, isArtist }) {
  const [failed, setFailed] = useState(false);
  const showPhoto = photo && !failed;
  return (
    <div className={styles.miniAvatar} style={{ backgroundColor: color, padding: showPhoto ? 0 : 3 }}>
      {showPhoto ? (
        <img src={photo} alt={isArtist ? "Foto o logo del artista" : "Avatar"}
          className={styles.miniAvatarImg} onError={() => setFailed(true)} />
      ) : <span className={styles.miniAvatarText}>{name.charAt(0).toUpperCase()}</span>}
    </div>
  );
}

export default function LiveProfilePreview({
  data, artist = false, profile, editing = false, title = "Tu perfil va tomando forma",
}) {
  const { user } = useAuth();
  const name = artist ? data.nombreArtistico?.trim() || (editing ? data.nombre : "Tu nombre artístico") || "Tu nombre artístico"
    : (editing ? data.nombre?.trim() : user?.nombre) || "Tu nombre";
  const handle = artist || editing ? data.username?.trim().toLowerCase() : user?.username;
  const bio = artist || editing ? data.bio?.trim() : data.bio?.trim() || user?.bio;
  const location = artist || editing ? data.ubicacion?.trim() : user?.ubicacion;
  const tagline = data.lema?.trim();
  const photo = data.avatarUrl ?? (artist ? "" : user?.avatarUrl || user?.fotoPerfil || user?.avatar);
  const color = data.avatarColor ?? profile?.avatarColor ?? (artist ? '#1e2433' : '#00FF9F');
  const gradient = data.gradientKey ?? profile?.bannerGradiente;
  const background = data.bannerImagen ? `url("${data.bannerImagen}") center/cover no-repeat` :
    GRADIENTS[gradient] || (artist && (gradient || profile?.bannerColor)) || GRADIENTS.g1;
  const genres = data.generosMusicales ?? data.generos ?? [];
  const vibes = data.vibes ?? [];
  const spotify = artist && getSpotifyArtistLink(data.redesSociales?.spotify);
  const networks = [
    ...(spotify ? ["Spotify · Música habilitada"] : []),
    ...(data.redesSociales?.instagram?.trim() || data.instagram?.trim() ? ["Instagram"] : []),
    ...(data.redesSociales?.youtube?.trim() ? ["YouTube"] : []),
    ...(data.redesSociales?.web?.trim() ? ["Sitio web"] : []),
  ];
  const role = artist ? "artist" : user?.role;
  const [roleLabel, badge] = role === "artist" ? ["ARTISTA", styles.miniBadgeArtist]
    : role === "producer" ? ["PRODUCTORA", styles.miniBadgeProducer] : ["FAN", styles.miniBadgeFan];

  return (
    <aside className={styles.previewSection} aria-label="Vista previa del perfil">
      <PreviewPanel title={title} collapsible>
        <Card className={styles.miniProfile}>
          <div className={styles.miniBanner} style={{ background }}
            role={artist && data.bannerImagen ? "img" : undefined}
            aria-label={artist && data.bannerImagen ? "Portada del artista" : undefined} />
          <div className={styles.miniContent}>
            <PreviewAvatar key={photo || ""} name={name} photo={photo} color={color} isArtist={artist} />
            <div className={styles.miniDetails}>
              <div className={styles.miniNameRow}>
                <span className={styles.miniName}>{name}</span>
                <span className={badge}>{roleLabel}</span>
              </div>
              {handle && <div className={styles.instagramPreviewBtn}>
                <AtSign size={14} aria-hidden="true" />
                <span>{handle}</span>
              </div>}
              {tagline && <p className={styles.miniTagline}>{tagline}</p>}
              {bio && <p className={styles.miniBio}>{bio}</p>}
              {location && <div className={styles.miniLocation}>
                <MapPinIcon size={12} className={styles.locationPin} />
                <span>{location}</span>
              </div>}
              {networks.length > 0 && (
                <div className={`${styles.previewChips} ${styles.chipGrid}`} aria-label="Enlaces del perfil">
                  {networks.map(network => <span key={network} className={styles.chip}>{network}</span>)}
                </div>
              )}
              {genres.length > 0 && (
                <div className={styles.previewChips}>
                  <span className={styles.previewChipLabel}>{artist ? "Géneros" : "Gustos musicales"}</span>
                  <div className={styles.chipGrid}>
                    {genres.map(genre => <span key={genre} className={`${styles.chip} ${styles.chipActiveGenre}`}>{genre}</span>)}
                  </div>
                </div>
              )}
              {!artist && vibes.length > 0 && (
                <div className={styles.previewChips}>
                  <span className={styles.previewChipLabel}>Mi vibra</span>
                  <div className={styles.chipGrid}>
                    {vibes.map(vibe => <span key={vibe} className={`${styles.chip} ${styles.chipActiveVibe}`}>{vibe}</span>)}
                  </div>
                </div>
              )}
              {editing && data.artistasFavoritos?.trim() && (
                <div className={styles.previewChips}>
                  <span className={styles.previewChipLabel}>Artistas favoritos</span>
                  <p className={styles.miniBio}>{data.artistasFavoritos.trim()}</p>
                </div>
              )}
              {editing && data.recitalMemorable?.trim() && (
                <div className={styles.previewChips}>
                  <span className={styles.previewChipLabel}>Recital memorable</span>
                  <p className={styles.miniBio}>{data.recitalMemorable.trim()}</p>
                </div>
              )}
            </div>
          </div>
        </Card>
      </PreviewPanel>
    </aside>
  );
}
