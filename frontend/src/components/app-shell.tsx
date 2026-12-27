"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  Film,
  LogIn,
  LogOut,
  Moon,
  PlusCircle,
  Settings,
  Sun,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useApp } from "./providers";
import { AuthGate } from "./auth-gate";
import type { JobStatus, ScheduleStatus } from "@/lib/types";

const PUBLIC_PATHS = new Set(["/login", "/guide", "/terms", "/privacy"]);

export function StatusBadge({ status }: { status: JobStatus | ScheduleStatus }) {
  const { t } = useApp();
  const styles: Record<string, string> = {
    QUEUED: "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/70 dark:text-zinc-300",
    DOWNLOADING: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
    TRANSCRIBING: "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300",
    TRANSLATING: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300",
    WAITING_REVIEW: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
    RENDERING: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900 dark:bg-violet-950/50 dark:text-violet-300",
    READY: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
    PENDING: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300",
    PUBLISHING: "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-300",
    PUBLISHED: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300",
    DRAFTED: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300",
    FAILED: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[status] || styles.QUEUED}`}
    >
      {t.status[status] || status}
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { locale, setLocale, theme, toggleTheme, t, backendOnline, user, authLoading, logout } = useApp();
  const isVi = locale === "vi";

  const navItems = [
    { href: "/", label: t.nav.quickAdd, icon: PlusCircle },
    { href: "/review", label: t.nav.review, icon: Film },
    { href: "/schedule", label: t.nav.schedule, icon: CalendarClock },
    { href: "/settings", label: t.nav.settings, icon: Settings },
    { href: "/guide", label: t.nav.guide, icon: BookOpen },
  ];

  const isPublicPage = PUBLIC_PATHS.has(pathname);
  const mustShowAuth = !isPublicPage && !user;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r border-zinc-200/90 bg-white dark:border-zinc-800 dark:bg-[#111318]">
        <div className="flex h-16 items-center gap-3 px-5 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white font-semibold text-sm shadow-subtle">
            SP
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              {t.brand.name}
            </div>
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
              Multi-Platform Studio
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-100"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800/80 space-y-3">
          {/* User account badge */}
          {user ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/60">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {user.display_name}
                  </span>
                  {user.role === "admin" && (
                    <span className="rounded bg-indigo-100 px-1 py-0.5 text-[9px] font-bold uppercase text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      Admin
                    </span>
                  )}
                </div>
                <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                title={isVi ? "Đăng xuất" : "Sign out"}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-500 transition hover:bg-rose-50 hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700"
            >
              <LogIn className="h-3.5 w-3.5" />
              {isVi ? "Đăng nhập / Đăng ký" : "Sign In / Sign Up"}
            </Link>
          )}

          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            {backendOnline ? (
              <>
                <Wifi className="h-3.5 w-3.5 text-emerald-500" />
                <span>{t.common.liveConnected}</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5 text-rose-500" />
                <span>API Offline</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-zinc-400 dark:text-zinc-500">
            <Link href="/terms" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition">
              Terms
            </Link>
            <span>·</span>
            <Link href="/privacy" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition">
              Privacy
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-60 pb-20 md:pb-0">
        {/* Global Header Bar (PC + Mobile) */}
        <header className="sticky top-0 z-30 flex h-14 md:h-16 items-center justify-between border-b border-zinc-200/80 bg-white/85 px-4 md:px-8 backdrop-blur-md dark:border-zinc-800 dark:bg-[#111318]/85">
          <div className="flex items-center gap-2.5 md:hidden">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white font-semibold text-xs">
              SP
            </div>
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t.brand.name}
            </span>
          </div>

          <div className="hidden md:block text-xs text-zinc-500 dark:text-zinc-400">
            {t.brand.tagline}
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={logout}
                className="inline-flex md:hidden items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-[#181B22] dark:text-zinc-300"
                title={isVi ? "Đăng xuất" : "Sign out"}
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Global VI | EN Language Switcher */}
            <div
              className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLocale("vi")}
                className={`rounded-md px-2.5 py-1 transition ${
                  locale === "vi"
                    ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLocale("en")}
                className={`rounded-md px-2.5 py-1 transition ${
                  locale === "en"
                    ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                EN
              </button>
            </div>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "light" ? t.common.darkMode : t.common.lightMode}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 shadow-subtle transition hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-[#181B22] dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Non-intrusive offline preview banner */}
        {backendOnline === false && (
          <div className="border-b border-amber-200/80 bg-amber-50/90 px-4 md:px-8 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
            {t.common.demoBanner}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {authLoading && !isPublicPage ? (
            <div className="flex min-h-[60vh] items-center justify-center">
              <div className="text-sm text-zinc-500 dark:text-zinc-400">{t.common.loading}</div>
            </div>
          ) : mustShowAuth ? (
            <AuthGate />
          ) : (
            children
          )}
        </main>

        <footer className="mx-auto w-full max-w-6xl border-t border-zinc-200/70 px-4 py-4 md:px-8 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 dark:border-zinc-800/80 dark:text-zinc-500">
          <span>© 2026 Sub-Pilot · Trịnh Gia Bảo</span>
          <div className="flex items-center gap-3">
            <Link href="/guide" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition">
              {t.nav.guide}
            </Link>
            <span>·</span>
            <Link href="/terms" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition">
              Terms of Service
            </Link>
            <span>·</span>
            <Link href="/privacy" className="hover:text-zinc-700 dark:hover:text-zinc-300 transition">
              Privacy Policy
            </Link>
          </div>
        </footer>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-zinc-200 bg-white/95 backdrop-blur-md md:hidden dark:border-zinc-800 dark:bg-[#111318]/95">
        {navItems.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition ${
                active
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
