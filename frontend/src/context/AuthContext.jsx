import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { API_BASE } from "../api/client";
import { queryClient } from "../queryClient";

const AuthContext = createContext(null);

const TOKEN_KEY = "bvl_token";
const USER_KEY  = "bvl_user";

export function AuthProvider({ children }) {
  const [token, setToken]   = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user,  setUser]    = useState(() => {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
  });
  // Message shown on the login page after a forced logout (e.g. 401)
  const [sessionMsg, setSessionMsg] = useState(null);

  // Keep state in sync with storage (e.g. another tab logs out)
  useEffect(() => {
    function onStorage(e) {
      if (e.key === TOKEN_KEY) {
        queryClient.clear();
        setToken(e.newValue);
        if (!e.newValue) setUser(null);
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const _persist = useCallback((tok, usr) => {
    queryClient.clear();
    if (tok) {
      localStorage.setItem(TOKEN_KEY, tok);
      localStorage.setItem(USER_KEY, JSON.stringify(usr));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
    setToken(tok);
    setUser(usr);
  }, []);

  // Called by the API client on 401 — clears state + shows message on /login
  const expireSession = useCallback(() => {
    _persist(null, null);
    setSessionMsg("Session expired, please log in again.");
  }, [_persist]);

  const login = useCallback(async (email, password) => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.detail;
      throw new Error(
        typeof msg === "string" ? msg :
        Array.isArray(msg) ? msg.map(e => e.msg).join("; ") :
        "Login failed."
      );
    }
    _persist(data.access_token, data.user);
    setSessionMsg(null);
    return data.user;
  }, [_persist]);

  const register = useCallback(async (name, shop_name, email, password) => {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, shop_name, email, password }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = data?.detail;
      throw new Error(
        typeof msg === "string" ? msg :
        Array.isArray(msg) ? msg.map(e => e.msg).join("; ") :
        "Registration failed."
      );
    }
    _persist(data.access_token, data.user);
    setSessionMsg(null);
    return data.user;
  }, [_persist]);

  const logout = useCallback(() => {
    _persist(null, null);
  }, [_persist]);

  const value = useMemo(() => ({
    token,
    user,
    isAuthenticated: !!token,
    sessionMsg,
    clearSessionMsg: () => setSessionMsg(null),
    login,
    register,
    logout,
    expireSession,
  }), [token, user, sessionMsg, login, register, logout, expireSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
