"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import viMessages from "../../messages/vi.json";
import enMessages from "../../messages/en.json";
import type { Locale, PublicAppConfig, UserProfile } from "@/lib/types";
import { api, getAuthToken, setAuthToken } from "@/lib/api";
import { ConfirmDialog } from "./confirm-dialog";

type Theme = "light" | "dark";
type Messages = typeof viMessages;

const MESSAGE_MAP: Record<Locale, Messages> = {
  vi: viMessages,
  en: enMessages,
};

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "accent" | "primary";
}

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
  publicConfig: PublicAppConfig | null;
  setSession: (token: string, user: UserProfile) => void;
  refreshUser: () => Promise<void>;
  logout: () => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("vi");
  const [theme, setThemeState] = useState<Theme>("light");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [publicConfig, setPublicConfig] = useState<PublicAppConfig | null>(null);

  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const confirmResolverRef = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(false);
    }
    setConfirmState(options);
    return new Promise<boolean>((resolve) => {
      confirmResolverRef.current = resolve;
    });
  }, []);

  const handleConfirmClose = useCallback((ok: boolean) => {
    const resolver = confirmResolverRef.current;
    confirmResolverRef.current = null;
    setConfirmState(null);
    if (resolver) resolver(ok);
  }, []);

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
    setBackendOnline(true);
    setAuthLoading(false);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const profile = await api.me();
      setUser(profile);
      setBackendOnline(true);
    } catch {
      // ignore transient refresh failure
    }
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
    api
      .getPublicConfig()
      .then((cfg) => {
        setPublicConfig(cfg);
        setBackendOnline(true);
      })
      .catch(() => {});

    const token = getAuthToken();
    if (token) {
      api
        .me()
        .then((profile) => {
          setUser(profile);
          setBackendOnline(true);
        })
        .catch(() => {
          // Keep stored token on transient network/503 outages; only clear on explicit 401
          if (!getAuthToken()) {
            setUser(null);
          }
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

  useEffect(() => {
    if (backendOnline !== false) return;
    const timer = window.setInterval(() => {
      void checkBackendHealth();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [backendOnline, checkBackendHealth]);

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
      publicConfig,
      setSession,
      refreshUser,
      logout,
      confirm,
    }),
    [locale, theme, backendOnline, checkBackendHealth, user, authLoading, publicConfig, setSession, refreshUser, logout, confirm]
  );

  const isVi = locale === "vi";

  return (
    <AppContext.Provider value={value}>
      {children}
      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title || ""}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel || (isVi ? "Xác nhận" : "Confirm")}
        cancelLabel={confirmState?.cancelLabel || (isVi ? "Huỷ" : "Cancel")}
        tone={confirmState?.tone || "primary"}
        onConfirm={() => handleConfirmClose(true)}
        onCancel={() => handleConfirmClose(false)}
      />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}
