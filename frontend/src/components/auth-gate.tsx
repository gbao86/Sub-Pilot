"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Lock } from "lucide-react";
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
    <div className="mx-auto flex min-h-[72vh] max-w-sm flex-col justify-center py-6">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
            {mode === "login"
              ? isVi
                ? "Đăng nhập"
                : "Sign in"
              : isVi
                ? "Tạo tài khoản"
                : "Create account"}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            {isVi
              ? "Dữ liệu video, kênh và lịch đăng được tách biệt riêng cho từng tài khoản."
              : "Videos, channels, and schedules stay private to your account."}
          </p>
        </div>

        {/* Clean underline mode switch */}
        <div className="flex gap-6 border-b border-[var(--border)]">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`border-b-2 pb-2.5 text-sm font-medium transition-colors duration-150 ${
              mode === "login"
                ? "border-[#121212] text-[var(--text)] dark:border-[#F3F3F1]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {isVi ? "Đăng nhập" : "Sign in"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`border-b-2 pb-2.5 text-sm font-medium transition-colors duration-150 ${
              mode === "register"
                ? "border-[#121212] text-[var(--text)] dark:border-[#F3F3F1]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {isVi ? "Đăng ký mới" : "Create account"}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[var(--text)]">
                {isVi ? "Tên hiển thị" : "Display name"}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isVi ? "VD: Gia Bảo" : "e.g. Alex"}
                className="input-field"
              />
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-[var(--text)]">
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
            <label className="mb-1.5 block text-sm font-medium text-[var(--text)]">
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
              <label className="mb-1.5 block text-sm font-medium text-[var(--text)]">
                {isVi ? "Nhập lại mật khẩu" : "Confirm password"}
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
            <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
            <Lock className="h-4 w-4" />
            {submitting
              ? isVi
                ? "Đang xử lý..."
                : "Please wait..."
              : mode === "login"
                ? isVi
                  ? "Đăng nhập"
                  : "Sign in"
                : isVi
                  ? "Tạo tài khoản"
                  : "Create account"}
          </button>
        </form>

        <div className="border-t border-[var(--border)] pt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
          <div className="flex items-center gap-2.5">
            <Link href="/terms" className="hover:text-[var(--text)] transition-colors duration-150">
              Terms
            </Link>
            <span>·</span>
            <Link href="/privacy" className="hover:text-[var(--text)] transition-colors duration-150">
              Privacy
            </Link>
          </div>
          <Link
            href="/guide"
            className="inline-flex items-center gap-1 font-medium text-[var(--text)] hover:text-[#D94A27] dark:hover:text-[#F06441] transition-colors duration-150"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {isVi ? "Hướng dẫn sử dụng" : "User guide"}
          </Link>
        </div>
      </div>
    </div>
  );
}
