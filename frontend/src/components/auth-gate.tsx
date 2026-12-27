"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Lock, LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "./providers";

export function AuthGate({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const { locale, setSession } = useApp();
  const isVi = locale === "vi";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === "register") {
      if (password.length < 6) {
        setError(isVi ? "Mật khẩu phải có ít nhất 6 ký tự." : "Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError(isVi ? "Mật khẩu nhập lại không khớp." : "Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const res =
        mode === "register"
          ? await api.register({
              email: email.trim(),
              password,
              display_name: displayName.trim() || undefined,
            })
          : await api.login({ email: email.trim(), password });

      setSession(res.access_token, res.user);
      if (redirectTo) {
        router.push(redirectTo);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : isVi ? "Đăng nhập thất bại." : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[72vh] max-w-md flex-col justify-center py-6">
      <div className="surface-card p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white font-bold text-lg shadow-subtle">
            SP
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            {mode === "login"
              ? isVi
                ? "Đăng nhập Sub-Pilot"
                : "Sign in to Sub-Pilot"
              : isVi
                ? "Tạo tài khoản mới"
                : "Create your account"}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isVi
              ? "Không gian làm việc riêng tư cho từng người dùng — video, kênh đăng & lịch hẹn của bạn được tách biệt hoàn toàn."
              : "Private workspace per user — your videos, channels, and schedules are completely isolated."}
          </p>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 rounded-lg border border-zinc-200 bg-zinc-50 p-1 text-xs font-semibold dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 transition ${
              mode === "login"
                ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            {isVi ? "Đăng nhập" : "Sign In"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 transition ${
              mode === "register"
                ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            {isVi ? "Đăng ký" : "Sign Up"}
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {isVi ? "Tên hiển thị" : "Display Name"}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isVi ? "VD: Gia Bảo Studio" : "e.g. Alex Studio"}
                className="input-field"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="input-field"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {isVi ? "Mật khẩu" : "Password"}
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field"
            />
          </div>

          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {isVi ? "Nhập lại mật khẩu" : "Confirm Password"}
              </label>
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="input-field"
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full">
            <Lock className="h-4 w-4" />
            {submitting
              ? isVi
                ? "Đang xử lý..."
                : "Please wait..."
              : mode === "login"
                ? isVi
                  ? "Đăng nhập vào Studio"
                  : "Sign In to Studio"
                : isVi
                  ? "Tạo tài khoản miễn phí"
                  : "Create Free Account"}
          </button>
        </form>

        {/* Security & Guide Footer */}
        <div className="space-y-3 border-t border-zinc-100 pt-4 dark:border-zinc-800/80">
          <div className="flex items-start gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
            <span>
              {isVi
                ? "Toàn bộ Token & Cookies kênh của bạn được mã hóa AES-256-GCM và chỉ tài khoản của bạn mới xem được."
                : "All channel tokens & cookies are encrypted with AES-256-GCM and strictly isolated to your account."}
            </span>
          </div>

          <Link
            href="/guide"
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100/80 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {isVi ? "Người mới? Xem hướng dẫn sử dụng chi tiết →" : "New here? Read the step-by-step guide →"}
          </Link>
        </div>
      </div>
    </div>
  );
}
