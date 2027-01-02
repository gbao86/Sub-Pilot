"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookOpen,
  CalendarClock,
  Film,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  QrCode,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useApp } from "./providers";
import { AuthGate } from "./auth-gate";
import { LandingPage } from "./landing-page";
import { ZaloFloat } from "./zalo-float";
import { VietQRModal } from "./vietqr-modal";
import { getPlanDisplayName, hasAnalyticsAccess } from "@/lib/plans";
import type { JobStatus, ScheduleStatus } from "@/lib/types";

const PUBLIC_PATHS = new Set(["/login", "/buy", "/guide", "/terms", "/privacy"]);

export function StatusBadge({ status }: { status: JobStatus | ScheduleStatus }) {
  const { t } = useApp();
  const dots: Record<string, string> = {
    QUEUED: "bg-neutral-400",
    DOWNLOADING: "bg-sky-500",
    TRANSCRIBING: "bg-blue-500",
    TRANSLATING: "bg-amber-500",
    WAITING_REVIEW: "bg-amber-500",
    RENDERING: "bg-[#D94A27]",
    READY: "bg-emerald-600",
    PENDING: "bg-amber-500",
    PUBLISHING: "bg-sky-500",
    PUBLISHED: "bg-emerald-600",
    DRAFTED: "bg-neutral-700 dark:bg-neutral-300",
    FAILED: "bg-rose-600",
  };

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
      <span className={`h-1.5 w-1.5 rounded-full ${dots[status] || dots.QUEUED}`} />
      <span>{t.status[status] || status}</span>
    </span>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { locale, setLocale, theme, toggleTheme, t, backendOnline, user, authLoading, logout, confirm } = useApp();
  const isVi = locale === "vi";
  const [renewOpen, setRenewOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    const ok = await confirm({
      title: isVi ? "Đăng xuất khỏi Sub-Pilot?" : "Sign out of Sub-Pilot?",
      description: isVi
        ? "Bạn sẽ cần đăng nhập lại để truy cập video, kênh đăng và lịch hẹn của mình."
        : "You will need to sign in again to access your videos, channels, and schedules.",
      confirmLabel: isVi ? "Đăng xuất" : "Sign out",
      cancelLabel: isVi ? "Ở lại" : "Stay",
      tone: "danger",
    });
    if (ok) logout();
  };

  const navItems = [
    { href: "/", label: t.nav.quickAdd, icon: PlusCircle },
    { href: "/review", label: t.nav.review, icon: Film },
    { href: "/schedule", label: t.nav.schedule, icon: CalendarClock },
    { href: "/analytics", label: t.nav.analytics, icon: BarChart3, locked: Boolean(user && !hasAnalyticsAccess(user)) },
    ...(user?.role === "admin"
      ? [{ href: "/admin", label: isVi ? "Quản lý KH" : "Customers", icon: Users }]
      : []),
    { href: "/settings", label: t.nav.settings, icon: Settings },
    { href: "/guide", label: t.nav.guide, icon: BookOpen },
  ];

  // Commercial Landing Page for logged-out visitors hitting "/"
  if (!authLoading && !user && pathname === "/") {
    return (
      <>
        <LandingPage />
        <ZaloFloat />
      </>
    );
  }

  const isPublicPage = PUBLIC_PATHS.has(pathname);
  const mustShowAuth = !isPublicPage && !user;

  const isAdmin = user?.role === "admin";
  const quotaLimit = Number(user?.monthly_job_limit || 0);
  const quotaUsed = Number(user?.jobs_used_this_month || 0);
  const quotaPct =
    !isAdmin && quotaLimit > 0 ? Math.min(100, Math.round((quotaUsed / quotaLimit) * 100)) : 0;
  const expiryLabel = user?.expires_at
    ? new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(user.expires_at))
    : isVi
    ? "Không giới hạn"
    : "No expiry";

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Sidebar — Cool Architectural Stone, 1px hairline border */}
      <aside className="hidden md:flex md:w-56 md:flex-col md:fixed md:inset-y-0 border-r border-[var(--border)] bg-[var(--surface)]">
        {/* Brand Masthead */}
        <div className="flex h-14 items-center gap-2.5 px-5 border-b border-[var(--border)]">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#D94A27] dark:bg-[#F06441]" />
          <Link
            href="/"
            className="text-base font-bold tracking-[-0.03em] text-[var(--text)]"
          >
            {t.brand.name}
          </Link>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-0.5 px-2.5 py-3">
          {navItems.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors duration-150 ${
                  active
                    ? "bg-[var(--bg)] font-semibold text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.05)] border border-[var(--border)]"
                    : "font-medium text-[var(--muted)] hover:bg-black/[0.04] hover:text-[var(--text)] dark:hover:bg-white/[0.05] border border-transparent"
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#D94A27] dark:text-[#F06441]" : ""}`} />
                <span className="flex-1 truncate">{item.label}</span>
                {"locked" in item && item.locked && (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Utility & Account */}
        <div className="border-t border-[var(--border)] p-3 space-y-3">
          {user ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--text)]">
                    {user.display_name}
                  </div>
                  <div className="truncate text-xs text-[var(--muted)]">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  title={isVi ? "Đăng xuất" : "Sign out"}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--muted)] transition-colors duration-150 hover:bg-black/[0.06] hover:text-rose-600 dark:hover:bg-white/[0.08] dark:hover:text-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Plan + Expiry + Monthly Video Quota Meter */}
              <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-[var(--text)] truncate">
                    {getPlanDisplayName(user.plan, isVi)}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--muted)] shrink-0">
                    {isAdmin ? "∞" : `HSD ${expiryLabel}`}
                  </span>
                </div>

                {!isAdmin && quotaLimit > 0 ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] text-[var(--muted)]">
                      <span>{isVi ? "Hạn mức tháng" : "Monthly quota"}</span>
                      <span className="font-mono font-medium text-[var(--text)]">
                        {quotaUsed}/{quotaLimit}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          quotaPct >= 90 ? "bg-rose-500" : quotaPct >= 70 ? "bg-amber-500" : "bg-[#D94A27]"
                        }`}
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] text-[var(--muted)]">
                    {isVi ? "Không giới hạn video / tháng" : "Unlimited videos / month"}
                  </div>
                )}

                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => setRenewOpen(true)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] py-1 text-[11px] font-medium text-[var(--text)] transition-colors hover:border-[#D94A27] hover:text-[#D94A27]"
                  >
                    <QrCode className="h-3 w-3" />
                    {isVi ? "Gia hạn / Nâng gói" : "Renew / Upgrade"}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <Link href="/login" className="btn-primary w-full text-xs py-2">
              <LogIn className="h-3.5 w-3.5" />
              {isVi ? "Đăng nhập" : "Sign In"}
            </Link>
          )}

          <div className="flex items-center justify-between px-1.5 text-xs text-[var(--muted)]">
            {user?.role === "admin" ? (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    backendOnline ? "bg-emerald-600" : "bg-rose-500"
                  }`}
                />
                {backendOnline ? (isVi ? "Trực tuyến" : "Online") : "Offline"}
              </span>
            ) : (
              <span className="text-[11px] font-medium text-[var(--muted)]">Sub-Pilot</span>
            )}
            <div className="flex items-center gap-2">
              <Link href="/terms" className="hover:text-[var(--text)] transition-colors duration-150">
                Terms
              </Link>
              <span>·</span>
              <Link href="/privacy" className="hover:text-[var(--text)] transition-colors duration-150">
                Privacy
              </Link>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 md:pl-56 pb-24 md:pb-0">
        {/* Compact Top Utility Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--bg)]/90 px-4 md:px-10 backdrop-blur-sm">
          <div className="flex items-center gap-2 md:hidden min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={isVi ? "Mở menu" : "Open menu"}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--text)] transition-colors duration-150 hover:bg-[var(--surface)]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[#D94A27] dark:bg-[#F06441]" />
            <span className="truncate text-base font-bold tracking-[-0.03em] text-[var(--text)]">
              {t.brand.name}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-[var(--muted)]">
            <span>{navItems.find((n) => n.href === pathname)?.label || t.brand.name}</span>
          </div>

          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex md:hidden h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)]"
                title={isVi ? "Đăng xuất" : "Sign out"}
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}

            {/* Connected Segmented Language Control */}
            <div
              className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-medium"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLocale("vi")}
                className={`rounded px-2 py-1 transition-colors duration-150 ${
                  locale === "vi"
                    ? "bg-[var(--bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLocale("en")}
                className={`rounded px-2 py-1 transition-colors duration-150 ${
                  locale === "en"
                    ? "bg-[var(--bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              title={theme === "light" ? t.common.darkMode : t.common.lightMode}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] transition-colors duration-150 hover:bg-[var(--surface)] hover:text-[var(--text)]"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {user?.role === "admin" && backendOnline === false && (
          <div className="border-b border-amber-300/60 bg-amber-50 px-4 md:px-10 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            {t.common.demoBanner}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-10 md:py-8">
          {authLoading && !isPublicPage ? (
            <div className="flex min-h-[60vh] items-center justify-center">
              <div className="text-sm text-[var(--muted)]">{t.common.loading}</div>
            </div>
          ) : mustShowAuth ? (
            <AuthGate />
          ) : (
            children
          )}
        </main>

        <footer className="mx-auto w-full max-w-6xl border-t border-[var(--border)] px-4 py-4 md:px-10 space-y-2 text-xs text-[var(--muted)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>© 2026 Sub-Pilot · Trịnh Gia Bảo</span>
            <div className="flex items-center gap-3">
              <Link href="/guide" className="hover:text-[var(--text)] transition-colors duration-150">
                {t.nav.guide}
              </Link>
              <span>·</span>
              <Link href="/terms" className="hover:text-[var(--text)] transition-colors duration-150">
                Terms of Service
              </Link>
              <span>·</span>
              <Link href="/privacy" className="hover:text-[var(--text)] transition-colors duration-150">
                Privacy Policy
              </Link>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--muted)]/85">
            {isVi ? (
              <>
                Sub-Pilot là công cụ biên tập kỹ thuật độc lập, không liên kết với Douyin, TikTok, YouTube, Meta hay X. Người dùng tự chịu trách nhiệm pháp lý về bản quyền nội dung xử lý theo{" "}
                <Link href="/terms" className="underline underline-offset-2 hover:text-[var(--text)]">
                  Điều khoản &amp; Miễn trừ trách nhiệm
                </Link>{" "}
                (Luật SHTT VN &amp; DMCA).
              </>
            ) : (
              <>
                Sub-Pilot is an independent technical editing tool, not affiliated with Douyin, TikTok, YouTube, Meta, or X. Users remain solely responsible for content copyright under our{" "}
                <Link href="/terms" className="underline underline-offset-2 hover:text-[var(--text)]">
                  Terms &amp; Copyright Policy
                </Link>
                .
              </>
            )}
          </p>
        </footer>
      </div>

      {/* Mobile Bottom Navigation (spacious 5 columns + Menu drawer) */}
      <nav
        aria-label={isVi ? "Điều hướng chính" : "Primary navigation"}
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--bg)]/95 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden"
      >
        {[
          { href: "/", label: isVi ? "Thêm" : "Add", icon: PlusCircle },
          { href: "/review", label: "Review", icon: Film },
          { href: "/schedule", label: isVi ? "Lịch" : "Schedule", icon: CalendarClock },
          { href: "/settings", label: isVi ? "Cài đặt" : "Settings", icon: Settings },
        ].map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 px-1 pt-2 text-[11px] font-medium leading-tight transition-colors duration-150 ${
                active ? "text-[#D94A27] dark:text-[#F06441]" : "text-[var(--muted)]"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="w-full truncate text-center">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex min-w-0 flex-col items-center justify-center gap-1 px-1 pt-2 text-[11px] font-medium leading-tight transition-colors duration-150 ${
            mobileMenuOpen ? "text-[#D94A27] dark:text-[#F06441]" : "text-[var(--muted)]"
          }`}
        >
          <Menu className="h-4 w-4 shrink-0" />
          <span className="w-full truncate text-center">Menu</span>
        </button>
      </nav>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-[min(84vw,300px)] flex-col border-r border-[var(--border)] bg-[var(--surface)] shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-[var(--border)] px-4">
              <Link
                href="/"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D94A27] dark:bg-[#F06441]" />
                <span className="text-base font-bold tracking-[-0.03em] text-[var(--text)]">
                  {t.brand.name}
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={isVi ? "Đóng menu" : "Close menu"}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] transition-colors duration-150 hover:text-[var(--text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
              {navItems.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex min-h-[44px] items-center gap-3 rounded-md border px-3 py-2.5 text-sm transition-colors duration-150 ${
                      active
                        ? "border-[var(--border)] bg-[var(--bg)] font-semibold text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                        : "border-transparent font-medium text-[var(--muted)] hover:bg-black/[0.04] hover:text-[var(--text)] dark:hover:bg-white/[0.05]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-[#D94A27] dark:text-[#F06441]" : ""
                      }`}
                    />
                    <span className="flex-1 truncate">{item.label}</span>
                    {"locked" in item && item.locked && (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
                    )}
                  </Link>
                );
              })}
            </nav>

            <div className="space-y-3 border-t border-[var(--border)] p-4">
              {user ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text)]">
                        {user.display_name}
                      </div>
                      <div className="truncate text-[13px] text-[var(--muted)]">
                        {user.email}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        void handleLogout();
                      }}
                      title={isVi ? "Đăng xuất" : "Sign out"}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] transition-colors duration-150 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <LogOut className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-2 border-t border-[var(--border)] pt-3">
                    <div className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="truncate font-semibold text-[var(--text)]">
                        {getPlanDisplayName(user.plan, isVi)}
                      </span>
                      <span className="shrink-0 tabular-nums text-[var(--muted)]">
                        {isAdmin ? (isVi ? "Không giới hạn" : "Unlimited") : expiryLabel}
                      </span>
                    </div>
                    {!isAdmin && quotaLimit > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[13px] text-[var(--muted)]">
                          <span>{isVi ? "Hạn mức tháng" : "Monthly quota"}</span>
                          <span className="font-semibold text-[var(--text)] tabular-nums">
                            {quotaUsed}/{quotaLimit}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg)]">
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${
                              quotaPct >= 90 ? "bg-rose-600" : "bg-[#D94A27] dark:bg-[#F06441]"
                            }`}
                            style={{ width: `${Math.max(2, quotaPct)}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {!isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setRenewOpen(true);
                        }}
                        className="btn-primary w-full py-2 text-sm"
                      >
                        <QrCode className="h-4 w-4" />
                        {isVi ? "Gia hạn / Nâng gói" : "Renew / Upgrade"}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-primary w-full text-sm"
                >
                  <LogIn className="h-4 w-4" />
                  {isVi ? "Đăng nhập" : "Sign In"}
                </Link>
              )}

              <div className="flex items-center justify-between text-[13px] text-[var(--muted)]">
                {user?.role === "admin" ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        backendOnline ? "bg-emerald-600" : "bg-rose-500"
                      }`}
                    />
                    {backendOnline ? (isVi ? "Trực tuyến" : "Online") : "Offline"}
                  </span>
                ) : (
                  <span>Sub-Pilot</span>
                )}
                <div className="flex items-center gap-2">
                  <Link
                    href="/terms"
                    onClick={() => setMobileMenuOpen(false)}
                    className="transition-colors duration-150 hover:text-[var(--text)]"
                  >
                    Terms
                  </Link>
                  <span>·</span>
                  <Link
                    href="/privacy"
                    onClick={() => setMobileMenuOpen(false)}
                    className="transition-colors duration-150 hover:text-[var(--text)]"
                  >
                    Privacy
                  </Link>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      <ZaloFloat />
      <VietQRModal
        open={renewOpen}
        initialPlanId={user?.plan && user.plan !== "admin" ? user.plan : "monthly_30d"}
        onClose={() => setRenewOpen(false)}
      />
    </div>
  );
}
