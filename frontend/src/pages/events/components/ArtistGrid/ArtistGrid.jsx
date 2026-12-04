import { Link } from "react-router-dom";
import { InstagramIcon, ExternalLinkIcon } from "../../../../components/icons";
import styles from "../../EventDetailPage.module.css";



export default function ArtistGrid({ artists, concertPhotos = [] }) {
  if (!artists || artists.length === 0) return null;
  const n = artists.length;

  return (
    <div className={styles.artistsGrid}>
      {artists.map((artist, idx) => {
        const isHeadliner = idx === n - 1 || artist.headliner || artist.debut;
        const isApertura  = idx === 0 && !isHeadliner;
        const isInvitada  = idx === 1 && n > 2 && !isHeadliner;
        const badgeColor  = isHeadliner ? "magenta" : isApertura ? "green" : "grey";
        const badgeText   = isHeadliner ? "DEBUT" : isApertura ? "APERTURA" : isInvitada ? "INVITADA" : null;

        const userObj = artist.usuario?.profilePath ? artist.usuario : {};
        const username = userObj.username;
        const avatar = userObj.avatar || concertPhotos[idx % concertPhotos.length];
        const rawColor = userObj.avatarColor;
        const avatarColor = (rawColor && rawColor !== 'none' && rawColor !== 'transparent') ? rawColor : 'transparent';
        const bannerImagen = userObj.bannerImagen || concertPhotos[(idx + 1) % concertPhotos.length];
        const lema = userObj.lema || userObj.bio;
        const instagram = userObj.redesSociales?.instagram;
        const Card = userObj.profilePath ? Link : 'div';

        return (
          <Card key={artist.id || artist._id || `artist-${idx}`}
            className={styles.artistCard} {...(userObj.profilePath && { to: userObj.profilePath, 'aria-label': `Ver perfil de ${artist.nombre}` })}>
            <div className={styles.artistCardBg}>
              {bannerImagen && <img src={bannerImagen} alt="" className={styles.artistCardImg} />}
              <div className={styles.artistCardGradient} />
              {badgeText && (
                <span className={`${styles.artistCardBadge} ${styles[`bg_${badgeColor}`]}`}>
                  {badgeText}
                </span>
              )}
            </div>

            <div className={styles.artistCardContent}>
              <div className={styles.artistCardInfo}>
                <div className={styles.artistHeaderRow}>
                  <div className={styles.artistAvatarCircle} style={{ borderColor: avatarColor }}>
                    {avatar ? (
                      <img src={avatar} alt={artist.nombre} className={styles.artistAvatarImg} />
                    ) : (
                      <span className={styles.artistAvatarInitials}>
                        {(artist.nombre || 'A').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className={styles.artistTitleMeta}>
                    <h3 className={styles.artistCardName}>{artist.nombre}</h3>
                    {username && <span className={styles.artistHandle}>@{username}</span>}
                  </div>
                </div>
                {typeof lema === 'string' && lema && <p className={styles.artistCardDesc}>{lema}</p>}
              </div>

              <div className={styles.artistCardFooter}>
                {instagram && <div className={styles.artistIgBadge}>
                  <InstagramIcon />
                  <span>{instagram}</span>
                </div>}
                {userObj.profilePath && <span className={styles.artistProfileBtn}>
                  Ver perfil <ExternalLinkIcon />
                </span>}
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
