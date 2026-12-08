import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { tokens } from "../api/client.js";

const AuthContext = createContext(null);
const RANK = { reader: 0, author: 1, editor: 2, admin: 3 };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(tokens.access));

  const loadMe = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me/");
      setUser(data);
      return data;
    } catch {
      tokens.clear();
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tokens.access) loadMe();
    const onLogout = () => setUser(null);
    window.addEventListener("inkwell:logout", onLogout);
    return () => window.removeEventListener("inkwell:logout", onLogout);
  }, [loadMe]);

  const login = async (username, password) => {
    const { data } = await api.post("/auth/login/", { username, password });
    tokens.save(data);
    return loadMe();
  };

  const register = async (payload) => {
    await api.post("/auth/register/", payload);
    return login(payload.username, payload.password);
  };

  const logout = () => {
    tokens.clear();
    setUser(null);
  };

  const hasRole = useCallback((role) => !!user && RANK[user.role] >= RANK[role], [user]);

  const value = useMemo(
    () => ({ user, setUser, loading, login, register, logout, hasRole, refreshMe: loadMe }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, loading, hasRole, loadMe]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
