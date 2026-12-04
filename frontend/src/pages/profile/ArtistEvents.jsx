import { useEffect, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { EmptyPanel, EventCard } from '../../design-system';
import { fetchArtistEvents } from '../../services/eventService';
import styles from './ProfilePage.module.css';

export default function ArtistEvents({ artistId, active, onCreatePost }) {
  const [events, setEvents] = useState(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    fetchArtistEvents(artistId, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setEvents(data);
        setError(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [active, artistId, attempt]);

  if (!active) return null;

  return (
    <section className={`${styles.sectionBlock} ${styles.artistTabPanel}`} aria-label="Shows del artista">
      <h2>Próximos shows</h2>
      {error && (
        <p role="alert">No se pudieron cargar los shows. <button type="button" onClick={() => { setError(false); setAttempt(attempt + 1); }}>Reintentar</button></p>
      )}
      {!events && !error && <p role="status">Cargando shows…</p>}
      {events && !error && (events.length ? (
        <div className={styles.eventsGrid}>
          {events.map(event => <EventCard key={event.id} {...event} />)}
        </div>
      ) : (
        <EmptyPanel icon={CalendarDays} heading="h3" title="Todavía no hay fechas anunciadas"
          text={onCreatePost
            ? 'Cuando una productora te sume al lineup de un evento publicado, la fecha aparece acá. Mientras tanto, mové la previa con un adelanto o una encuesta.'
            : 'La escena sigue en movimiento. Encontrá otras fechas en la cartelera.'}
          action={onCreatePost ? { label: 'Crear publicación', onClick: onCreatePost }
            : { label: 'Ver cartelera', to: '/events' }} />
      ))}
    </section>
  );
}
