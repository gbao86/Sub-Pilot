"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MailCheck,
  MessageCircle,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApp } from "./providers";
import { api } from "@/lib/api";
import {
  buildVietQRUrl,
  DEFAULT_ZALO_PHONE,
  formatZaloDisplay,
  getZaloUrl,
  PRICING_PLANS,
  type PricingPlan,
} from "@/lib/plans";
import type { PaymentOrderResponse } from "@/lib/types";

interface VietQRCheckoutProps {
  initialPlanId?: string;
  onClose?: () => void;
  embedded?: boolean;
}

export function VietQRCheckoutBody({
  initialPlanId = "monthly_30d",
  onClose,
  embedded = false,
}: VietQRCheckoutProps) {
  const { locale, publicConfig, user, refreshUser } = useApp();
  const isVi = locale === "vi";

  const [selectedPlanId, setSelectedPlanId] = useState(initialPlanId || "monthly_30d");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);
  const [paidInfo, setPaidInfo] = useState<{
    isRenewal: boolean;
    emailSent: boolean;
  } | null>(null);
  const [expired, setExpired] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setSelectedPlanId(initialPlanId || "monthly_30d");
  }, [initialPlanId]);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
    if (user?.display_name && !displayName) {
      setDisplayName(user.display_name);
    }
  }, [user?.email, user?.display_name]);

  // Countdown timer + live polling for SePay webhook confirmation
  useEffect(() => {
    if (!order || paidInfo || expired) return;

    const updateRemaining = () => {
      const diff = Math.max(0, Math.floor((new Date(order.expires_at).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
      if (diff <= 0) setExpired(true);
    };
    updateRemaining();
    const clock = setInterval(updateRemaining, 1000);

    const checkStatus = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      try {
        const res = await api.getPaymentOrderStatus(order.order_code);
        if (res.status === "PAID") {
          setPaidInfo({ isRenewal: res.is_renewal, emailSent: res.email_sent });
          if (user) void refreshUser();
        } else if (res.status === "EXPIRED") {
          setExpired(true);
        }
      } catch {
        // transient poll error ignored
      }
    };

    pollTimerRef.current = setInterval(() => {
      void checkStatus();
    }, 5000);

    return () => {
      clearInterval(clock);
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [order, paidInfo, expired, user, refreshUser]);

  const plan: PricingPlan =
    PRICING_PLANS.find((p) => p.id === selectedPlanId) || PRICING_PLANS[2];

  const zaloPhone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;
  const fallbackBankId =
    order?.bank_id || publicConfig?.vietqr_bank_id || process.env.NEXT_PUBLIC_VIETQR_BANK_ID || "";
  const fallbackAccountNo =
    order?.account_no || publicConfig?.vietqr_account_no || process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NO || "";
  const fallbackAccountName =
    order?.account_name || publicConfig?.vietqr_account_name || process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NAME || "";

  const qrUrl =
    order?.qr_url ||
    (order && fallbackBankId && fallbackAccountNo
      ? buildVietQRUrl({
          bankId: fallbackBankId,
          accountNo: fallbackAccountNo,
          accountName: fallbackAccountName,
          amount: order.amount_vnd,
          addInfo: order.memo,
        })
      : "");

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setErrorMsg(isVi ? "Vui lòng nhập đúng địa chỉ Email nhận tài khoản." : "Please enter a valid email address.");
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    setPaidInfo(null);
    setExpired(false);
    try {
      const created = await api.createPaymentOrder({
        email: cleanEmail,
        plan_id: plan.id,
        display_name: displayName.trim(),
      });
      setOrder(created);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create order");
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const formatCountdown = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div className={embedded ? "space-y-5" : "space-y-5"}>
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold tracking-tight text-[var(--text)] flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#D94A27] dark:text-[#F06441]" />
            {paidInfo
              ? isVi
                ? "Thanh toán thành công!"
                : "Payment confirmed!"
              : order
              ? isVi
                ? "Quét mã VietQR để thanh toán"
                : "Scan VietQR to complete payment"
              : isVi
              ? "Mua gói & Nhận tài khoản tự động"
              : "Instant Self-Serve Checkout"}
          </h2>
          <p className="text-xs text-[var(--muted)]">
            {paidInfo
              ? isVi
                ? "Hệ thống đã xác nhận tiền vào và kích hoạt gói cước của bạn."
                : "Your transfer was verified and your plan is now active."
              : order
              ? order.auto_verify_enabled
                ? isVi
                  ? "Chuyển đúng số tiền và nội dung bên dưới — hệ thống tự động kích hoạt sau 5–10 giây."
                  : "Transfer the exact amount and code below — auto-activation takes 5–10 seconds."
                : isVi
                ? "Quét mã VietQR chuyển đúng số tiền & mã đơn → Admin xác nhận nhanh, tài khoản sẽ tự gửi về email của bạn!"
                : "Scan VietQR with the exact amount & memo → once confirmed, login details are emailed automatically!"
              : isVi
              ? "Chọn gói → Nhập email → Quét VietQR → Nhận tài khoản qua email ngay sau khi xác nhận."
              : "Choose a plan → Enter email → Scan VietQR → Receive login details by email."}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* STEP 3: PAID SUCCESS */}
      {paidInfo && order ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-center space-y-4 dark:border-emerald-900/70 dark:bg-emerald-950/30">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-base font-semibold text-emerald-950 dark:text-emerald-100">
              {paidInfo.isRenewal
                ? isVi
                  ? `Gia hạn gói ${order.plan_name} thành công!`
                  : `${order.plan_name} renewed successfully!`
                : isVi
                ? `Tài khoản ${order.plan_name} đã được kích hoạt!`
                : `Your ${order.plan_name} account is ready!`}
            </h3>
            <p className="text-xs leading-relaxed text-emerald-900/80 dark:text-emerald-200/80">
              {paidInfo.emailSent ? (
                <>
                  <MailCheck className="mr-1 inline h-3.5 w-3.5" />
                  {isVi ? (
                    <>
                      Thông tin đăng nhập đã được gửi tự động tới <strong>{order.email}</strong> (vui lòng kiểm tra cả mục <em>Spam / Quảng cáo</em> nếu chưa thấy).
                    </>
                  ) : (
                    <>
                      Login credentials have been emailed to <strong>{order.email}</strong> (check Spam/Promotions if not in Inbox).
                    </>
                  )}
                </>
              ) : isVi ? (
                <>
                  Đơn <strong>{order.order_code}</strong> đã xác nhận thanh toán. Nếu chưa nhận được email tới <strong>{order.email}</strong>, vui lòng nhắn Zalo <strong>{formatZaloDisplay(zaloPhone)}</strong> để nhận mật khẩu ngay.
                </>
              ) : (
                <>
                  Order <strong>{order.order_code}</strong> is paid. If you haven’t received the email at <strong>{order.email}</strong>, please contact Zalo <strong>{formatZaloDisplay(zaloPhone)}</strong>.
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <Link
              href={user ? "/" : "/login"}
              onClick={onClose}
              className="btn-accent text-sm"
            >
              {user ? (isVi ? "Về trang làm việc" : "Go to Workspace") : isVi ? "Đăng nhập ngay" : "Sign In Now"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary text-xs"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#0068FF]" />
              {isVi ? "Hỗ trợ Zalo" : "Zalo Support"}
            </a>
          </div>
        </div>
      ) : order ? (
        /* STEP 2: QR SCAN + LIVE AUTO-VERIFICATION */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs">
            <button
              type="button"
              onClick={() => {
                setOrder(null);
                setExpired(false);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1 font-medium text-[var(--muted)] hover:text-[var(--text)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {isVi ? "Đổi gói / Email" : "Change plan"}
            </button>
            <div className="flex items-center gap-2">
              {expired ? (
                <span className="font-medium text-rose-600">
                  {isVi ? "Đơn đã hết hạn" : "Order expired"}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {isVi ? "Đang chờ thanh toán" : "Waiting"} · {formatCountdown(remainingSec)}
                </span>
              )}
            </div>
          </div>

          {qrUrl ? (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <div className="sm:col-span-5 flex flex-col items-center">
                <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white p-1.5 shadow-sm">
                  <img
                    src={qrUrl}
                    alt={`VietQR ${order.order_code}`}
                    className="h-52 w-auto object-contain"
                  />
                </div>
                <span className="mt-2 text-[10px] text-[var(--muted)] text-center">
                  {isVi ? "Quét bằng App Ngân hàng / MoMo / ZaloPay" : "Scan with Banking App / MoMo"}
                </span>
              </div>

              <div className="sm:col-span-7 space-y-2 text-xs">
                {[
                  { key: "email", label: isVi ? "Email nhận tài khoản" : "Delivery Email", value: order.email },
                  { key: "bank", label: isVi ? "Ngân hàng" : "Bank", value: fallbackBankId.toUpperCase() },
                  { key: "acc", label: isVi ? "Số tài khoản" : "Account No.", value: fallbackAccountNo, copyable: true },
                  ...(fallbackAccountName
                    ? [{ key: "name", label: isVi ? "Chủ tài khoản" : "Account Name", value: fallbackAccountName.toUpperCase() }]
                    : []),
                  {
                    key: "amount",
                    label: isVi ? "Số tiền chính xác" : "Exact Amount",
                    value: `${order.amount_vnd.toLocaleString("vi-VN")} đ`,
                    raw: String(order.amount_vnd),
                    copyable: true,
                  },
                  {
                    key: "memo",
                    label: isVi ? "Nội dung CK (bắt buộc)" : "Transfer Memo (required)",
                    value: order.memo,
                    copyable: true,
                    highlight: true,
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className={`flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 ${
                      row.highlight
                        ? "border-[#D94A27] bg-[#D94A27]/[0.06] dark:border-[#F06441] dark:bg-[#F06441]/10"
                        : "border-[var(--border)] bg-[var(--bg)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">
                        {row.label}
                      </div>
                      <div className="truncate font-mono text-xs font-semibold text-[var(--text)]">
                        {row.value}
                      </div>
                    </div>
                    {row.copyable && (
                      <button
                        type="button"
                        onClick={() => void handleCopy(row.key, row.raw || row.value)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
                        title={isVi ? "Sao chép" : "Copy"}
                      >
                        {copiedKey === row.key ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200 space-y-1.5">
              <p className="font-semibold">
                {isVi ? "Chưa cấu hình số tài khoản VietQR trên server." : "VietQR bank details not configured yet."}
              </p>
              <p>
                {isVi
                  ? `Mã đơn: ${order.order_code} (${order.amount_vnd.toLocaleString("vi-VN")}đ). Vui lòng nhắn Zalo ${formatZaloDisplay(zaloPhone)}.`
                  : `Order: ${order.order_code}. Please message Zalo ${formatZaloDisplay(zaloPhone)}.`}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              {order.is_renewal
                ? isVi
                  ? "Email đã tồn tại: hệ thống sẽ tự cộng thêm ngày & giữ mật khẩu cũ."
                  : "Existing account detected: days will be added automatically."
                : isVi
                ? "Tài khoản & mật khẩu tự sinh sẽ gửi tự động về email sau khi tiền vào."
                : "Auto-generated login credentials will be emailed once payment clears."}
            </span>
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#0068FF] hover:underline"
            >
              {isVi ? "Cần hỗ trợ? Nhắn Zalo →" : "Need help? Zalo →"}
            </a>
          </div>
        </div>
      ) : (
        /* STEP 1: CHOOSE PLAN + ENTER EMAIL */
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {PRICING_PLANS.map((p) => {
              const active = p.id === plan.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlanId(p.id)}
                  className={`rounded-lg border p-2.5 text-left transition-colors ${
                    active
                      ? "border-[#D94A27] bg-[#D94A27]/[0.06] dark:border-[#F06441] dark:bg-[#F06441]/10"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-neutral-400"
                  }`}
                >
                  <div className="text-[11px] font-medium text-[var(--muted)]">
                    {isVi ? p.nameVi : p.nameEn}
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-[var(--text)]">
                    {p.priceLabel}
                  </div>
                  <div className="text-[10px] text-[var(--muted)]">
                    {p.durationDays} {isVi ? "ngày" : "days"} ·{" "}
                    {p.durationDays === 90
                      ? isVi
                        ? "600 video (200/th)"
                        : "600 (200/mo)"
                      : `${p.monthlyJobLimit} video`}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text)]">
                {isVi ? "Email nhận tài khoản *" : "Account Email *"}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@gmail.com"
                className="input-field text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text)]">
                {isVi ? "Tên hiển thị (tùy chọn)" : "Display Name (optional)"}
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isVi ? "VD: Minh Anh" : "e.g. Alex"}
                className="input-field text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary text-xs"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#0068FF]" />
              {isVi ? `Tư vấn Zalo (${formatZaloDisplay(zaloPhone)})` : "Ask on Zalo"}
            </a>

            <button
              type="submit"
              disabled={creating}
              className="btn-accent text-sm"
            >
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              {creating
                ? isVi
                  ? "Đang tạo mã đơn..."
                  : "Creating order..."
                : isVi
                ? `Tạo mã VietQR · ${plan.priceLabel}`
                : `Generate VietQR · ${plan.priceLabel}`}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

interface VietQRModalProps {
  open: boolean;
  initialPlanId?: string;
  onClose: () => void;
}

export function VietQRModal({ open, initialPlanId = "monthly_30d", onClose }: VietQRModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5 md:p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <VietQRCheckoutBody initialPlanId={initialPlanId} onClose={onClose} />
      </div>
    </div>
  );
}
