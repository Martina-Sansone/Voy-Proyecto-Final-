import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { fetchEvents, fetchFavoriteEvents } from '../../services/eventService';
import { getProfileById, getProfileByUsername, getMyProfile, GRADIENTS } from '../../services/userService';
import { EmptyPanel, EventCard } from '../../design-system';
import { TicketIcon, HeartIcon, StarIcon, EditIcon, MapPinIcon, ZapIcon, MusicIcon, PeopleIcon, ExternalLinkIcon } from '../../components/icons';
import FollowButton from '../../components/FollowButton/FollowButton';
import ArtistEvents from './ArtistEvents';
import PostList from '../artists/PostList';
import LogoVoy from '../../components/LogoVoy/LogoVoy';
import ImageLightboxModal from '../../components/ImageLightboxModal/ImageLightboxModal';
import { getSpotifyArtistLink } from './artistProfileFields';
import styles from './ProfilePage.module.css';

const InstagramSVG = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
  </svg>
);

const SpotifySVG = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="#1DB954" style={{ flexShrink: 0 }}>
    <path d="M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm5.521 17.341c-.218.359-.684.473-1.043.254-2.857-1.746-6.455-2.141-10.692-1.171-.409.094-.817-.163-.911-.572-.094-.409.163-.817.572-.911 4.636-1.06 8.608-.609 11.796 1.341.359.219.473.684.254 1.059zm1.472-3.275c-.275.448-.863.592-1.311.317-3.268-2.008-8.251-2.592-12.118-1.418-.506.153-1.041-.137-1.194-.643-.153-.506.137-1.041.643-1.194 4.417-1.34 9.904-.691 13.663 1.62.448.275.592.863.317 1.318zm.145-3.411c-3.921-2.328-10.384-2.543-14.137-1.404-.613.186-1.258-.168-1.444-.781-.186-.613.168-1.258.781-1.444 4.312-1.309 11.449-1.049 15.961 1.63.55.326.732 1.037.406 1.587-.326.55-1.037.732-1.587.406z"/>
  </svg>
);

const YoutubeSVG = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46a2.78 2.78 0 0 0-1.95 1.96A29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58 2.78 2.78 0 0 0 1.95 1.96C5.12 20 12 20 12 20s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.95-1.96A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z"/>
    <polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02"/>
  </svg>
);

const LinkSVG = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  </svg>
);

const PROFILE_LINKS = [
  { key: 'instagram', label: 'Instagram', Icon: InstagramSVG },
  { key: 'spotify', label: 'Spotify', Icon: SpotifySVG },
  { key: 'youtube', label: 'YouTube', Icon: YoutubeSVG },
  { key: 'web', label: 'Web', Icon: LinkSVG }
];

function getProfileLink(network, value) {
  const link = value?.trim();
  if (!link) return null;
  if (network === 'instagram' && /^@?[a-z0-9._]+$/i.test(link)) {
    return `https://instagram.com/${link.replace(/^@/, '')}`;
  }
  if (!/^https?:\/\/[^/\s]/i.test(link) || /\s/.test(link)) return null;
  try {
    const url = new URL(link);
    return url.username || url.password ? null : url.href;
  } catch {
    return null;
  }
}

const CalendarIcon = ({ size = 16, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
    <line x1="16" y1="2" x2="16" y2="6"/>
    <line x1="8" y1="2" x2="8" y2="6"/>
    <line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

// Componente de carga con porcentaje animado para el perfil
function ProfileLoader() {
  const [pct, setPct] = useState(10);
  const idRef = useRef(null);

  useEffect(() => {
    idRef.current = setInterval(() => {
      setPct(prev => {
        if (prev >= 92) { clearInterval(idRef.current); return prev; }
        const step = prev < 50 ? 10 : prev < 75 ? 4 : 1;
        return Math.min(prev + step, 92);
      });
    }, 100);
    return () => clearInterval(idRef.current);
  }, []);

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'var(--ds-color-bg-canvas)',
      backgroundImage: 'none',
      zIndex: 9999,
    }}>
      <span style={{
        color: '#4b5563',
        fontFamily: 'monospace',
        fontSize: '0.78rem',
        letterSpacing: '0.06em',
      }}>
        cargando...{' '}
        <span style={{ color: '#00FF9F' }}>{pct}%</span>
      </span>
    </div>
  );
}

function EmptyEventList({ icon: Icon, title, children }) {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIconWrapper} aria-hidden="true">
        <Icon size={36} className={styles.emptyIcon} />
      </div>
      <h2 className={styles.emptyTitle} style={{ margin: 0 }}>{title}</h2>
      <span className={styles.emptyText}>{children}</span>
      <Link to="/events" className={styles.emptyLinkButton}>EXPLORAR CARTELERA →</Link>
    </div>
  );
}

export default function ProfilePage() {
  const { user, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const { username, id } = useParams();
  const [profile, setProfile] = useState(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const [socialModalType, setSocialModalType] = useState(null);
  const [lightboxImage, setLightboxImage] = useState(null);

  const [activeTab, setActiveTab] = useState('MI INFO');
  const [allEvents, setAllEvents] = useState([]);
  const [savedEvents, setSavedEvents] = useState(null);
  const [orderHistory, setOrderHistory] = useState(null);
  const [followState, setFollowState] = useState(null);
  const [createRequest, setCreateRequest] = useState(false);

  const isMyProfile = Boolean(isAuthenticated && user && (
    (username && ['me', user.username, user._id, user.id].includes(username)) ||
    (id && id === (user._id || user.id))
  ));

  useEffect(() => {
    if (tabParam) {
      const upperTab = tabParam.toUpperCase();
      if (['MÚSICA', 'MUSICA', 'PRÓXIMOS SHOWS', 'PUBLICACIONES', 'MI INFO', 'EVENTOS GUARDADOS', 'HISTORIAL', 'CARTELERA', 'INFO'].includes(upperTab)) {
        setActiveTab(upperTab === 'MUSICA' ? 'MÚSICA' : upperTab);
      }
    } else if (profile) {
      const isArtist = profile.role === 'artist' || profile.rol === 'artist' || profile.rol === 'artista';
      if (isArtist) {
        setActiveTab(isMyProfile ? 'PUBLICACIONES' : getSpotifyArtistLink(profile.redesSociales?.spotify) ? 'MÚSICA' : 'MI INFO');
      }
    }
  }, [tabParam, profile, isMyProfile]);

  useEffect(() => {
    let active = true;
    const loadAll = async () => {
      setIsLoadingProfile(true);
      setProfileError(null);
      try {
        const getPublic = () => id ? getProfileById(id) : getProfileByUsername(username);
        const profilePromise = isMyProfile
          ? getMyProfile().catch(() =>
              id || (username && username !== 'me')
                ? getPublic()
                : Promise.reject(new Error('No se pudo cargar el perfil'))
            )
          : getPublic();

        const data = await profilePromise;
        const events = data.role === 'artist' || (isMyProfile && data.role === 'client')
          ? []
          : await fetchEvents().catch(() => []);

        if (!active) return;
        setFollowState(null);
        setProfile(data);
        setAllEvents(events);
      } catch (err) {
        console.error('Error cargando perfil:', err);
        if (active) setProfileError('No se pudo cargar el perfil o no existe.');
      } finally {
        if (active) setIsLoadingProfile(false);
      }
    };

    if (username || id) {
      loadAll();
    }
    return () => { active = false; };
  }, [username, id, isMyProfile]);

  useEffect(() => {
    if (!isMyProfile || activeTab !== 'EVENTOS GUARDADOS') return;
    const controller = new AbortController();
    setSavedEvents(null);
    fetchFavoriteEvents(controller.signal)
      .then(events => {
        if (!controller.signal.aborted) setSavedEvents({ events });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSavedEvents({ error: true });
      });
    return () => controller.abort();
  }, [isMyProfile, activeTab, user?.favoritos]);

  useEffect(() => {
    if (!isMyProfile || activeTab !== 'HISTORIAL') return;
    let active = true;
    setOrderHistory(null);
    import('../../services/orderService')
      .then(({ getMyOrders }) => active ? getMyOrders() : undefined)
      .then(orders => { if (active) setOrderHistory({ orders }); })
      .catch(() => { if (active) setOrderHistory({ error: true }); });
    return () => { active = false; };
  }, [isMyProfile, activeTab, user?._id, user?.id]);

  if (isLoadingProfile) {
    return <ProfileLoader />;
  }

  if (profileError || !profile) {
    return (
      <div className={styles.errorState}>
        <h2>{profileError || "Perfil no encontrado"}</h2>
        <Link to="/" className={styles.errorLink}>Volver al inicio</Link>
      </div>
    );
  }

  const safeName = profile.nombre || profile.username || 'Usuario';
  const initial = safeName.charAt(0).toUpperCase();
  const displayUsername = profile.username ? `@${profile.username}` : `@${safeName.toLowerCase().replace(/\s/g, '')}`;
  const isProducer = profile.role === 'producer' || profile.rol === 'producer' || profile.isVerifiedProducer;
  const isArtist = profile.role === 'artist' || profile.rol === 'artist' || profile.rol === 'artista';
  const spotifyArtist = isArtist ? getSpotifyArtistLink(profile.redesSociales?.spotify) : null;
  const socialLinks = PROFILE_LINKS
    .map(link => ({ ...link, href: getProfileLink(link.key, profile.redesSociales?.[link.key]) }))
    .filter(link => link.href);
  const bio = profile.bio?.trim();
  const genres = profile.generosMusicales?.length ? profile.generosMusicales : profile.generos;
  const vibes = profile.vibeEnShows?.length ? profile.vibeEnShows : profile.vibes;
  const hasProfileInfo = bio || genres?.length || vibes?.length || profile.artistasFavoritos || profile.recitalMemorable;
  const favoriteEvents = isMyProfile
    ? savedEvents?.events || []
    : allEvents.filter(event => profile.favoritos?.includes(event.id));

  const hasCustomBorder = profile.avatarColor && profile.avatarColor !== 'transparent' && profile.avatarColor !== 'none';
  const avatarStyle = hasCustomBorder 
    ? { background: profile.avatarColor, color: '#ffffff', padding: '3px' } 
    : { background: '#1e2433', color: '#ffffff', padding: 0 };
  const bannerBg = profile.bannerImagen
    ? `url("${profile.bannerImagen}") center/cover no-repeat`
    : (GRADIENTS[profile.bannerGradiente] || profile.bannerGradiente || profile.bannerColor || GRADIENTS.g1);
  
  const followersCount = followState?.followersCount ?? (profile.seguidores?.length || 0);
  const followingCount = profile.siguiendo?.length || 0;

  const producerEvents = allEvents.filter(e => {
    const creatorId = e.creador?._id || e.creador;
    return creatorId === profile._id;
  });


  const validTabs = isProducer 
    ? ['CARTELERA', 'INFO'] 
    : isArtist 
    ? [...(spotifyArtist ? ['MÚSICA'] : []), 'PUBLICACIONES', 'PRÓXIMOS SHOWS', ...(hasProfileInfo || isMyProfile ? ['MI INFO'] : [])]
    : ['MI INFO', 'EVENTOS GUARDADOS', 'HISTORIAL'];
  const isSocialTab = activeTab === 'SEGUIDORES' || activeTab === 'SIGUIENDO';
  const currentTab = isSocialTab ? activeTab : (validTabs.includes(activeTab) ? activeTab : validTabs[0]);

  function openPostEditor() {
    setActiveTab('PUBLICACIONES');
    setCreateRequest(true);
  }

  const isFollowing = followState?.isFollowing ?? Boolean(user && profile.seguidores?.some(
    follower => (follower?._id || follower) === (user._id || user.id)
  ));

  const handleLogout = () => {
    if (logout) {
      logout();
      navigate('/');
    }
  };

  const roleDisplay = (profile.role === 'producer' || profile.rol === 'producer')
    ? 'PRODUCTORA'
    : (profile.role === 'artist' || profile.rol === 'artist')
    ? 'ARTISTA'
    : 'FAN';

  return (
    <div className={styles.pageRoot}>
      <div className={styles.headerContainer}>
        <div className={styles.navbarOpaque}>
          <LogoVoy inverse={true} />
          
          <div className={styles.navActions}>
            {isMyProfile && (
              <Link
                to="/profile/edit"
                className={styles.editBtn}
              >
                <EditIcon size={14} /> EDITAR PERFIL
              </Link>
            )}
            {isAuthenticated && (
              <button
                className={styles.logoutBtn}
                onClick={handleLogout}
                aria-label="Cerrar sesión"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
                  stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                  aria-hidden="true">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                CERRAR SESIÓN
              </button>
            )}
          </div>
        </div>

        <div 
          className={styles.banner} 
          style={{ background: bannerBg, cursor: profile.bannerImagen ? "zoom-in" : "default" }} 
          onClick={() => profile.bannerImagen && setLightboxImage({ src: profile.bannerImagen, caption: `Banner de ${safeName}` })}
          title={profile.bannerImagen ? "Clic para ampliar banner en alta resolución" : ""}
        />
      </div>

      <div className={styles.profileContent}>
        <div className={styles.profileHeader}>
          <div className={styles.userInfoCol}>
            {/* Upper Row: Avatar + Name / Location / Stats to the side */}
            <div className={styles.avatarAndHeaderRow}>
              <div className={styles.avatarSquare} style={avatarStyle}>
                {(profile.avatarUrl || profile.fotoPerfil || profile.avatar) ? (
                  <img 
                    src={profile.avatarUrl || profile.fotoPerfil || profile.avatar} 
                    alt={safeName} 
                    className={styles.avatarImage} 
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                      if (e.currentTarget.parentNode) {
                        const span = document.createElement('span');
                        span.style.fontSize = '2.5rem';
                        span.style.fontWeight = '900';
                        span.style.color = '#ffffff';
                        span.innerText = initial;
                        e.currentTarget.parentNode.appendChild(span);
                      }
                    }}
                    onClick={() => setLightboxImage({ src: profile.avatarUrl || profile.fotoPerfil || profile.avatar, caption: safeName })}
                    title="Clic para ampliar foto de perfil en alta resolución"
                    style={{ cursor: "zoom-in" }}
                  />
                ) : (
                  <span style={{ fontSize: '2.5rem', fontWeight: 900, color: '#ffffff' }}>{initial}</span>
                )}

                {isAuthenticated && !isMyProfile && !isArtist && (
                  <FollowButton
                    userId={profile._id}
                    isFollowing={isFollowing}
                    compact={true}
                    onChange={setFollowState}
                  />
                )}
              </div>
              
              <div className={styles.headerDetailsCol}>
                <div className={styles.nameBlock}>
                  <h1 className={styles.displayName}>{profile.nombreArtistico || profile.nombreProductora || profile.nombre || 'Usuario'}</h1>
                  <span className={styles.username}>{displayUsername}</span>
                  <div className={isProducer ? styles.badgeProducer : isArtist ? styles.badgeArtist : styles.badgeFan}>
                    {isProducer ? (
                      <ZapIcon size={14} />
                    ) : isArtist ? (
                      <MusicIcon size={14} />
                    ) : (
                      <TicketIcon size={14} />
                    )}
                    <span>{roleDisplay}</span>
                  </div>
                  {isArtist && !isMyProfile && (
                    <FollowButton userId={profile._id} isFollowing={isFollowing} onChange={setFollowState} />
                  )}
                  {isArtist && isMyProfile && (
                    <button type="button" className={styles.publishBtn} onClick={openPostEditor}>
                      Crear publicación
                    </button>
                  )}
                </div>

                <div className={styles.metaInlineRow}>
                  {profile.ubicacion && (
                    <>
                      <div className={styles.locationBlock}>
                        <MapPinIcon size={15} /> {profile.ubicacion}
                      </div>
                      <span className={styles.metaDivider}>|</span>
                    </>
                  )}

                  <span 
                    className={styles.statItemClickable} 
                    onClick={() => navigate(`/profile/${profile.username || profile._id}/followers`)}
                  >
                    <strong className={styles.statNumber}>{followersCount}</strong> seguidores
                  </span>

                  <span className={styles.metaDivider}>|</span>

                  <span 
                    className={styles.statItemClickable} 
                    onClick={() => navigate(`/profile/${profile.username || profile._id}/following`)}
                  >
                    <strong className={styles.statNumber}>{followingCount}</strong> siguiendo
                  </span>

                  {socialLinks.length > 0 && (
                    <div className={styles.socialIconsGroup}>
                      {socialLinks.map(({ key, label, Icon, href }) => (
                        <a key={key} href={href} target="_blank" rel="noreferrer" className={styles.socialBtn} aria-label={label}>
                          <Icon />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Lower Section: Motto/Lema */}
            {profile.lema && (
              <p className={styles.bioText} style={{ fontStyle: 'italic', opacity: 0.95 }}>
                "{profile.lema}"
              </p>
            )}

            {isArtist && profile.generosMusicales?.length > 0 && (
              <div className={styles.badgesRow}>
                {profile.generosMusicales.map((g) => (
                  <div key={g} className={styles.pogoBadge}>
                    {g}
                  </div>
                ))}
              </div>
            )}



          </div>
        </div>

        {/* Tabs con Iconos a la izquierda y separadores | */}
        <div className={styles.tabsContainer}>
          {validTabs.map((tab, idx) => (
            <div key={tab} className={styles.tabItemWrapper}>
              {idx > 0 && <span className={styles.tabDivider}>|</span>}
              <button
                className={`${styles.tab} ${currentTab === tab ? styles.tabActive : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {tab === 'MÚSICA' && <MusicIcon size={16} className={styles.tabIcon} />}
                {tab === 'PRÓXIMOS SHOWS' && <CalendarIcon size={16} className={styles.tabIcon} />}
                {tab === 'MI INFO' && <StarIcon size={16} className={styles.tabIcon} />}
                {tab === 'EVENTOS GUARDADOS' && <HeartIcon size={16} className={styles.tabIcon} />}
                {tab === 'HISTORIAL' && <TicketIcon size={16} className={styles.tabIcon} />}
                {tab === 'CARTELERA' && <StarIcon size={16} className={styles.tabIcon} />}
                {tab === 'INFO' && <StarIcon size={16} className={styles.tabIcon} />}
                <span>{tab}</span>
              </button>
            </div>
          ))}
        </div>

        {currentTab === 'MÚSICA' && spotifyArtist && (
          <div className={styles.sectionBlock}>
            <div className={styles.spotifyPlayerCard}>
              <iframe
                className={styles.spotifyEmbed}
                src={`https://open.spotify.com/embed/artist/${spotifyArtist.id}`}
                title={`Spotify — ${profile.nombreArtistico || profile.nombre}`}
                width="100%"
                height="352"
                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                allowFullScreen
                loading="lazy"
              />
              <a className={styles.spotifyExternalLink} href={spotifyArtist.href} target="_blank" rel="noreferrer">
                Abrir en Spotify <ExternalLinkIcon size={16} />
              </a>
            </div>
          </div>
        )}

        {isArtist && <ArtistEvents key={profile._id} artistId={profile._id} active={currentTab === 'PRÓXIMOS SHOWS'}
          onCreatePost={isMyProfile ? openPostEditor : undefined} />}

        {currentTab === 'PUBLICACIONES' && (
          <section className={`${styles.sectionBlock} ${styles.artistTabPanel}`} aria-label="Publicaciones del artista">
            <PostList
              key={profile._id}
              scope="artist"
              artistId={profile._id}
              canPublish={isMyProfile}
              createRequest={createRequest}
              onCreateRequestConsumed={() => setCreateRequest(false)}
            />
          </section>
        )}

        {currentTab === 'CARTELERA' && (
          <div className={styles.sectionBlock}>
            {producerEvents.length === 0 ? (
                <EmptyPanel icon={TicketIcon}
                  title={isMyProfile ? 'Tu primera fecha arranca acá' : 'Esta productora todavía no publicó eventos'}
                  action={isMyProfile ? { label: 'Crear evento', to: '/events/create' }
                    : { label: 'Ver cartelera', to: '/events' }} />
            ) : (
                <div className={styles.eventsGrid}>
                  {producerEvents.map(evt => (
                    <EventCard key={evt.id} {...evt} />
                  ))}
                </div>
            )}
          </div>
        )}

        {currentTab === 'INFO' && (
          <div className={styles.sectionBlock}>
            {profile.bio ? (
              <p className={styles.bioText}>
                {profile.bio}
              </p>
            ) : isMyProfile ? (
              <EmptyPanel icon={EditIcon} title="Contá qué mueve tu proyecto"
                text="Sumá una bio para que la gente conozca quién está detrás de tus fechas."
                action={{ label: 'Editar perfil', to: '/profile/edit' }} />
            ) : (
              <div className={styles.emptyState}>
                <span className={styles.emptyText}>Esta productora aún no ha agregado una descripción.</span>
              </div>
            )}

            {profile.vibeEnShows && profile.vibeEnShows.length > 0 && (
              <div className={styles.badgesGroupBlock}>
                <h3 className={styles.subHeadingLabel}>VIBES</h3>
                <div className={styles.badgesFlex}>
                  {profile.vibeEnShows.map(vibe => (
                    <div key={vibe} className={styles.pogoBadge}>
                      {vibe}
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {profile.generosMusicales && profile.generosMusicales.length > 0 && (
               <div className={styles.badgesGroupBlock}>
                  <h3 className={styles.subHeadingLabel}>GÉNEROS MUSICALES</h3>
                  <div className={styles.badgesFlex}>
                  {profile.generosMusicales.map(g => (
                    <div key={g} className={styles.pogoBadge}>
                      {g}
                    </div>
                  ))}
                  </div>
               </div>
            )}
          </div>
        )}

        {currentTab === 'MI INFO' && (
          <div className={styles.sectionBlock}>
            {bio ? (
              <p className={styles.bioText} style={{ marginBottom: '1.5rem' }}>
                {bio}
              </p>
            ) : isMyProfile ? (
              <EmptyPanel icon={EditIcon} title={isArtist ? 'Contá qué mueve tu proyecto' : 'Contá un poco de vos'}
                text={isArtist ? 'Sumá una bio para que tu gente conozca tu historia y lo que estás armando.' : 'Sumá una bio para que la escena te conozca.'}
                action={{ label: 'Editar perfil', to: '/profile/edit' }} />
            ) : !isArtist && (
              <div className={styles.emptyState} style={{ padding: '1.5rem 0' }}>
                <span className={styles.emptyText}>Este usuario aún no ha agregado una biografía.</span>
              </div>
            )}

            {vibes?.length > 0 && (
              <div className={styles.badgesGroupBlock}>
                <h3 className={styles.subHeadingLabel}>MI VIBRA</h3>
                <div className={styles.badgesFlex}>
                  {vibes.map(vibe => (
                    <div key={vibe} className={styles.pogoBadge}>
                      {vibe}
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {genres?.length > 0 && (
               <div className={styles.badgesGroupBlock}>
                  <h3 className={styles.subHeadingLabel}>{isArtist ? 'GÉNEROS MUSICALES' : 'GUSTOS MUSICALES'}</h3>
                  <div className={styles.badgesFlex}>
                  {genres.map(g => (
                    <div key={g} className={styles.pogoBadge}>
                      {g}
                    </div>
                  ))}
                  </div>
               </div>
            )}

            {profile.artistasFavoritos && (
               <div className={styles.badgesGroupBlock}>
                  <h3 className={styles.subHeadingLabel}>ARTISTAS FAVORITOS</h3>
                  <p className={styles.bioText} style={{ color: 'var(--ds-color-text-primary)', fontWeight: 700 }}>
                    {profile.artistasFavoritos}
                  </p>
               </div>
            )}

            {profile.recitalMemorable && (
               <div className={styles.badgesGroupBlock}>
                  <h3 className={styles.subHeadingLabel}>RECITAL MEMORABLE</h3>
                  <p className={styles.bioText} style={{ color: 'var(--ds-color-text-primary)', fontWeight: 700 }}>
                    {profile.recitalMemorable}
                  </p>
               </div>
            )}
          </div>
        )}

        {currentTab === 'EVENTOS GUARDADOS' && (
          <div className={styles.sectionBlock}>
            {isMyProfile && !savedEvents ? (
              <p role="status">Cargando eventos guardados…</p>
            ) : isMyProfile && savedEvents.error ? (
              <p role="alert">No se pudieron cargar tus eventos guardados.</p>
            ) : favoriteEvents.length === 0 ? (
              <EmptyEventList icon={HeartIcon} title="TUS GUARDADOS ESTÁN VACÍOS">
                Explorá la cartelera y guardá tus recitales o fechas favoritas para no perderte nada.
              </EmptyEventList>
            ) : (
              <div className={styles.eventsGrid}>
                {favoriteEvents.map(evt => (
                  <EventCard 
                    key={evt.id} 
                    {...evt}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {currentTab === 'HISTORIAL' && (
          <div className={styles.sectionBlock}>
            {isMyProfile && !orderHistory ? (
              <p role="status">Cargando historial…</p>
            ) : isMyProfile && orderHistory.error ? (
              <p role="alert">No se pudo cargar tu historial.</p>
            ) : !isMyProfile || !orderHistory.orders.length ? (
              <EmptyEventList icon={TicketIcon} title="Tu historial está vacío">
                Explorá la cartelera y reservá tu próxima fecha. Tus entradas y comprobantes aparecerán acá.
              </EmptyEventList>
            ) : (
              <div className={styles.historyList}>
                {orderHistory.orders.map((order, idx) => {
                  if (!order) return null;
                  const orderState = order.estadoPago || order.estado || order.status || 'PAGADA';
                  const isPagada = (orderState === 'PAGADA' || orderState === 'completado' || orderState === 'paid' || orderState === 'pagado');
                  
                  const createdDate = order.createdAt ? new Date(order.createdAt) : null;
                  const isCreatedValid = createdDate && !isNaN(createdDate.getTime());
                  const formattedCreated = isCreatedValid ? createdDate.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : 'Fecha reciente';

                  const ev = order.eventId || order.evento || {};
                  const evNombre = typeof ev === 'object' ? (ev.nombre || ev.title || 'Evento Recital') : 'Evento Recital';
                  const evLugar = typeof ev === 'object' ? (ev.lugar || ev.venue || 'Tucumán') : 'Tucumán';
                  const evDateObj = typeof ev === 'object' && ev.fecha ? new Date(ev.fecha) : null;
                  const isEvDateValid = evDateObj && !isNaN(evDateObj.getTime());
                  const formattedEvDate = isEvDateValid ? evDateObj.toLocaleDateString('es-AR') : (typeof ev === 'object' && ev.fecha ? ev.fecha : 'Por confirmar');

                  return (
                    <div key={order._id || idx} className={`${styles.orderCard} ${isPagada ? styles.orderCardPaid : ""}`}>
                      <div className={styles.orderCardHeader}>
                        <div className={styles.orderNumberBlock}>
                          <span className={styles.orderNumber}>
                            {order.numeroOrden || `#ORD-${order._id ? order._id.slice(-6).toUpperCase() : idx + 1}`}
                          </span>
                          <span className={styles.orderDate}>
                            Comprado el: {formattedCreated}
                          </span>
                        </div>
                        <span className={isPagada ? styles.orderBadgePaid : styles.orderBadgeOther}>
                          {orderState.toUpperCase()}
                        </span>
                      </div>
                      
                      <div>
                        <h3 className={styles.orderEventTitle}>{evNombre}</h3>
                        <p className={styles.orderEventDetails}>
                          <span>📅 Fecha del evento: {formattedEvDate}</span>
                          <span>📍 Lugar: {evLugar}</span>
                        </p>
                      </div>

                      <div className={styles.orderFooter}>
                        <div>
                          <span className={styles.orderQuantity}>
                            {order.cantidad || 1} x Entrada{order.cantidad > 1 ? 's' : ''}
                          </span>
                          <span className={styles.orderMethod}>
                            Método: {order.metodoPago || 'MercadoPago'}
                          </span>
                        </div>
                        <strong className={styles.orderTotal}>
                          ${order.total || (order.montoTotal ? order.montoTotal : '0')}
                        </strong>
                      </div>
                      {order._id && ev._id && (
                        <Link to={`/compra/confirmacion?orderId=${encodeURIComponent(order.numeroOrden || order._id)}`}>
                          Ver comprobante
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {lightboxImage && (
        <ImageLightboxModal
          src={lightboxImage.src}
          caption={lightboxImage.caption}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>
  );
}
