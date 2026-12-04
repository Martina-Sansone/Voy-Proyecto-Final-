import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { jwtDecode } from "jwt-decode";

const TOKEN_KEY = "voy_token";
const USER_KEY  = "voy_user";

function cacheUser(user) {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch (error) {
    if (error.name !== 'QuotaExceededError') throw error;
    // La sesión sigue activa. Al recargar, se recupera el perfil desde la API.
    localStorage.removeItem(USER_KEY);
  }
}

const normalizeRole = (r) => {
  if (!r) return null;
  const lower = r.toLowerCase();
  if (lower === "usuario" || lower === "client") return "client";
  if (lower === "productor" || lower === "producer") return "producer";
  if (lower === "artista" || lower === "artist") return "artist";
  return lower;
};

const AuthContext = createContext(null);

/**
 * AuthProvider — envuelve la app y provee el estado global de autenticación.
 * Lee el token de localStorage al montar para restaurar la sesión.
 */
export function AuthProvider({ children }) {
  const pendingFavorite = useRef(null);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || null);
  const [user,  setUser]  = useState(() => {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const currentUser = useRef(user);
  const [role, setRole] = useState(() => {
    const savedToken = localStorage.getItem(TOKEN_KEY);
    if (savedToken) {
      try {
        const decoded = jwtDecode(savedToken);
        const tokenRole = normalizeRole(decoded.role || decoded.rol);
        if (tokenRole) {
          // Si se registró como productor, el backend devuelve rol client pero guardamos role producer localmente.
          // Respetamos este mock/override local para no romper el flujo de registro.
          const savedUser = localStorage.getItem(USER_KEY);
          if (savedUser) {
            const parsed = JSON.parse(savedUser);
            if (parsed.role && parsed.role !== "client") {
              return normalizeRole(parsed.role);
            }
          }
          return tokenRole;
        }
      } catch {}
    }
    try {
      const savedUser = localStorage.getItem(USER_KEY);
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        return normalizeRole(parsed.role || parsed.rol);
      }
    } catch {}
    return null;
  });

  /** Llama después de un login/register exitoso */
  const login = useCallback((userData, jwt) => {
    localStorage.setItem(TOKEN_KEY, jwt);
    cacheUser(userData);
    currentUser.current = userData;
    setToken(jwt);
    setUser(userData);
    
    let userRole = null;
    try {
      const decoded = jwtDecode(jwt);
      userRole = normalizeRole(decoded.role || decoded.rol);
    } catch {}
    
    // Si el token tiene 'client' pero userData especifica 'producer' o 'admin' de forma explícita,
    // es un flujo de registro o mockeo que debemos respetar en el frontend
    if (!userRole || (userData && userData.role && userData.role !== "client")) {
      userRole = normalizeRole(userData.role || userData.rol) || userRole;
    }
    
    setRole(userRole);
  }, []);

  /** Cierra la sesión y limpia el storage */
  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    currentUser.current = null;
    setToken(null);
    setUser(null);
    setRole(null);
  }, []);

  /**
   * Escucha el evento 'voy:unauthorized' que dispara api.js cuando el backend
   * devuelve 401 (token expirado o inválido). Cierra la sesión automáticamente
   * sin generar una dependencia circular entre api.js y AuthContext.
   */
  useEffect(() => {
    window.addEventListener('voy:unauthorized', logout);
    return () => window.removeEventListener('voy:unauthorized', logout);
  }, [logout]);

  /**
   * Actualiza los datos del usuario logueado en el estado y localStorage.
   */
  const updateUser = useCallback((newUserData, expectedToken) => {
    if (!newUserData || (expectedToken && localStorage.getItem(TOKEN_KEY) !== expectedToken)) return;
    cacheUser(newUserData);
    currentUser.current = newUserData;
    setUser(newUserData);
    if (newUserData.role || newUserData.rol) {
      setRole(normalizeRole(newUserData.role || newUserData.rol));
    }
  }, []);

  /** Si hay token pero no hay usuario (ej. bug anterior o storage parcial), recuperarlo */
  useEffect(() => {
    if (token && !user) {
      import('../services/userService').then(({ getMyProfile }) => {
        getMyProfile().then(data => {
          updateUser(data, token);
        }).catch(err => {
          console.error("Error recuperando usuario:", err);
          if (localStorage.getItem(TOKEN_KEY) === token) logout();
        });
      });
    }
  }, [token, user, updateUser, logout]);

  /** Toggle favorite event */
  const handleToggleFavorite = useCallback(async (eventId) => {
    if (!token || pendingFavorite.current === token) {
      throw new Error('No se pudo actualizar el guardado.');
    }
    pendingFavorite.current = token;
    try {
      const { toggleFavorite } = await import('../services/userService');
      const { favoritos } = await toggleFavorite(eventId);
      if (localStorage.getItem(TOKEN_KEY) !== token) throw new Error('La sesión cambió.');
      updateUser({ ...currentUser.current, favoritos });
      return favoritos.includes(eventId);
    } finally {
      if (pendingFavorite.current === token) pendingFavorite.current = null;
    }
  }, [token, updateUser]);

  const isAuthenticated = Boolean(token);

  // Devolvemos el usuario asegurándonos de inyectar el rol del JWT si está disponible
  const userWithRole = user ? { ...user, rol: role || user.rol || user.role, role: role || user.role || user.rol } : null;

  return (
    <AuthContext.Provider value={{ user: userWithRole, token, isAuthenticated, role, login, logout, updateUser, handleToggleFavorite }}>
      {children}
    </AuthContext.Provider>
  );
}

/**
 * useAuth — hook para consumir el contexto desde cualquier componente.
 * Lanza error si se usa fuera del AuthProvider (fail-fast).
 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth debe usarse dentro de <AuthProvider>");
  return ctx;
}
