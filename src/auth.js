import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest, clearSession, getAccessToken, getStoredUser, refreshSession, saveSession } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(getAccessToken);
  const [user, setUser] = useState(getStoredUser);
  const [isRestoring, setIsRestoring] = useState(true);

  useEffect(() => {
    const onSession = (event) => {
      setAccessToken(event.detail.accessToken);
      setUser(event.detail.user || null);
    };
    const onExpired = () => {
      setAccessToken("");
      setUser(null);
    };
    window.addEventListener("nurt:session", onSession);
    window.addEventListener("nurt:session-expired", onExpired);

    const restore = async () => {
      try {
        const token = getAccessToken();
        if (token) {
          const currentUser = await apiRequest("/users/me", { token });
          setUser(currentUser);
        } else {
          const session = await refreshSession();
          setUser(session.user || null);
        }
      } catch (error) {
        if (error?.status === 401) clearSession();
      } finally {
        setIsRestoring(false);
      }
    };
    restore();
    return () => {
      window.removeEventListener("nurt:session", onSession);
      window.removeEventListener("nurt:session-expired", onExpired);
    };
  }, []);

  const signIn = useCallback((session) => {
    saveSession(session.accessToken, session.user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST", token: "" });
    } finally {
      clearSession();
    }
  }, []);

  const value = useMemo(() => ({ accessToken, user, isRestoring, signIn, signOut }), [accessToken, user, isRestoring, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
