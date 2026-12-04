import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { checkUsername, getMyProfile, updateMyProfile } from "../../services/userService";
import { getReturnPath } from "../../utils/helpers";
import LogoVoy from "../../components/LogoVoy/LogoVoy";
import { ImageUpload } from "../../design-system";
import { ARTIST_SOCIAL_LINKS, GENRES, getSpotifyArtistLink } from "../profile/artistProfileFields";
import LiveProfilePreview from "./LiveProfilePreview";
import styles from "./OnboardingPage.module.css";

const STEPS = [
  { title: "¿Cómo se llama tu proyecto?", description: "Elegí el nombre y el usuario que se van a ver en tu perfil.", label: "Identidad artística" },
  { title: "¿Cómo suena tu proyecto?", description: "Contá quiénes son y qué música hacen. Podés completar esta parte después.", label: "Sobre el proyecto" },
  { title: "¿Dónde se puede escuchar tu música?", description: "Sumá tus enlaces cuando quieras. Todos son opcionales.", label: "Música y redes" },
  { title: "¿Qué imágenes representan tu proyecto?", description: "Podés subir una foto o un logo y una portada. Hasta 4 MB por imagen.", label: "Imagen del perfil" },
];
const IMAGE_LIMIT = 4 * 1024 * 1024;

function ImageField({ label, image, disabled, onChange, onError, onLoading }) {
  function onSelect([file]) {
    if (!file.type.startsWith("image/") || file.size > IMAGE_LIMIT) {
      onError("Elegí una imagen de hasta 4 MB.");
      return;
    }

    onError("");
    onLoading(1);
    const reader = new FileReader();
    reader.onload = () => onChange(reader.result);
    reader.onerror = () => onError("No se pudo leer la imagen. Intentá de nuevo.");
    reader.onloadend = () => onLoading(-1);
    reader.readAsDataURL(file);
  }

  return (
    <ImageUpload label={label} selected={Boolean(image)} disabled={disabled} onSelect={onSelect}
      onRemove={() => onChange("")} removeLabel={`Quitar ${label.toLowerCase()}`} />
  );
}

export default function ArtistOnboardingPage() {
  const { updateUser } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from;
  const returnPath = from?.pathname === "/onboarding/artista" ? null : getReturnPath(from);
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filesLoading, setFilesLoading] = useState(0);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const heading = useRef(null);
  const ready = Boolean(form);

  useEffect(() => {
    let active = true;
    getMyProfile().then(account => {
      if (!active) return;
      if (account.onboardingCompleted !== false) {
        navigate("/profile/me", { replace: true });
        return;
      }
      setProfile(account);
      setForm(previous => previous ?? ({
        nombreArtistico: account.nombreArtistico || "",
        username: account.username || "",
        ubicacion: account.ubicacion || "",
        bio: account.bio || "",
        lema: account.lema || "",
        generosMusicales: account.generosMusicales || [],
        redesSociales: Object.fromEntries(ARTIST_SOCIAL_LINKS.map(({ key }) => [key, account.redesSociales?.[key] || ""])),
        avatarUrl: account.avatarUrl || account.fotoPerfil || account.avatar || "",
        bannerImagen: account.bannerImagen || "",
      }));
    }).catch(() => {
      if (active) setError("No se pudo cargar tu perfil.");
    });
    return () => { active = false; };
  }, [loadAttempt, navigate]);

  useEffect(() => {
    heading.current?.focus();
  }, [step, ready]);

  function change(key, value) {
    setForm(previous => ({ ...previous, [key]: value }));
    setError("");
  }

  function textField(key, label, props = {}) {
    return (
      <label className={styles.fieldGroup}>
        <span className={styles.label}>{label}</span>
        <input {...props} name={key} disabled={busy} className={`${styles.input} ${styles.artistInput}`} value={form[key]}
          onChange={event => change(key, event.target.value)} />
      </label>
    );
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || filesLoading) return;
    setError("");
    setBusy(true);
    try {
      if (step === 0) {
        const username = form.username.trim().toLowerCase();
        if (!form.nombreArtistico.trim()) {
          setError("Ingresá el nombre de tu proyecto.");
          return;
        }
        if (!/^[a-z0-9._]+$/.test(username) || ["me", "edit", ".", ".."].includes(username)) {
          setError("Elegí un usuario válido. Podés usar letras, números, puntos y guión bajo.");
          return;
        }
        if (username !== profile.username && !(await checkUsername(username)).available) {
          setError("Ese usuario ya está en uso. Elegí otro.");
          return;
        }
      }
      if (step === 2 && form.redesSociales.spotify.trim() && !getSpotifyArtistLink(form.redesSociales.spotify)) {
        setError("Pegá el enlace al perfil de artista de Spotify, que empieza con https://open.spotify.com/artist/.");
        return;
      }
      if (step < STEPS.length - 1) {
        setStep(step + 1);
        return;
      }

      const updated = await updateMyProfile({
        ...form,
        lema: form.lema.trim(),
        ubicacion: form.ubicacion.trim(),
        avatar: form.avatarUrl,
        fotoPerfil: form.avatarUrl,
        onboardingCompleted: true,
      });
      updateUser(updated);
      localStorage.setItem("onboardingDone", "true");
      navigate(returnPath || "/profile/me", { replace: true });
    } catch (err) {
      const message = err.response?.data?.mensaje;
      if (step === 3 && message) {
        if (/usuario|nombre artístico/i.test(message)) setStep(0);
        else if (/enlace/i.test(message)) setStep(2);
      }
      setError(message || (step === 0 ? "No se pudo verificar el usuario. Intentá de nuevo." : "No se pudo guardar tu perfil. Intentá de nuevo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.page}>
      <nav className={styles.nav}>
        <LogoVoy inverse />
        <div className={styles.stepsIndicator}>
          Paso {step + 1} de {STEPS.length} <span className={styles.stepActive}>{STEPS[step].label}</span>
        </div>
      </nav>
      <main className={styles.main}>
        {!form ? (
          error ? (
            <div className={styles.artistForm}>
              <p className={styles.artistError} role="alert">{error}</p>
              <button type="button" className={styles.btnBack} onClick={() => { setError(""); setLoadAttempt(loadAttempt + 1); }}>
                Reintentar
              </button>
            </div>
          ) : <p role="status">Cargando tu perfil…</p>
        ) : (
          <form className={`${styles.artistForm} ${styles.artistFinalForm}`} onSubmit={submit} noValidate>
            <h1 className={styles.stepTitle} ref={heading} tabIndex={-1}>{STEPS[step].title}</h1>
            <p className={styles.stepSubtitle}>{STEPS[step].description}</p>

            <div className={styles.artistImageLayout}>
              <div>
              {step === 0 && <>
                {textField("nombreArtistico", "Nombre artístico", { required: true, maxLength: 100 })}
                {textField("username", "Usuario público", { required: true, autoCapitalize: "none", spellCheck: false })}
                {textField("ubicacion", "Ubicación", { placeholder: "Ciudad, provincia" })}
              </>}

              {step === 1 && <>
                <label className={styles.fieldGroup}>
                  <span className={styles.label}>Biografía</span>
                  <textarea className={styles.textarea} maxLength={280} rows={4} value={form.bio}
                    onChange={event => change("bio", event.target.value)} />
                </label>
                {textField("lema", "Frase de presentación", { maxLength: 100 })}
                <div className={styles.fieldGroup} role="group" aria-label="Géneros musicales">
                  <span className={styles.label}>Géneros musicales</span>
                  <div className={styles.chipGrid}>
                    {[...new Set([...GENRES, ...form.generosMusicales])].map(genre => {
                      const selected = form.generosMusicales.includes(genre);
                      return (
                        <button type="button" key={genre} aria-pressed={selected}
                          className={`${styles.chip} ${selected ? styles.chipActiveGenre : ""}`}
                          onClick={() => change("generosMusicales", selected
                            ? form.generosMusicales.filter(item => item !== genre)
                            : [...form.generosMusicales, genre])}>
                          {genre}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>}

              {step === 2 && ARTIST_SOCIAL_LINKS.map(({ key, label, placeholder }) => (
                <label key={key} className={styles.fieldGroup}>
                  <span className={styles.label}>{label}</span>
                  <input className={`${styles.input} ${styles.artistInput}`} placeholder={placeholder}
                    inputMode={key === "instagram" ? "text" : "url"} value={form.redesSociales[key]}
                    onChange={event => change("redesSociales", { ...form.redesSociales, [key]: event.target.value })} />
                </label>
              ))}

              {step === 3 && (
                <div className={styles.artistImages}>
                    <ImageField label="Foto o logo" image={form.avatarUrl} onChange={image => change("avatarUrl", image)}
                      disabled={busy || filesLoading > 0} onError={setError} onLoading={delta => setFilesLoading(count => count + delta)} />
                    <ImageField label="Portada" image={form.bannerImagen} onChange={image => change("bannerImagen", image)}
                      disabled={busy || filesLoading > 0} onError={setError} onLoading={delta => setFilesLoading(count => count + delta)} />
                </div>
              )}
              </div>
              <LiveProfilePreview artist data={form} profile={profile} />
            </div>

            {error && <p className={styles.artistError} role="alert">{error}</p>}
            <div className={styles.btnRow}>
              {step > 0 && <button type="button" className={styles.btnBack} disabled={busy || filesLoading > 0}
                onClick={() => { setError(""); setStep(step - 1); }}>Atrás</button>}
              <button type="submit" className={styles.btnPrimary} disabled={busy || filesLoading > 0}>
                {step < 3 ? "Siguiente" : busy ? "Guardando…" : returnPath ? "Guardar y continuar" : "Guardar y ver mi perfil"}
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
