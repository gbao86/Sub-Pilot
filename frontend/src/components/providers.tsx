"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import viMessages from "../../messages/vi.json";
import enMessages from "../../messages/en.json";
import type { Locale, UserProfile } from "@/lib/types";
import { api, getAuthToken, setAuthToken } from "@/lib/api";

type Theme = "light" | "dark";
type Messages = typeof viMessages;

const MESSAGE_MAP: Record<Locale, Messages> = {
  vi: viMessages,
  en: enMessages,
};

interface AppContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  t: Messages;
  backendOnline: boolean | null;
  checkBackendHealth: () => Promise<boolean>;
  user: UserProfile | null;
  authLoading: boolean;
  setSession: (token: string, user: UserProfile) => void;
  logout: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("vi");
  const [theme, setThemeState] = useState<Theme>("light");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);

  const checkBackendHealth = useCallback(async (): Promise<boolean> => {
    try {
      await api.health();
      setBackendOnline(true);
      return true;
    } catch {
      setBackendOnline(false);
      return false;
    }
  }, []);

  const setSession = useCallback((token: string, nextUser: UserProfile) => {
    setAuthToken(token);
    setUser(nextUser);
    setAuthLoading(false);
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const savedLocale = window.localStorage.getItem("subpilot_locale");
    if (savedLocale === "en" || savedLocale === "vi") {
      setLocaleState(savedLocale);
    }

    const savedTheme = window.localStorage.getItem("subpilot_theme");
    const resolvedTheme: Theme = savedTheme === "dark" ? "dark" : "light";
    setThemeState(resolvedTheme);
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");

    void checkBackendHealth();

    const token = getAuthToken();
    if (token) {
      api
        .me()
        .then((profile) => setUser(profile))
        .catch(() => {
          setAuthToken(null);
          setUser(null);
        })
        .finally(() => setAuthLoading(false));
    } else {
      setAuthLoading(false);
    }

    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener("subpilot:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("subpilot:unauthorized", handleUnauthorized);
  }, [checkBackendHealth]);

  const setLocale = (loc: Locale) => {
    setLocaleState(loc);
    window.localStorage.setItem("subpilot_locale", loc);
    document.cookie = `NEXT_LOCALE=${loc}; path=/; max-age=31536000; SameSite=Lax`;
  };

  const setTheme = (next: Theme) => {
    setThemeState(next);
    window.localStorage.setItem("subpilot_theme", next);
    document.documentElement.classList.toggle("dark", next === "dark");
  };

  const toggleTheme = () => setTheme(theme === "light" ? "dark" : "light");

  const value = useMemo<AppContextValue>(
    () => ({
      locale,
      setLocale,
      theme,
      setTheme,
      toggleTheme,
      t: MESSAGE_MAP[locale],
      backendOnline,
      checkBackendHealth,
      user,
      authLoading,
      setSession,
      logout,
    }),
    [locale, theme, backendOnline, checkBackendHealth, user, authLoading, setSession, logout]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}
