import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { getMyProfile, updateMyProfile, checkUsername, GRADIENTS, AVATAR_COLORS } from "../../services/userService";
import LogoVoy from "../../components/LogoVoy/LogoVoy";
import { ImageUpload } from "../../design-system";
import { MapPinIcon, EditIcon } from "../../components/icons";
import { ARTIST_SOCIAL_LINKS, GENRES, getSpotifyArtistLink } from "./artistProfileFields";
import LiveProfilePreview from "../auth/LiveProfilePreview";
import styles from "./ProfileEditPage.module.css";

const VIBES_OPTIONS = [
  "Pogo", "Dance floor", "Karaoke", "Contemplación", "Mosh pit",
  "Cerveza en mano", "Fotógrafo", "Arte en vivo", "Noctámbulo",
  "Guitarrero", "Baterista de corazón", "Synth lover",
];

export default function ProfileEditPage() {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  const [form, setForm] = useState({
    nombre:           "",
    nombreArtistico:  "",
    username:         "",
    lema:             "",
    bio:              "",
    ubicacion:        "",
    avatarUrl:        "",
    artistasFavoritos:"",
    recitalMemorable: "",
    redesSociales:    {},
    generosMusicales: [],
    vibes:            [],
    avatarColor:      AVATAR_COLORS?.[0]?.value || "#00FF9F",
    gradientKey:      "g1",
    bannerImagen:     "",
  });

  const [loading,  setLoading]  = useState(true);
  const [isArtist, setIsArtist] = useState(false);
  const [saving,   setSaving]   = useState(false);
  const [readingAvatar, setReadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const isFan = user?.role === "client";

  const [usernameStatus, setUsernameStatus] = useState(null);
  const debounceRef      = useRef(null);
  const originalUsername = useRef("");
  const originalSocialLinks = useRef({});
  const genreOptions = useRef(GENRES);

  const handleFileChange = ([file]) => {
    setReadingAvatar(true);
    const reader = new FileReader();
    reader.onload = () => handleChange("avatarUrl", reader.result);
    reader.onerror = () => setFeedback({ type: "error", msg: "No se pudo leer la foto. Probá con otra imagen." });
    reader.onloadend = () => setReadingAvatar(false);
    reader.readAsDataURL(file);
  };

  const handleBannerFileChange = ([file]) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64Data = event.target.result;
      handleChange("bannerImagen", base64Data);
    };
    reader.readAsDataURL(file);
  };

  // ── Cargar perfil ──────────────────────────────────────────────
  useEffect(() => {
    getMyProfile()
      .then(async (profile) => {
        setIsArtist(profile.role === "artist");
        if (profile.generosMusicales?.length) {
          genreOptions.current = [...new Set([...GENRES, ...profile.generosMusicales])];
        }
        let initialUsername = profile.username || "";
        if (!initialUsername && profile.nombre) {
          const base = profile.nombre.toLowerCase()
            .trim()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9._]/g, "");
          try {
            const check = await checkUsername(base);
            if (check.available) {
              initialUsername = base;
            } else {
              initialUsername = `${base}${Math.floor(100 + Math.random() * 900)}`;
            }
          } catch {
            initialUsername = base;
          }
        }
        
        originalUsername.current = profile.username || initialUsername;
        
        if (initialUsername) {
          if (initialUsername === originalUsername.current) {
            setUsernameStatus("own");
          } else {
            setUsernameStatus("checking");
            checkUsername(initialUsername)
              .then(({ available }) => {
                setUsernameStatus(available ? "available" : "taken");
              })
              .catch(() => setUsernameStatus(null));
          }
        } else {
          setUsernameStatus("empty");
        }

        const socialLinks = {
          instagram: profile.redesSociales?.instagram || "",
          spotify: profile.redesSociales?.spotify || "",
          youtube: profile.redesSociales?.youtube || "",
          web: profile.redesSociales?.web || "",
        };
        originalSocialLinks.current = socialLinks;
        setForm({
          nombre:           profile.nombre                || "",
          nombreArtistico:  profile.nombreArtistico       || "",
          username:         initialUsername,
          lema:             profile.lema                  || "",
          bio:              profile.bio                   || "",
          ubicacion:        profile.ubicacion             || "",
          avatarUrl:        profile.avatarUrl || profile.fotoPerfil || profile.avatar || "",
          artistasFavoritos:profile.artistasFavoritos    || "",
          recitalMemorable: profile.recitalMemorable    || "",
          redesSociales:    socialLinks,
          generosMusicales: profile.generosMusicales     || [],
          vibes:            profile.vibeEnShows          || [],
          avatarColor:      profile.avatarColor          || (AVATAR_COLORS?.[0]?.value || "#00FF9F"),
          gradientKey:      profile.bannerGradiente      || "g1",
          bannerImagen:     profile.bannerImagen         || "",
        });
      })
      .catch((err) => console.error("[ProfileEdit] Error:", err))
      .finally(() => setLoading(false));
  }, []);

  // ── Username debounce ──────────────────────────────────────────
  const handleUsernameChange = useCallback((value) => {
    setForm((prev) => ({ ...prev, username: value }));
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!value.trim()) { setUsernameStatus("empty"); return; }
    if (value === originalUsername.current) { setUsernameStatus("own"); return; }
    setUsernameStatus("checking");
    debounceRef.current = setTimeout(() => {
      checkUsername(value)
        .then(({ available }) => setUsernameStatus(available ? "available" : "taken"))
        .catch(() => setUsernameStatus(null));
    }, 400);
  }, []);

  const handleChange = (field, val) => {
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const handleRedSocial = (network, val) => {
    setForm((prev) => ({
      ...prev,
      redesSociales: { ...prev.redesSociales, [network]: val },
    }));
  };

  const toggleGenero = (g) => {
    setForm((prev) => {
      const exists = prev.generosMusicales.includes(g);
      const next   = exists
        ? prev.generosMusicales.filter((x) => x !== g)
        : [...prev.generosMusicales, g];
      return { ...prev, generosMusicales: next };
    });
  };

  const toggleVibe = (v) => {
    setForm((prev) => {
      const exists = prev.vibes.includes(v);
      const next   = exists
        ? prev.vibes.filter((x) => x !== v)
        : [...prev.vibes, v];
      return { ...prev, vibes: next };
    });
  };

  // ── Guardar ───────────────────────────────────────────────────
  const handleSave = async () => {
    if (usernameStatus === "taken") {
      setFeedback({ type: "error", msg: "El nombre de usuario ya está en uso." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const changedSocialLinks = Object.fromEntries(
        Object.entries(form.redesSociales).filter(([key, value]) => value !== originalSocialLinks.current[key])
      );
      if (isArtist && changedSocialLinks.spotify?.trim() && !getSpotifyArtistLink(changedSocialLinks.spotify)) {
        setFeedback({ type: "error", msg: "Pegá el enlace al perfil de artista de Spotify, que empieza con https://open.spotify.com/artist/." });
        document.getElementById("profile-spotify")?.focus();
        return;
      }
      const payload = {
        nombre:           form.nombre,
        ...(isArtist && { nombreArtistico: form.nombreArtistico }),
        username:         form.username,
        lema:             form.lema,
        bio:              form.bio,
        ubicacion:        form.ubicacion,
        avatar:           form.avatarUrl,
        avatarUrl:        form.avatarUrl,
        fotoPerfil:       form.avatarUrl,
        artistasFavoritos:form.artistasFavoritos,
        recitalMemorable: form.recitalMemorable,
        redesSociales:    changedSocialLinks,
        generosMusicales: form.generosMusicales,
        vibeEnShows:      form.vibes,
        avatarColor:      form.avatarColor,
        bannerGradiente:  form.gradientKey,
        bannerImagen:     form.bannerImagen,
      };

      const updated = await updateMyProfile(payload);
      if (updateUser) updateUser(updated);
      setFeedback({ type: "success", msg: "¡Perfil actualizado con éxito!" });
      setTimeout(() => {
        navigate(`/profile/${updated.username || user?.username || "me"}`);
      }, 1200);
    } catch (err) {
      console.error("[ProfileEdit] Error al guardar:", err);
      const msg = err.response?.data?.mensaje || err.response?.data?.message || "No se pudo guardar el perfil.";
      setFeedback({ type: "error", msg });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'var(--ds-color-bg-canvas)',
        backgroundImage: 'none',
      }}>
        <span style={{
          color: '#4b5563',
          fontFamily: 'monospace',
          fontSize: '0.78rem',
          letterSpacing: '0.06em',
        }}>
          cargando...{' '}
          <span style={{ color: '#00FF9F' }}>perfil</span>
        </span>
      </div>
    );
  }

  const bannerBg = form.bannerImagen 
    ? `url("${form.bannerImagen}") center/cover no-repeat` 
    : (GRADIENTS[form.gradientKey] || form.gradientKey || GRADIENTS.g1);

  const avatarColor = form.avatarColor || 'transparent';
  const hasAvatarColor = avatarColor !== 'transparent' && avatarColor !== 'none';
  const avatarStyle = hasAvatarColor
    ? { background: avatarColor, padding: '3px' }
    : { background: 'transparent', padding: 0 };

  const initial  = (form.nombre || form.username || "U").charAt(0).toUpperCase();
  const locationField = (
    <div className={styles.fieldGroup}>
      <label className={styles.label} htmlFor="profile-location">Ubicación</label>
      <div className={styles.inputWrapper}>
        <MapPinIcon size={14} className={styles.locationIcon} />
        <input id="profile-location" className={styles.inputInner}
          placeholder={isArtist ? "Ciudad, provincia" : "San Miguel de Tucumán, Argentina"} value={form.ubicacion}
          onChange={(e) => handleChange("ubicacion", e.target.value)} />
      </div>
    </div>
  );
  const genreField = (
    <div className={`${styles.fieldGroup} ${styles.fieldGroupMarginTop}`} role="group" aria-label="Géneros musicales">
      <span className={styles.label}>{isFan ? "Géneros musicales (hasta 3)" : "Géneros musicales"}</span>
      <div className={styles.chipGrid}>
        {genreOptions.current.map((genre) => (
          <button key={genre} type="button" aria-pressed={form.generosMusicales.includes(genre)}
            disabled={isFan && form.generosMusicales.length >= 3 && !form.generosMusicales.includes(genre)}
            className={`${styles.chip} ${form.generosMusicales.includes(genre) ? styles.chipActiveGenre : ""}`}
            onClick={() => toggleGenero(genre)}>
            {genre}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className={styles.page}>
      <div className={styles.headerContainer}>
        <nav className={styles.nav}>
          <div className={styles.navLogo}><LogoVoy inverse={true} /></div>
          <div className={styles.navActions}>
            <Link
              to={`/profile/${originalUsername.current || "me"}`}
              className={styles.btnCancel}
            >
              ✕ Cancelar
            </Link>
            <button
              className={styles.btnSaveNav}
              onClick={handleSave}
              disabled={saving || readingAvatar || usernameStatus === "taken"}
            >
              {saving ? "GUARDANDO..." : "✓ GUARDAR"}
            </button>
          </div>
        </nav>

        <button type="button" aria-label="Cambiar portada desde la cabecera" disabled={saving}
          className={styles.banner} 
          style={{ background: bannerBg }}
          onClick={() => bannerInputRef.current?.click()}
        >
          <span className={styles.bannerOverlay} aria-hidden="true">
            <EditIcon size={22} />
            <span>CAMBIAR BANNER</span>
          </span>
        </button>
      </div>

      {/* ── BODY DE EDICIÓN ── */}
      <div className={styles.editBody}>

        {/* ── PERFIL HEADER (Avatar + Nombre + Handle en Banner) ── */}
        <div className={styles.profileHeader}>
          <button type="button" aria-label="Cambiar foto desde la cabecera" disabled={saving || readingAvatar}
            className={styles.avatarSquare} 
            style={avatarStyle}
            onClick={() => fileInputRef.current?.click()}
          >
            {form.avatarUrl ? (
              <img src={form.avatarUrl} alt={form.nombre} className={styles.avatarImage} />
            ) : (
              initial
            )}
            <span className={styles.avatarOverlay} aria-hidden="true">
              <EditIcon size={20} />
              <span>CAMBIAR FOTO</span>
            </span>
          </button>
          
          <div className={styles.userInfoEdit}>
            <div className={styles.nameInputWrapper}>
              <input
                type="text"
                className={styles.inputNombre}
                placeholder="Tu nombre"
                value={form.nombre}
                onChange={(e) => handleChange("nombre", e.target.value)}
              />
            </div>
            
            <div className={styles.usernameInputWrapper}>
              <span className={styles.usernamePrefix}>@</span>
              <input
                type="text"
                className={styles.inputUsername}
                aria-label="Usuario público"
                placeholder="usuario"
                value={form.username}
                onChange={(e) => handleUsernameChange(e.target.value)}
                autoComplete="off"
              />
              {usernameStatus === "taken" && <span className={styles.takenBadge}>✗ en uso</span>}
              {usernameStatus === "available" && <span className={styles.availableBadge}>✓</span>}
            </div>
          </div>
        </div>

        {/* FEEDBACK INTEGRADO */}
        {feedback && (
          <div role={feedback.type === "success" ? "status" : "alert"}
            className={`${styles.feedback} ${feedback.type === "success" ? styles.feedbackSuccess : styles.feedbackError}`}>
            {feedback.msg}
          </div>
        )}

        <div className={styles.topGrid}>
          {/* LEFT: LEMA, BIO & ARTISTAS */}
          <div className={styles.topGridLeft}>
            {isArtist && <h2 className={styles.sectionTitle}>Identidad artística</h2>}
            {isArtist && (
              <div className={styles.fieldGroup}>
                <label className={styles.label} htmlFor="artist-name">NOMBRE ARTÍSTICO</label>
                <div className={styles.inputWrapper}>
                  <input
                    id="artist-name"
                    className={styles.inputInner}
                    placeholder={form.nombre}
                    maxLength={100}
                    value={form.nombreArtistico}
                    onChange={(e) => handleChange("nombreArtistico", e.target.value)}
                  />
                </div>
              </div>
            )}
            {isArtist && locationField}
            {isArtist && <h2 className={`${styles.sectionTitle} ${styles.fieldGroupMarginTop}`}>Sobre el proyecto</h2>}
            <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="profile-tagline">{isArtist ? "Frase de presentación" : "Lema / frase de presentación"}</label>
              <div className={styles.inputWrapper}>
                <input
                  type="text"
                  id="profile-tagline"
                  className={styles.inputInner}
                  placeholder="Si no hay pogo no es recital..."
                  maxLength={100}
                  value={form.lema}
                  onChange={(e) => handleChange("lema", e.target.value)}
                />
              </div>
            </div>

            <div className={`${styles.fieldGroup} ${styles.fieldGroupMarginTop}`}>
              <label className={styles.label} htmlFor="profile-bio">{isArtist ? "Biografía" : "Bio (sobre mí)"}</label>
              <textarea
                id="profile-bio"
                className={styles.textarea}
                maxLength={280}
                value={form.bio}
                onChange={(e) => handleChange("bio", e.target.value)}
                rows={3}
                placeholder="Contanos tu historia o descripción detallada..."
              />
            </div>
            {isArtist && genreField}

            <div className={`${styles.fieldGroup} ${styles.fieldGroupMarginTop}`}>
              <label className={styles.label}>ARTISTAS FAVORITOS</label>
              <div className={styles.inputWrapper}>
                <input
                  type="text"
                  className={styles.inputInner}
                  placeholder="La Mugre, Código Rojo, Palco Roto..."
                  value={form.artistasFavoritos}
                  onChange={(e) => handleChange("artistasFavoritos", e.target.value)}
                />
              </div>
            </div>

            <div className={`${styles.fieldGroup} ${styles.fieldGroupMarginTop}`}>
              <label className={styles.label}>SHOW O RECITAL INOLVIDABLE</label>
              <div className={styles.inputWrapper}>
                <input
                  type="text"
                  className={styles.inputInner}
                  placeholder="Wos en la Plaza de Toros, La Renga..."
                  value={form.recitalMemorable || ""}
                  onChange={(e) => handleChange("recitalMemorable", e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* RIGHT: APARIENCIA & FOTO */}
          <div className={styles.topGridRight}>
            <LiveProfilePreview data={form} artist={isArtist} editing title="Así se va a ver tu perfil" />
            <h2 className={styles.appearanceTitle}>{isArtist ? "Imagen del perfil" : "Apariencia y personalización"}</h2>

            {/* FOTO DE PERFIL (AVATAR) */}
            <div className={styles.appearanceSection}>
              <ImageUpload label="Foto de perfil" inputRef={fileInputRef} selected={Boolean(form.avatarUrl)}
                disabled={saving || readingAvatar} onSelect={handleFileChange}
                onRemove={() => handleChange("avatarUrl", "")} removeLabel="Quitar foto de perfil" />

              {/* Lista unificada de colores de avatar */}
              <div className={styles.swatchGrid}>
                {(AVATAR_COLORS || []).map((c) => (
                  <button
                    key={c.value}
                    className={`${styles.swatch} ${form.avatarColor === c.value ? styles.swatchActive : ""}`}
                    style={{ background: c.value }}
                    onClick={() => handleChange("avatarColor", c.value)}
                    title={c.name}
                    type="button"
                  />
                ))}
              </div>
            </div>

            {/* PORTADA DEL PERFIL (BANNER) */}
            <div className={styles.appearanceSection} style={{ marginTop: '1rem' }}>
              <ImageUpload label="Portada" inputRef={bannerInputRef} selected={Boolean(form.bannerImagen)}
                disabled={saving} onSelect={handleBannerFileChange}
                onRemove={() => handleChange("bannerImagen", "")} removeLabel="Quitar portada" />

              <div className={styles.gradientGrid}>
                {Object.keys(GRADIENTS || {}).map((key) => (
                  <button
                    key={key}
                    className={`${styles.gradBtn} ${form.gradientKey === key && !form.bannerImagen ? styles.gradBtnActive : ""}`}
                    style={{ background: GRADIENTS[key] }}
                    onClick={() => {
                      handleChange("gradientKey", key);
                      handleChange("bannerImagen", "");
                    }}
                    type="button"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM: DATOS DEL PERFIL */}
        <div className={styles.datosCard}>
          <h2 className={styles.sectionTitle}>{isArtist ? "Música y redes" : "Datos del perfil"}</h2>
          <div className={styles.divider} />

          <div className={styles.fieldsGrid}>
            {!isArtist && <div className={styles.fieldGroup}>
              <label className={styles.label} htmlFor="profile-instagram">INSTAGRAM</label>
              <div className={styles.inputWrapper}>
                <span className={styles.inputPrefix}>@</span>
                <input
                  id="profile-instagram"
                  className={styles.inputInner}
                  placeholder="tu_usuario"
                  value={form.redesSociales.instagram}
                  onChange={(e) => handleRedSocial("instagram", e.target.value)}
                />
              </div>
            </div>}
            {isArtist && ARTIST_SOCIAL_LINKS.map(({ key, label, placeholder }) => (
              <div className={styles.fieldGroup} key={key}>
                <label className={styles.label} htmlFor={`profile-${key}`}>{label}</label>
                <div className={styles.inputWrapper}>
                  <input
                    id={`profile-${key}`}
                    type={key === "instagram" ? "text" : "url"}
                    className={styles.inputInner}
                    placeholder={placeholder}
                    value={form.redesSociales[key]}
                    onChange={(e) => handleRedSocial(key, e.target.value)}
                  />
                </div>
              </div>
            ))}

            {!isArtist && locationField}
          </div>

          {!isArtist && genreField}

          <div className={`${styles.fieldGroup} ${styles.fieldGroupMarginTop}`}>
            <label className={styles.label}>VIBES</label>
            <div className={styles.chipGrid}>
              {VIBES_OPTIONS.map((v) => (
                <button
                  key={v}
                  type="button"
                  className={`${styles.chip} ${form.vibes.includes(v) ? styles.chipActiveVibe : ""}`}
                  onClick={() => toggleVibe(v)}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
