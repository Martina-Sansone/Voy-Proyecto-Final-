import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

const normalizeGenre = genre => typeof genre === 'string' ? genre.trim().normalize('NFC').toUpperCase() : '';

/**
 * HOOK: useEventFilters
 * Encapsula la lógica de negocio para filtrar eventos dinámicamente.
 * 
 * @param {Array} events - Lista original de eventos desde la API.
 * @returns {Object} Filtros, opciones disponibles y resultados.
 */
export function useEventFilters(events = []) {
  const [activeGenre,       setActiveGenre]       = useState("");
  const [activeLugar,       setActiveLugar]       = useState("TODOS");
  const [activeFecha,       setActiveFecha]       = useState("TODOS");
  const [sortBy,            setSortBy]            = useState("fecha");

  const [searchParams, setSearchParams] = useSearchParams();
  const searchQuery = (searchParams.get("q") || "").toLowerCase();
  const maxPrice = searchParams.get("maxPrice");
  const hasActiveFilters = Boolean(searchQuery || activeGenre || maxPrice) ||
    activeLugar !== "TODOS" || activeFecha !== "TODOS";

  const resetFilters = () => {
    setActiveGenre("");
    setActiveLugar("TODOS");
    setActiveFecha("TODOS");
    setSortBy("fecha");
    searchParams.delete("q");
    searchParams.delete("maxPrice");
    setSearchParams(searchParams, { replace: true });
  };

  const filteredEvents = useMemo(() => {
    const list = events.filter((evt) => {
      const matchesSearch = searchQuery === "" ||
        (evt.title && evt.title.toLowerCase().includes(searchQuery)) ||
        (evt.venue && evt.venue.toLowerCase().includes(searchQuery)) ||
        (evt.artists && evt.artists.some(a => a.nombre && a.nombre.toLowerCase().includes(searchQuery)));

      const matchesGenre = !activeGenre || evt.genres?.some(genre => normalizeGenre(genre) === activeGenre);

      const matchesLugar = activeLugar === "TODOS" || evt.venue === activeLugar;
      const matchesFecha = activeFecha === "TODOS" || evt.date  === activeFecha;
      
      const matchesPrice = !maxPrice || (evt.rawPrice || 0) <= Number(maxPrice);

      return matchesSearch && matchesGenre && matchesLugar && matchesFecha && matchesPrice;
    });

    // Ordenamiento
    const sorted = [...list];
    if (sortBy === "alfabetico") {
      sorted.sort((a, b) => (a.title || "").localeCompare(b.title || "", "es", { sensitivity: "base" }));
    } else if (sortBy === "precio_asc") {
      sorted.sort((a, b) => (a.rawPrice || 0) - (b.rawPrice || 0));
    } else if (sortBy === "precio_desc") {
      sorted.sort((a, b) => (b.rawPrice || 0) - (a.rawPrice || 0));
    } else if (sortBy === "popular") {
      sorted.sort((a, b) => (b.attendeesCount || 0) - (a.attendeesCount || 0));
    }

    return sorted;
  }, [events, searchQuery, activeGenre, activeLugar, activeFecha, maxPrice, sortBy]);

  const availableGenres = useMemo(
    () => [...new Set(events.flatMap(event => event.genres || []).map(normalizeGenre).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'es')),
    [events]
  );

  const availableLugares = useMemo(
    () => [...new Set(events.map(e => e.venue).filter(Boolean))].sort(),
    [events]
  );
  
  const availableFechas = useMemo(
    () => [...new Set(events.map(e => e.date).filter(Boolean))],
    [events]
  );

  return {
    activeGenre,
    setActiveGenre,
    availableGenres,
    activeLugar,
    setActiveLugar,
    availableLugares,
    activeFecha,
    setActiveFecha,
    availableFechas,
    sortBy,
    setSortBy,
    resetFilters,
    hasActiveFilters,
    filteredEvents
  };
}
