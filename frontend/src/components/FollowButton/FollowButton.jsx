import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { followUser, unfollowUser } from "../../services/userService";
import { UserPlusIcon, UserCheckIcon } from "../icons";
import styles from "./FollowButton.module.css";

/**
 * FollowButton — botón de seguir/dejar de seguir a un usuario.
 *
 * Props:
 *   userId      {string}  — ID del usuario a seguir/dejar de seguir
 *   isFollowing {boolean} — estado de seguimiento
 *   compact     {boolean} — botón flotante sobre la foto de perfil
 *   onChange    {function} — recibe el estado y el contador de la API
 */
export default function FollowButton({ userId, isFollowing: following, compact = false, onChange }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleToggle(e) {
    if (e) e.stopPropagation();
    if (loading) return;
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    setLoading(true);
    setError(false);

    try {
      const result = await (following ? unfollowUser(userId) : followUser(userId));
      onChange(result);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  if (compact) {
    return (
      <>
      <button
        className={`${styles.compactBtn} ${following ? styles.compactFollowing : styles.compactNotFollowing}`}
        onClick={handleToggle}
        disabled={loading}
        aria-busy={loading}
        title={following ? "Siguiendo (Clic para dejar de seguir)" : "Seguir usuario"}
        aria-label={following ? "Dejar de seguir" : "Seguir usuario"}
        type="button"
      >
        {following ? <UserCheckIcon size={15} color="#00FF9F" /> : <UserPlusIcon size={15} color="#000" />}
      </button>
      {error && <span role="alert">No se pudo actualizar el seguimiento.</span>}
      </>
    );
  }

  return (
    <div className={styles.control}>
      <button
        className={`${styles.btn} ${following ? styles.following : styles.notFollowing}`}
        onClick={handleToggle}
        disabled={loading}
        aria-busy={loading}
        aria-label={following ? "Dejar de seguir" : "Seguir usuario"}
        type="button"
      >
        {loading ? "GUARDANDO…" : following ? "SIGUIENDO" : "SEGUIR"}
      </button>
      {error && <span role="alert">No se pudo actualizar el seguimiento.</span>}
    </div>
  );
}
