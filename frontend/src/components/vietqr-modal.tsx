"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, QrCode, X } from "lucide-react";
import { useApp } from "./providers";
import {
  buildVietQRUrl,
  DEFAULT_ZALO_PHONE,
  formatZaloDisplay,
  getZaloUrl,
  PRICING_PLANS,
  type PricingPlan,
} from "@/lib/plans";

interface VietQRModalProps {
  open: boolean;
  initialPlanId?: string;
  onClose: () => void;
}

export function VietQRModal({ open, initialPlanId = "monthly_30d", onClose }: VietQRModalProps) {
  const { locale, publicConfig, user } = useApp();
  const isVi = locale === "vi";

  const [selectedPlanId, setSelectedPlanId] = useState(initialPlanId);
  const [contactNote, setContactNote] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedPlanId(initialPlanId || "monthly_30d");
      if (user?.email) {
        setContactNote(user.email);
      }
    }
  }, [open, initialPlanId, user?.email]);

  if (!open) return null;

  const plan: PricingPlan =
    PRICING_PLANS.find((p) => p.id === selectedPlanId) || PRICING_PLANS[2];

  const zaloPhone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;
  const bankId =
    publicConfig?.vietqr_bank_id || process.env.NEXT_PUBLIC_VIETQR_BANK_ID || "";
  const accountNo =
    publicConfig?.vietqr_account_no || process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NO || "";
  const accountName =
    publicConfig?.vietqr_account_name || process.env.NEXT_PUBLIC_VIETQR_ACCOUNT_NAME || "";

  const sanitizedContact = contactNote
    .trim()
    .replace(/[^a-zA-Z0-9@._-]/g, "")
    .slice(0, 26);
  const transferMemo = sanitizedContact
    ? `SUBPILOT ${plan.code} ${sanitizedContact}`
    : `SUBPILOT ${plan.code}`;

  const hasVietQR = Boolean(bankId && accountNo);
  const qrUrl = hasVietQR
    ? buildVietQRUrl({
        bankId,
        accountNo,
        accountName,
        amount: plan.priceVnd,
        addInfo: transferMemo,
      })
    : "";

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--bg)] p-5 md:p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--text)] flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#D94A27] dark:text-[#F06441]" />
              {isVi ? "Thanh toán VietQR & Kích hoạt" : "VietQR Checkout & Activation"}
            </h2>
            <p className="text-xs text-[var(--muted)]">
              {isVi
                ? "Chọn gói → Quét mã VietQR → Nhắn Zalo kèm ảnh chuyển khoản để nhận tài khoản ngay."
                : "Pick a plan → Scan VietQR → Message Zalo with transfer receipt for instant activation."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Plan Quick Switcher */}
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
                  {p.durationDays} {isVi ? "ngày" : "days"} · {p.monthlyJobLimit} video
                </div>
              </button>
            );
          })}
        </div>

        {/* Contact Info for Memo */}
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text)]">
            {isVi
              ? "Email đăng nhập hoặc SĐT Zalo của bạn (tự gắn vào nội dung CK)"
              : "Your login email or Zalo phone (included in transfer memo)"}
          </label>
          <input
            type="text"
            value={contactNote}
            onChange={(e) => setContactNote(e.target.value)}
            placeholder={isVi ? "VD: tenban@gmail.com hoặc 0912345678" : "e.g. you@gmail.com"}
            className="input-field text-sm"
          />
        </div>

        {/* VietQR Code or Zalo Fallback */}
        {hasVietQR ? (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="sm:col-span-5 flex flex-col items-center">
              <div className="overflow-hidden rounded-lg border border-zinc-200 bg-white p-1.5 shadow-sm">
                <img
                  src={qrUrl}
                  alt={`VietQR ${plan.nameVi}`}
                  className="h-52 w-auto object-contain"
                />
              </div>
              <span className="mt-2 text-[10px] text-[var(--muted)] text-center">
                {isVi ? "Quét bằng App Ngân hàng / MoMo / ZaloPay" : "Scan with Banking App / MoMo"}
              </span>
            </div>

            <div className="sm:col-span-7 space-y-2.5 text-xs">
              {[
                { key: "bank", label: isVi ? "Ngân hàng" : "Bank", value: bankId.toUpperCase() },
                { key: "acc", label: isVi ? "Số tài khoản" : "Account No.", value: accountNo, copyable: true },
                ...(accountName
                  ? [{ key: "name", label: isVi ? "Chủ tài khoản" : "Account Name", value: accountName.toUpperCase() }]
                  : []),
                {
                  key: "amount",
                  label: isVi ? "Số tiền" : "Amount",
                  value: `${plan.priceVnd.toLocaleString("vi-VN")} đ`,
                  raw: String(plan.priceVnd),
                  copyable: true,
                },
                {
                  key: "memo",
                  label: isVi ? "Nội dung CK" : "Transfer Memo",
                  value: transferMemo,
                  copyable: true,
                },
              ].map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2"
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
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)]"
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
          <div className="rounded-xl border border-amber-300/60 bg-amber-50 p-4 space-y-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            <p className="font-semibold">
              {isVi
                ? "Mã VietQR sẽ hiển thị trực tiếp khi Admin cấu hình số tài khoản ngân hàng."
                : "VietQR image activates once bank credentials are configured."}
            </p>
            <p>
              {isVi
                ? `Bạn vui lòng nhắn Zalo ${formatZaloDisplay(zaloPhone)} kèm gói "${plan.nameVi} (${plan.priceLabel})" và nội dung "${transferMemo}" để nhận mã QR thanh toán và kích hoạt ngay.`
                : `Please message Zalo ${formatZaloDisplay(zaloPhone)} with plan "${plan.nameEn} (${plan.priceLabel})" and memo "${transferMemo}" to receive payment details and activate immediately.`}
            </p>
          </div>
        )}

        {/* Footer CTA */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleCopy("memo_footer", transferMemo)}
            className="btn-secondary text-xs"
          >
            {copiedKey === "memo_footer" ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {isVi ? "Copy nội dung CK" : "Copy Memo"}
          </button>

          <a
            href={getZaloUrl(zaloPhone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-md bg-[#0068FF] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0055D4]"
          >
            <MessageCircle className="h-4 w-4" />
            {isVi
              ? `Nhắn Zalo ${formatZaloDisplay(zaloPhone)} kích hoạt`
              : `Message Zalo ${formatZaloDisplay(zaloPhone)}`}
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>
        </div>
      </div>
    </div>
  );
}
