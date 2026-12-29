"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Lock, MessageCircle, QrCode } from "lucide-react";
import { api } from "@/lib/api";
import { useApp } from "./providers";
import { DEFAULT_ZALO_PHONE, formatZaloDisplay, getZaloUrl } from "@/lib/plans";
import { VietQRModal } from "./vietqr-modal";

export function AuthGate({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const { locale, setSession, publicConfig } = useApp();
  const isVi = locale === "vi";
  const zaloPhone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login({ email: email.trim(), password });
      setSession(res.access_token, res.user);
      if (redirectTo) {
        router.push(redirectTo);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVi
          ? "Đăng nhập thất bại."
          : "Authentication failed."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[72vh] max-w-sm flex-col justify-center py-6">
      <div className="space-y-6">
        <div className="space-y-1.5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isVi ? "Về trang giới thiệu" : "Back to home"}
          </Link>
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)] pt-1">
            {isVi ? "Đăng nhập Sub-Pilot" : "Sign in to Sub-Pilot"}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            {isVi
              ? "Hệ thống chỉ mở cho tài khoản đã kích hoạt. Nhập thông tin do Admin cấp để truy cập."
              : "Access is restricted to activated accounts. Enter the credentials issued by your admin."}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field"
            />
          </div>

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
                : "Signing in..."
              : isVi
              ? "Đăng nhập"
              : "Sign in"}
          </button>
        </form>

        {/* Commercial Purchase / Zalo Support Box */}
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
          <p className="text-xs leading-relaxed text-[var(--muted)]">
            {isVi ? (
              <>
                <strong className="font-semibold text-[var(--text)]">Chưa có tài khoản?</strong>{" "}
                Mua gói chỉ từ <strong className="text-[var(--text)]">5.000đ/ngày</strong> qua VietQR
                hoặc liên hệ Zalo để được kích hoạt ngay.
              </>
            ) : (
              <>
                <strong className="font-semibold text-[var(--text)]">Need an account?</strong>{" "}
                Plans start at <strong className="text-[var(--text)]">5,000đ/day</strong> via VietQR
                or contact Zalo for instant activation.
              </>
            )}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="btn-accent py-1.5 text-xs"
            >
              <QrCode className="h-3.5 w-3.5" />
              VietQR
            </button>
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#0068FF] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0055D4]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {formatZaloDisplay(zaloPhone)}
            </a>
          </div>
        </div>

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

      <VietQRModal open={qrOpen} initialPlanId="monthly_30d" onClose={() => setQrOpen(false)} />
    </div>
  );
}
