import { artistAvatarSource } from '../../services/api';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import EditorialHeader from '../../design-system/composites/EditorialHeader/EditorialHeader';
import FollowButton from '../../components/FollowButton/FollowButton';
import { fetchArtistDirectory } from '../../services/userService';
import { fetchEvents } from '../../services/eventService';
import PostList from './PostList';
import styles from './Artists.module.css';

const tabs = [
  ['discover', 'Descubrir'],
  ['following', 'Siguiendo'],
  ['directory', 'Directorio']
];

function ArtistDirectory({ onFollow }) {
  const [query, setQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [sort, setSort] = useState('name');
  const [artists, setArtists] = useState([]);
  const [genres, setGenres] = useState([]);
  const [nextPage, setNextPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const { user, isAuthenticated } = useAuth();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const timeout = setTimeout(async () => {
      try {
        const data = await fetchArtistDirectory({ q: query, genre, sort }, controller.signal);
        if (controller.signal.aborted) return;
        setArtists(data.artists);
        setGenres(data.genres);
        setNextPage(data.nextPage);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 180 : 0);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, genre, sort, isAuthenticated, retry]);

  async function loadMore() {
    setLoadingMore(true);
    setError(false);
    try {
      const data = await fetchArtistDirectory({ q: query, genre, sort, page: nextPage });
      setArtists(current => [...current, ...data.artists.filter(artist => !current.some(item => item._id === artist._id))]);
      setNextPage(data.nextPage);
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  function updateFollow(id, state) {
    setArtists(current => current.map(artist => artist._id === id ? { ...artist, ...state } : artist));
    onFollow({ id, ...state });
    if (sort === 'popular') setRetry(value => value + 1);
  }

  return (
    <section aria-label="Directorio de artistas">
      <div className={styles.filters}>
        <label className={styles.field}>
          Buscar por nombre artístico
          <input type="search" placeholder="Escribí un nombre" maxLength={100} value={query} onChange={event => setQuery(event.target.value)} disabled={loadingMore} />
        </label>
        <label className={styles.field}>
          Género musical
          <select value={genre} onChange={event => setGenre(event.target.value)} disabled={loadingMore}>
            <option value="">Todos los géneros</option>
            {genres.map(item => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          Ordenar por
          <select value={sort} onChange={event => setSort(event.target.value)} disabled={loadingMore}>
            <option value="name">Nombre</option>
            <option value="popular">Más populares</option>
          </select>
        </label>
      </div>

      {loading ? <p role="status">Buscando artistas…</p> : (
        <>
          {error && <p role="alert">No se pudo cargar el directorio. <button className={styles.button} type="button" onClick={() => setRetry(value => value + 1)}>Reintentar</button></p>}
          {!error && !artists.length && <p>No hay artistas que coincidan con tu búsqueda.</p>}
          <div className={styles.directory}>
            {artists.map(artist => {
              const avatar = artistAvatarSource(artist);
              return (
                <article key={artist._id} className={`${styles.card} ${styles.interactiveCard}`}>
                  <Link className={styles.identity} to={`/profile/id/${artist._id}`}>
                    {avatar ? <img className={styles.avatar} src={avatar} alt="" loading="lazy" /> : <span className={styles.avatar} aria-hidden="true">{artist.displayName[0]}</span>}
                    <div><h2>{artist.displayName}</h2>{artist.username && <span>@{artist.username}</span>}</div>
                  </Link>
                  {artist.generosMusicales?.length > 0 && <p>{artist.generosMusicales.join(' · ')}</p>}
                  <p>{artist.followersCount} {artist.followersCount === 1 ? 'seguidor' : 'seguidores'}</p>
                  {artist._id !== (user?._id || user?.id) && (
                    <FollowButton userId={artist._id} isFollowing={artist.isFollowing} onChange={state => updateFollow(artist._id, state)} />
                  )}
                </article>
              );
            })}
          </div>
          {!error && nextPage && <button className={styles.button} type="button" disabled={loadingMore} onClick={loadMore}>{loadingMore ? 'Cargando…' : 'Ver más artistas'}</button>}
        </>
      )}
    </section>
  );
}

function ExploreHighlights({ visible, followChange }) {
  const { user, isAuthenticated } = useAuth();
  const [artists, setArtists] = useState(null);
  const [events, setEvents] = useState(null);
  const [visited, setVisited] = useState(visible);
  const viewerId = user?._id || user?.id;

  useEffect(() => {
    if (visible) setVisited(true);
  }, [visible]);

  useEffect(() => {
    if (!visited) return;
    const controller = new AbortController();
    fetchArtistDirectory({ sort: 'popular' }, controller.signal)
      .then(data => {
        if (!controller.signal.aborted) setArtists(data.artists);
      })
      .catch(() => { if (!controller.signal.aborted) setArtists([]); });
    fetchEvents({ limit: 3 }, controller.signal)
      .then(setEvents)
      .catch(() => { if (!controller.signal.aborted) setEvents([]); });
    return () => controller.abort();
  }, [viewerId, isAuthenticated, visited]);

  useEffect(() => {
    if (!followChange) return;
    setArtists(current => current?.map(artist => artist._id === followChange.id
      ? { ...artist, isFollowing: followChange.isFollowing } : artist) ?? null);
  }, [followChange]);

  if (!visible) return null;
  const suggestions = artists?.filter(artist => artist._id !== viewerId && !artist.isFollowing).slice(0, 3);

  return (
    <aside className={styles.highlights} aria-label="Destacados de la escena">
      <section className={`${styles.card} ${styles.highlightPanel}`} aria-labelledby="explore-featured-artists">
        <h2 id="explore-featured-artists">Artistas para descubrir</h2>
        {artists === null ? <p role="status">Cargando artistas…</p> : suggestions.map(artist => {
          const avatar = artistAvatarSource(artist);
          return (
            <Link className={styles.highlightLink} key={artist._id} to={`/profile/id/${artist._id}`}>
              {avatar ? <img className={styles.avatar} src={avatar} alt="" width="42" height="42" loading="lazy" /> :
                <span className={styles.avatar} aria-hidden="true">{artist.displayName[0]}</span>}
              <span>
                <strong>{artist.displayName}</strong>
                {artist.generosMusicales?.length > 0 && <small>{artist.generosMusicales.slice(0, 2).join(' · ')}</small>}
              </span>
            </Link>
          );
        })}
        <Link className={styles.highlightMore} to="/artists?tab=directory">Ver directorio <span aria-hidden="true">→</span></Link>
      </section>

      <section className={`${styles.card} ${styles.highlightPanel}`} aria-labelledby="explore-upcoming-shows">
        <h2 id="explore-upcoming-shows">Próximos shows</h2>
        {events === null ? <p role="status">Cargando shows…</p> : events.map(event => (
          <Link className={styles.highlightLink} key={event.id} to={`/events/${event.id}`}>
            <span className={styles.highlightImage}>
              <img src={event.imageUrl} alt="" width="52" height="52" loading="lazy" />
            </span>
            <span><strong>{event.title}</strong><small>{event.date} · {event.venue}</small></span>
          </Link>
        ))}
        {events?.length === 0 && <p>No hay fechas publicadas por ahora.</p>}
        <Link className={styles.highlightMore} to="/events">Ver cartelera <span aria-hidden="true">→</span></Link>
      </section>
    </aside>
  );
}

export default function ExploreArtistsPage() {
  const [params] = useSearchParams();
  const requested = params.get('tab');
  const active = tabs.some(([key]) => key === requested) ? requested : 'discover';
  const [followChange, setFollowChange] = useState(null);

  return (
    <>
      <EditorialHeader />
      <main className={styles.page}>
        <div className={styles.exploreColumn}>
          <h1>Explorar artistas</h1>
          <nav className={styles.tabs} aria-label="Explorar artistas">
            {tabs.map(([key, text]) => (
              <Link key={key} to={`/artists?tab=${key}`} aria-current={active === key ? 'page' : undefined}>
                {text}
              </Link>
            ))}
          </nav>
        </div>
        <div className={active === 'directory' ? undefined : styles.exploreLayout}>
          {active === 'directory' ? <ArtistDirectory onFollow={setFollowChange} /> : <PostList key={active} scope={active} />}
          <ExploreHighlights visible={active !== 'directory'} followChange={followChange} />
        </div>
      </main>
    </>
  );
}
