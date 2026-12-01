import { useEffect, useState } from 'react';
import { EventCard } from '../../design-system';
import { fetchArtistEvents } from '../../services/eventService';
import styles from './ProfilePage.module.css';

export default function ArtistEvents({ artistId, active }) {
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
      {events && (
        <>
          {events.upcoming.length ? (
            <div className={styles.eventsGrid}>
              {events.upcoming.map(event => <EventCard key={event.id} {...event} />)}
            </div>
          ) : <p className={styles.emptyText}>Este artista aún no tiene próximas fechas confirmadas.</p>}
          <section className={styles.eventsHistory} aria-labelledby="artist-events-history">
            <h2 id="artist-events-history">Shows pasados y cancelados</h2>
            {events.other.length ? (
              <div className={styles.eventsGrid}>
                {events.other.map(event => (
                  <EventCard
                    key={event.id}
                    {...event}
                    status={event.status === 'CANCELADO' ? 'CANCELADO' : 'FINALIZADO'}
                    statusTone="neutral"
                  />
                ))}
              </div>
            ) : <p className={styles.emptyText}>No hay shows pasados o cancelados para mostrar.</p>}
          </section>
        </>
      )}
    </section>
  );
}
