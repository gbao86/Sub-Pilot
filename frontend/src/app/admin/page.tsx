"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Lock,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Unlock,
  UserPlus,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { api } from "@/lib/api";
import { getPlanDisplayName, PRICING_PLANS } from "@/lib/plans";
import type { UserProfile } from "@/lib/types";

function formatDateVN(iso?: string | null): string {
  if (!iso) return "Vĩnh viễn";
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminCustomersPage() {
  const { user, locale, publicConfig, confirm } = useApp();
  const isVi = locale === "vi";

  const [rows, setRows] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create customer form
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [plan, setPlan] = useState("monthly_30d");
  const [durationDays, setDurationDays] = useState(30);
  const [monthlyLimit, setMonthlyLimit] = useState(250);
  const [creating, setCreating] = useState(false);

  // Newly created credentials box (for 1-click copy -> paste to Zalo)
  const [issuedCreds, setIssuedCreds] = useState<{
    email: string;
    password: string;
    plan: string;
    expiresAt: string | null | undefined;
    limit: number;
  } | null>(null);
  const [copiedZalo, setCopiedZalo] = useState(false);

  const loadUsers = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await api.adminListUsers();
      setRows(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === "admin") {
      void loadUsers();
    }
  }, [user?.role]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.email.toLowerCase().includes(q) ||
        r.display_name.toLowerCase().includes(q) ||
        (r.plan || "").toLowerCase().includes(q)
    );
  }, [rows, search]);

  if (user?.role !== "admin") {
    return (
      <div className="mx-auto max-w-lg py-16 text-center space-y-3">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
        <h1 className="text-xl font-semibold">
          {isVi ? "Chỉ dành cho Quản trị viên" : "Admin access only"}
        </h1>
        <p className="text-sm text-[var(--muted)]">
          {isVi
            ? "Bạn không có quyền truy cập trang quản lý tài khoản khách hàng."
            : "You do not have permission to view this page."}
        </p>
      </div>
    );
  }

  const handlePlanPreset = (planId: string) => {
    setPlan(planId);
    if (planId === "lifetime") {
      setDurationDays(0);
      setMonthlyLimit(0);
      return;
    }
    const found = PRICING_PLANS.find((p) => p.id === planId);
    if (found) {
      setDurationDays(found.durationDays);
      setMonthlyLimit(found.monthlyJobLimit);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await api.adminCreateUser({
        email: email.trim(),
        display_name: displayName.trim() || undefined,
        password: password.trim() || undefined,
        plan,
        duration_days: durationDays,
        monthly_job_limit: monthlyLimit,
        role: "user",
      });
      setRows((prev) => [res.user, ...prev]);
      setIssuedCreds({
        email: res.user.email,
        password: res.plain_password,
        plan: res.user.plan || plan,
        expiresAt: res.user.expires_at,
        limit: Number(res.user.monthly_job_limit || 0),
      });
      setEmail("");
      setDisplayName("");
      setPassword("");
      setNotice(`Đã cấp tài khoản cho ${res.user.email}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setCreating(false);
    }
  };

  const handleCopyZaloMessage = async () => {
    if (!issuedCreds) return;
    const siteUrl = typeof window !== "undefined" ? window.location.origin : "https://sub-pilot-delta.vercel.app";
    const msg = [
      `🎉 Tài khoản Sub-Pilot của bạn đã được kích hoạt!`,
      `🌐 Web: ${siteUrl}/login`,
      `📧 Email: ${issuedCreds.email}`,
      `🔑 Mật khẩu: ${issuedCreds.password}`,
      `📦 Gói: ${getPlanDisplayName(issuedCreds.plan, true)}`,
      `📅 Hạn sử dụng: ${formatDateVN(issuedCreds.expiresAt)}`,
      `🎬 Hạn mức: ${issuedCreds.limit > 0 ? `${issuedCreds.limit} video/tháng` : "Không giới hạn"}`,
      `Lưu ý: Bạn có thể đổi mật khẩu sau khi đăng nhập tại mục Cài đặt → Giao diện & API.`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedZalo(true);
      setTimeout(() => setCopiedZalo(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleExtend = async (target: UserProfile, days: number) => {
    setErrorMsg(null);
    try {
      const updated = await api.adminUpdateUser(target.id, { extend_days: days });
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      setNotice(`Đã gia hạn +${days} ngày cho ${target.email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to extend user");
    }
  };

  const handleToggleLock = async (target: UserProfile) => {
    const nextActive = target.is_active === false;
    const ok = await confirm({
      title: nextActive ? `Mở khóa tài khoản ${target.email}?` : `Khóa tài khoản ${target.email}?`,
      description: nextActive
        ? "Khách hàng sẽ đăng nhập và sử dụng lại được ngay."
        : "Khách hàng sẽ bị chặn đăng nhập và gọi API cho đến khi được mở lại.",
      confirmLabel: nextActive ? "Mở khóa" : "Khóa ngay",
      tone: nextActive ? "accent" : "danger",
    });
    if (!ok) return;

    setErrorMsg(null);
    try {
      const updated = await api.adminUpdateUser(target.id, { is_active: nextActive });
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update user");
    }
  };

  const handleResetPassword = async (target: UserProfile) => {
    const nextPw = window.prompt(`Nhập mật khẩu mới (tối thiểu 6 ký tự) cho ${target.email}:`);
    if (!nextPw || nextPw.trim().length < 6) return;
    setErrorMsg(null);
    try {
      await api.adminUpdateUser(target.id, { new_password: nextPw.trim() });
      setIssuedCreds({
        email: target.email,
        password: nextPw.trim(),
        plan: target.plan || "pro",
        expiresAt: target.expires_at,
        limit: Number(target.monthly_job_limit || 0),
      });
      setNotice(`Đã đặt lại mật khẩu cho ${target.email}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to reset password");
    }
  };

  const handleDelete = async (target: UserProfile) => {
    const ok = await confirm({
      title: `Xóa tài khoản ${target.email}?`,
      description: "Toàn bộ video, kênh và lịch đăng thuộc tài khoản này sẽ bị xóa vĩnh viễn.",
      confirmLabel: "Xóa vĩnh viễn",
      tone: "danger",
    });
    if (!ok) return;
    setErrorMsg(null);
    try {
      await api.adminDeleteUser(target.id);
      setRows((prev) => prev.filter((r) => r.id !== target.id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete user");
    }
  };

  const vietqrConfigured = Boolean(
    publicConfig?.vietqr_bank_id && publicConfig?.vietqr_account_no
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
            {isVi ? "Quản lý Tài khoản Khách hàng" : "Customer Accounts"}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            {isVi
              ? "Cấp tài khoản sau khi khách thanh toán VietQR/Zalo, gia hạn ngày, chỉnh hạn mức video/tháng và khóa/mở khóa."
              : "Create customer accounts, extend expiry, adjust monthly quotas, and manage access."}
          </p>
        </div>

        <button type="button" onClick={() => void loadUsers()} className="btn-secondary text-xs py-1.5 self-start sm:self-auto">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {isVi ? "Làm mới" : "Refresh"}
        </button>
      </div>

      {/* VietQR Status Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
          vietqrConfigured
            ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300"
            : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300"
        }`}
      >
        <span className="inline-flex items-center gap-2 font-medium">
          <QrCode className="h-4 w-4 shrink-0" />
          {vietqrConfigured
            ? `VietQR đang hoạt động: ${publicConfig?.vietqr_bank_id} · ${publicConfig?.vietqr_account_no} (${publicConfig?.vietqr_account_name || "Chưa đặt tên"})`
            : "VietQR chưa cấu hình STK ngân hàng — hãy thêm VIETQR_BANK_ID, VIETQR_ACCOUNT_NO, VIETQR_ACCOUNT_NAME vào Modal Secret (hoặc NEXT_PUBLIC_VIETQR_* trên Vercel)."}
        </span>
      </div>

      {notice && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Issued Credentials Copy Box */}
      {issuedCreds && (
        <div className="rounded-xl border border-[#D94A27] bg-[#D94A27]/[0.05] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--text)]">
              Thông tin đăng nhập để gửi Zalo cho khách
            </h2>
            <button
              type="button"
              onClick={() => void handleCopyZaloMessage()}
              className="btn-accent py-1.5 text-xs"
            >
              {copiedZalo ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedZalo ? "Đã copy!" : "Copy tin nhắn Zalo"}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono text-xs">
            <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-2.5">
              <div className="text-[10px] text-[var(--muted)]">Email</div>
              <div className="font-semibold break-all">{issuedCreds.email}</div>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-2.5">
              <div className="text-[10px] text-[var(--muted)]">Mật khẩu</div>
              <div className="font-semibold text-[#D94A27] dark:text-[#F06441]">{issuedCreds.password}</div>
            </div>
            <div className="rounded border border-[var(--border)] bg-[var(--bg)] p-2.5">
              <div className="text-[10px] text-[var(--muted)]">Gói · HSD</div>
              <div className="font-semibold">
                {getPlanDisplayName(issuedCreds.plan, true)} · {formatDateVN(issuedCreds.expiresAt)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Customer Form */}
      <form onSubmit={handleCreate} className="surface-muted p-5 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#D94A27] dark:text-[#F06441]" />
          <h2 className="text-sm font-semibold text-[var(--text)]">Cấp tài khoản mới cho khách</h2>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">Email khách *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="khachhang@gmail.com"
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">Tên hiển thị</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="VD: Anh Minh"
              className="input-field text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
              Mật khẩu (bỏ trống tự sinh)
            </label>
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Tự động tạo 10 ký tự"
              className="input-field font-mono text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">Gói cước</label>
            <select
              value={plan}
              onChange={(e) => handlePlanPreset(e.target.value)}
              className="input-field text-sm"
            >
              {PRICING_PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nameVi} — {p.priceLabel} ({p.durationDays} ngày / {p.monthlyJobLimit} video)
                </option>
              ))}
              <option value="lifetime">Vĩnh viễn (Không giới hạn)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
              Số ngày sử dụng (0 = vĩnh viễn)
            </label>
            <input
              type="number"
              min={0}
              max={3650}
              value={durationDays}
              onChange={(e) => setDurationDays(Number(e.target.value))}
              className="input-field font-mono text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--muted)]">
              Hạn mức video/tháng (0 = không giới hạn)
            </label>
            <input
              type="number"
              min={0}
              max={100000}
              value={monthlyLimit}
              onChange={(e) => setMonthlyLimit(Number(e.target.value))}
              className="input-field font-mono text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button type="submit" disabled={creating} className="btn-accent">
            <Plus className="h-4 w-4" />
            {creating ? "Đang tạo..." : "Tạo tài khoản & Lấy mật khẩu"}
          </button>
        </div>
      </form>

      {/* Users Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            Danh sách tài khoản ({filtered.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm email, tên, gói..."
              className="input-field pl-8 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto border-y border-[var(--border)]">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted)]">
                <th className="py-2.5 pr-4 font-medium">Tài khoản</th>
                <th className="py-2.5 px-3 font-medium">Trạng thái</th>
                <th className="py-2.5 px-3 font-medium">Gói</th>
                <th className="py-2.5 px-3 font-medium">Hạn sử dụng</th>
                <th className="py-2.5 px-3 font-medium">Đã dùng tháng</th>
                <th className="py-2.5 pl-3 text-right font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {filtered.map((r) => {
                const isLocked = r.is_active === false;
                const isExpired = Boolean(r.is_expired);
                const isAdminRow = r.role === "admin";
                const limit = Number(r.monthly_job_limit || 0);
                const used = Number(r.jobs_used_this_month || 0);
                return (
                  <tr key={r.id} className="hover:bg-[var(--surface)]/60">
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[var(--text)]">{r.display_name}</div>
                      <div className="font-mono text-[11px] text-[var(--muted)]">{r.email}</div>
                    </td>
                    <td className="py-3 px-3">
                      {isAdminRow ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                          Admin
                        </span>
                      ) : isLocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                          Đã khóa
                        </span>
                      ) : isExpired ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                          Hết hạn
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          Hoạt động
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-medium text-[var(--text)]">
                      {getPlanDisplayName(r.plan, true)}
                    </td>
                    <td className="py-3 px-3 font-mono text-[var(--muted)]">
                      {isAdminRow ? "Vĩnh viễn" : formatDateVN(r.expires_at)}
                    </td>
                    <td className="py-3 px-3 font-mono">
                      {isAdminRow || limit <= 0 ? `${used} / ∞` : `${used} / ${limit}`}
                    </td>
                    <td className="py-3 pl-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isAdminRow && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleExtend(r, 7)}
                              className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface)]"
                              title="Gia hạn thêm 7 ngày"
                            >
                              +7d
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleExtend(r, 30)}
                              className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface)]"
                              title="Gia hạn thêm 30 ngày"
                            >
                              +30d
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleResetPassword(r)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
                          title="Đặt lại mật khẩu"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        {!isAdminRow && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleLock(r)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border)] text-[var(--muted)] hover:text-[#D94A27]"
                              title={isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản"}
                            >
                              {isLocked ? (
                                <Unlock className="h-3.5 w-3.5" />
                              ) : (
                                <Lock className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(r)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded border border-[var(--border)] text-[var(--muted)] hover:border-rose-300 hover:text-rose-600"
                              title="Xóa tài khoản"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
