import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useEvents } from "../../../../hooks/useEvents";
import FlyerCard3D from "../FlyerCard3D/FlyerCard3D";
import FeaturedEventCard from "../FeaturedEventCard/FeaturedEventCard";
import styles from "../../LandingPage.module.css";

/** Datos hardcodeados — Shows destacados semana 25–31 de mayo 2026 */
const FEATURED_SHOWS = [
  {
    id: 2,
    img: "/flyer-las-cosas-inexplicables.png",
    alt: "Los Días No Vividos, Debut de Lacrifagia, Para Salir de la Oscuridad",
    title: "Los Días No Vividos",
    subtitle: "Debut de Lacrifagia · Para Salir de la Oscuridad",
    date: "13.09.2026",
    time: "21hs",
    venue: "Utopía House, Bernabé Aráoz 189",
    price: "Anticipadas $2500",
    genre: "POST-HARDCORE / EMO",
    status: "DISPONIBLE",
    statusTone: "success",
  },
  {
    id: 4,
    img: "/flyer-sabbath-fest.png",
    alt: "Sabbath Fest, Las Maldiciones, Danny Proyectil, Lacrifagia",
    title: "Sabbath Fest, Edición Tucumán",
    subtitle: "Las Maldiciones · Danny Proyectil · Lacrifagia",
    date: "07.11.2026",
    time: "21hs",
    venue: "Casa Barrio, 9 de Julio 1032",
    price: "Anticipadas $5000",
    genre: "METAL / STONER / DOOM",
    status: "DISPONIBLE",
    statusTone: "success",
  },
  {
    id: 1,
    img: "/flyer-danny-proyectil.png",
    alt: "New Direction Show, Danny Proyectil, Entre Penumbras, Lacrifagia",
    title: "New Direction Show",
    subtitle: "Danny Proyectil · Entre Penumbras · Lacrifagia · Para Salir de la Oscuridad",
    date: "12.09.2026",
    time: "19hs",
    venue: "Oskar, Virgen de la Merced 611",
    price: "Anticipadas $3500",
    genre: "POST-PUNK / GRUNGE",
    status: "DISPONIBLE",
    statusTone: "success",
  },
];

/**
 * FeaturedCarousel — Carrusel de shows destacados de la semana
 * Trae los eventos del backend. 3 flyers: 1 central grande + 2 laterales.
 * Navegación con flechas prev/next + dots. Card del evento central debajo.
 */
export default function FeaturedCarousel() {
  const [activeIndex, setActiveIndex] = useState(1);

  // Traemos los eventos del backend sin límite estricto para poder buscar los destacados
  const { events: backendEvents, isLoading } = useEvents();

  // Filtrar los eventos destacados configurados por el administrador
  const getFeaturedAndPaddedEvents = () => {
    if (isLoading || !backendEvents || backendEvents.length === 0) return [];

    const featuredTitles = [
      "Los Días No Vividos",
      "Sabbath Fest, Edición Tucumán",
      "New Direction Show"
    ];

    // Find each of the featured events in backendEvents by matching title
    const featured = featuredTitles
      .map(title => backendEvents.find(evt => evt.title === title))
      .filter(Boolean);

    // If we have all 3, return them
    if (featured.length === 3) {
      return featured;
    }

    // Otherwise, fill with whatever is available, but prioritize the ones we want
    let finalEvents = [...featured];
    for (const evt of backendEvents) {
      if (finalEvents.length >= 3) break;
      if (!finalEvents.some(fe => fe.id === evt.id)) {
        finalEvents.push(evt);
      }
    }
    return finalEvents;
  };

  const activeEventsList = getFeaturedAndPaddedEvents();

  // Mezclamos: si el backend tiene eventos, los usamos; si no (cargando/error), usamos los hardcodeados
  const shows = activeEventsList.length > 0
    ? activeEventsList.map(evt => ({
        id: evt.id,
        img: evt.imageUrl || FEATURED_SHOWS[0].img,
        alt: evt.title,
        title: evt.title,
        subtitle: (evt.artists || []).map(a => typeof a === 'string' ? a : a.nombre || a.name || '').join(' · '),
        date: evt.date,
        time: evt.time,
        venue: evt.venue,
        price: evt.price,
        genre: (evt.genres || []).join(' / '),
        status: evt.status,
        statusTone: evt.statusTone,
        // datos extra para la card
        genres: evt.genres,
        artists: evt.artists,
        capacity: evt.capacity,
        _raw: evt,
      }))
    : FEATURED_SHOWS;

  const navigate = useNavigate();
  const [slideDir,  setSlideDir]          = useState('right'); // 'left' | 'right'
  const [cardAnimKey, setCardAnimKey]     = useState(0);

  const total = shows.length;
  const canSlide = total > 1;
  // La lista de la API puede ser más corta que los flyers iniciales.
  const centerIdx = activeIndex % total;

  const prev = () => {
    setSlideDir('left');
    setCardAnimKey(k => k + 1);
    setActiveIndex((centerIdx - 1 + total) % total);
  };
  const next = () => {
    setSlideDir('right');
    setCardAnimKey(k => k + 1);
    setActiveIndex((centerIdx + 1) % total);
  };
  const goTo = (i) => {
    setSlideDir(i > centerIdx ? 'right' : 'left');
    setCardAnimKey(k => k + 1);
    setActiveIndex(i);
  };

  const leftIdx  = (centerIdx - 1 + total) % total;
  const rightIdx = (centerIdx + 1) % total;

  const activeShow = shows[centerIdx];
  // Para la card de evento usamos los datos reales del backend si existen
  const featuredEvent = activeShow?._raw || null;

  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef(0);
  const hasDraggedRef = useRef(false);

  const clampDrag = (rawDiff) => {
    const maxOffset = 120;
    if (Math.abs(rawDiff) <= maxOffset) return rawDiff;
    // Resistencia elástica para evitar que las tarjetas salgan de los límites
    const overdrag = Math.abs(rawDiff) - maxOffset;
    const dampedOverdrag = Math.pow(overdrag, 0.65) * 2;
    return Math.sign(rawDiff) * (maxOffset + dampedOverdrag);
  };

  const handleTouchStart = (e) => {
    if (e.touches && e.touches[0]) {
      setIsDragging(true);
      hasDraggedRef.current = false;
      startXRef.current = e.touches[0].clientX;
    }
  };

  const handleTouchMove = (e) => {
    if (!isDragging || !e.touches || !e.touches[0]) return;
    const currentX = e.touches[0].clientX;
    const rawDiff = currentX - startXRef.current;
    if (Math.abs(rawDiff) > 5) {
      hasDraggedRef.current = true;
    }
    setDragX(clampDrag(rawDiff));
  };

  const handleTouchEnd = () => {
    if (isDragging) {
      setIsDragging(false);
      if (dragX > 40) {
        prev();
      } else if (dragX < -40) {
        next();
      }
      setDragX(0);
    }
  };

  const handleMouseDown = (e) => {
    setIsDragging(true);
    hasDraggedRef.current = false;
    startXRef.current = e.clientX;
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    const rawDiff = e.clientX - startXRef.current;
    if (Math.abs(rawDiff) > 5) {
      hasDraggedRef.current = true;
    }
    setDragX(clampDrag(rawDiff));
  };

  const handleMouseUp = () => {
    if (isDragging) {
      setIsDragging(false);
      if (dragX > 40) {
        prev();
      } else if (dragX < -40) {
        next();
      }
      setDragX(0);
    }
  };

  // Cálculo del progreso de arrastre (-1 a 1) para escalado y opacidad dinámica en tiempo real
  const progress = Math.max(-1, Math.min(1, dragX / 120));

  const leftScale     = 0.88 + Math.max(0, progress) * 0.12;
  const leftOpacity   = 0.45 + Math.max(0, progress) * 0.55;

  const centerScale   = 1 - Math.abs(progress) * 0.12;
  const centerOpacity = 1 - Math.abs(progress) * 0.55;

  const rightScale    = 0.88 + Math.max(0, -progress) * 0.12;
  const rightOpacity  = 0.45 + Math.max(0, -progress) * 0.55;

  return (
    <section className={styles.featuredSection}>
      {/* Header estilo QUÉ ES VOY: centrado con líneas a los costados */}
      <div className={styles.featuredHeader}>
        <div className={styles.featuredDivider} />
        <div className={styles.featuredHeaderCenter}>
          <span className={styles.featuredDiamond}>♦</span>
          <span className={styles.featuredLabel}>SHOWS DESTACADOS DE LA SEMANA</span>
          <span className={styles.featuredDiamond}>♦</span>
        </div>
        <div className={styles.featuredDivider} />
      </div>

      {/* Stage del carrusel con soporte táctil y arrastre interactivo en tiempo real */}
      <div
        className={styles.carouselStage}
        onTouchStart={canSlide ? handleTouchStart : undefined}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onMouseDown={canSlide ? handleMouseDown : undefined}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDragStart={(e) => e.preventDefault()}
        style={canSlide ? { cursor: isDragging ? 'grabbing' : 'grab' } : undefined}
      >
        {canSlide && (
          <button
            className={`${styles.carouselArrow} ${styles.carouselArrowLeft}`}
            onClick={prev}
            aria-label="Evento anterior"
          >
            ‹
          </button>
        )}

        <div
          className={styles.carouselTrack}
          style={{
            transform: `translateX(${dragX}px)`,
            transition: isDragging ? 'none' : 'transform 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <div
            hidden={!canSlide}
            style={{
              transform: `scale(${leftScale})`,
              opacity: leftOpacity,
              transition: isDragging ? 'none' : 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
              pointerEvents: isDragging ? 'none' : 'auto',
            }}
          >
            <FlyerCard3D
              show={shows[leftIdx]}
              isCenter={false}
              key={`left-${leftIdx}`}
              onCardClick={() => !hasDraggedRef.current && goTo(leftIdx)}
            />
          </div>

          <div
            style={{
              transform: `scale(${centerScale})`,
              opacity: centerOpacity,
              transition: isDragging ? 'none' : 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
              pointerEvents: isDragging ? 'none' : 'auto',
            }}
          >
            <FlyerCard3D
              show={shows[centerIdx]}
              isCenter={true}
              key={`center-${centerIdx}`}
              onCardClick={() => !hasDraggedRef.current && navigate(featuredEvent?.id ? `/events/${featuredEvent.id}` : '/events')}
            />
          </div>

          <div
            hidden={!canSlide}
            style={{
              transform: `scale(${rightScale})`,
              opacity: rightOpacity,
              transition: isDragging ? 'none' : 'all 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
              pointerEvents: isDragging ? 'none' : 'auto',
            }}
          >
            <FlyerCard3D
              show={shows[rightIdx]}
              isCenter={false}
              key={`right-${rightIdx}`}
              onCardClick={() => !hasDraggedRef.current && goTo(rightIdx)}
            />
          </div>
        </div>

        {canSlide && (
          <button
            className={`${styles.carouselArrow} ${styles.carouselArrowRight}`}
            onClick={next}
            aria-label="Siguiente evento"
          >
            ›
          </button>
        )}
      </div>

      {/* Dots indicadores */}
      {canSlide && (
        <div className={styles.carouselDots} role="tablist" aria-label="Slides del carrusel">
          {shows.map((_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === centerIdx}
              className={`${styles.carouselDot} ${i === centerIdx ? styles.carouselDotActive : ''}`}
              onClick={() => goTo(i)}
              aria-label={`Ir al evento ${i + 1}`}
            />
          ))}
        </div>
      )}

      {/* Card del evento destacado — key cambia al navegar → fade-in animado */}
      <FeaturedEventCard
        key={`fec-${cardAnimKey}`}
        event={featuredEvent || (activeShow ? { ...activeShow, genres: activeShow.genre ? activeShow.genre.split(' / ') : [], artists: [] } : null)}
        isLoading={isLoading}
        slideDir={slideDir}
      />

    </section>
  );
}
