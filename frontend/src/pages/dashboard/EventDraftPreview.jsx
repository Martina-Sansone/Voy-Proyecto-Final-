import { useState } from "react";
import { CalendarDays, Clock, MapPin, Ticket } from "lucide-react";
import { EventCard, PreviewPanel } from "../../design-system";
import { formatEventDate } from "../../services/eventService";
import { formatPrice } from "../../utils/helpers";
import styles from "./EventFormPage.module.css";

export default function EventDraftPreview({ form, artists, genres, flyer }) {
  const [view, setView] = useState("card");
  const lineup = artists.filter(artist => artist.nombre.trim());
  const draft = {
    title: form.nombre.trim() || "Tu próxima fecha",
    imageUrl: flyer,
    date: form.fecha ? formatEventDate(form.fecha) : "",
    time: form.hora ? `${form.hora} HS` : "",
    venue: form.lugar.trim(),
    price: form.precio !== "" && Number(form.precio) >= 0 ? formatPrice(Number(form.precio)) : "",
    artists: lineup,
    genres,
  };
  const metadata = [
    [CalendarDays, draft.date], [Clock, draft.time], [MapPin, draft.venue], [Ticket, draft.price],
  ];

  return (
    <PreviewPanel title="Así se va a ver tu fecha" collapsible>
      <div className={styles.draftSwitcher} role="group" aria-label="Formato de vista previa">
        <button type="button" aria-pressed={view === "card"} onClick={() => setView("card")}>Tarjeta de cartelera</button>
        <button type="button" aria-pressed={view === "detail"} onClick={() => setView("detail")}>Detalle del evento</button>
      </div>
      {view === "card" ? <EventCard {...draft} status="" preview /> : (
        <div className={styles.draftDetail}>
          {flyer && <img src={flyer} alt="" />}
          <div className={styles.draftContent}>
            <h3>{draft.title}</h3>
            {metadata.some(([, value]) => value) && <ul className={styles.draftMeta}>
              {metadata.map(([Icon, value], index) => value && (
                <li key={index}><Icon size={16} aria-hidden="true" />{value}</li>
              ))}
            </ul>}
            {genres.length > 0 && <p>{genres.join(" · ")}</p>}
            {form.descripcion.trim() && <div><h4>La movida</h4><p>{form.descripcion.trim()}</p></div>}
            {lineup.length > 0 && <div>
              <h4>Lineup</h4>
              <ul>{lineup.map((artist, index) => <li key={index}>{artist.nombre.trim()}</li>)}</ul>
            </div>}
          </div>
        </div>
      )}
    </PreviewPanel>
  );
}
