"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  Check,
  Download,
  Film,
  LogIn,
  MessageCircle,
  Moon,
  QrCode,
  ShieldCheck,
  Sparkles,
  Sun,
  Volume2,
} from "lucide-react";
import { useApp } from "./providers";
import {
  DEFAULT_ZALO_PHONE,
  formatZaloDisplay,
  getZaloUrl,
  PRICING_PLANS,
} from "@/lib/plans";
import { VietQRModal } from "./vietqr-modal";

export function LandingPage() {
  const { locale, setLocale, theme, toggleTheme, publicConfig } = useApp();
  const isVi = locale === "vi";
  const zaloPhone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;

  const [qrOpen, setQrOpen] = useState(false);
  const [qrPlanId, setQrPlanId] = useState("monthly_30d");

  const openCheckout = (planId: string) => {
    setQrPlanId(planId);
    setQrOpen(true);
  };

  const features = [
    {
      icon: Download,
      title: isVi ? "Tải HD đa nền tảng không logo" : "Watermark-free HD Downloads",
      desc: isVi
        ? "Hỗ trợ Douyin, TikTok, YouTube Shorts, Facebook, Instagram, X. Tự lọc văn bản chia sẻ và giữ chuẩn >= 720p."
        : "Supports Douyin, TikTok, YouTube Shorts, Facebook, Instagram, and X with auto URL sanitization and HD verification.",
    },
    {
      icon: Sparkles,
      title: isVi ? "Dịch AI & bám sát từng từ" : "Word-Synced AI Translation",
      desc: isVi
        ? "Groq Whisper căn mốc word-level + Gemini/Groq/OpenRouter tự chia lô phim dài 20–60 phút không trôi thời gian."
        : "Word-level Groq Whisper alignment plus multi-provider AI translation with automatic chunking for long videos.",
    },
    {
      icon: Film,
      title: isVi ? "Review Studio trực quan" : "Visual Review Studio",
      desc: isVi
        ? "Kéo thả vị trí X/Y có hút tâm giữa X=50%, đổi font tiếng Việt, cỡ chữ khớp 1:1 bản render FFmpeg CRF 18."
        : "Drag-and-drop X/Y positioning with center-axis snap, custom Vietnamese fonts, and 1:1 preview-to-render scaling.",
    },
    {
      icon: Volume2,
      title: isVi ? "Thuyết minh AI miễn phí không giới hạn" : "Free Unlimited AI Voiceover",
      desc: isVi
        ? "10 giọng Việt + 14 giọng Anh (Edge Neural), Audio Ducking giữ nhạc phim, có nút Ghép thử vào video live."
        : "10 VI + 14 EN neural voices, FFmpeg audio ducking, and instant live voiceover sync preview before rendering.",
    },
    {
      icon: CalendarClock,
      title: isVi ? "Hẹn giờ tự đăng đa kênh" : "Automated Multi-Channel Posting",
      desc: isVi
        ? "Tự động đăng TikTok (Zernio / Official API / Playwright) & Facebook Reels kèm lọc ngày, trạng thái và báo Telegram."
        : "Schedule posts for TikTok (Zernio / Official API / Playwright) and Facebook Reels with Telegram alerts.",
    },
    {
      icon: ShieldCheck,
      title: isVi ? "Bảo mật & tách biệt dữ liệu" : "Private & Isolated Workspaces",
      desc: isVi
        ? "Mỗi tài khoản một kho video, kênh đăng và lịch hẹn riêng. Mã hóa AES-256-GCM toàn bộ token và cookie."
        : "Strict per-account data isolation with AES-256-GCM encryption for all OAuth tokens and cookies.",
    },
  ];

  const faqs = [
    {
      q: isVi ? "Mua tài khoản xong bao lâu thì dùng được?" : "How fast is account activation?",
      a: isVi
        ? `Sau khi quét VietQR chuyển khoản, bạn nhắn Zalo ${formatZaloDisplay(zaloPhone)} kèm ảnh giao dịch. Admin sẽ cấp email + mật khẩu đăng nhập trong vài phút.`
        : `After scanning VietQR, send your receipt to Zalo ${formatZaloDisplay(zaloPhone)}. Your account credentials are issued within minutes.`,
    },
    {
      q: isVi ? "Gói 5.000đ/ngày có đầy đủ tính năng không?" : "Does the 5,000 VND/day pass include full features?",
      a: isVi
        ? "Có đầy đủ: tải video đa nền tảng, dịch phụ đề AI, Review Studio kéo thả, Thuyết minh AI Edge Neural + ghép thử live và xuất MP4 CRF 18."
        : "Yes — full access to multi-platform downloads, AI translation, Review Studio, Edge Neural voiceover with live preview, and CRF 18 MP4 export.",
    },
    {
      q: isVi ? "Video dài 10–30 phút có xử lý được không?" : "Can it handle 10–30 minute videos?",
      a: isVi
        ? "Được. Hệ thống tự động chia lô dịch <= 100 câu (và chẻ đôi 50 câu khi AI nghẽn), kèm Adaptive Polling tự cập nhật trạng thái tiết kiệm."
        : "Yes. Sub-Pilot auto-chunks long transcripts (100 -> 50 lines on pressure) with smart retry and cost-efficient adaptive status polling.",
    },
    {
      q: isVi ? "Dùng hết số video trong tháng thì sao?" : "What happens when I reach my monthly video limit?",
      a: isVi
        ? `Bạn vẫn xem/tải lại video cũ và quản lý lịch đăng bình thường. Nhắn Zalo ${formatZaloDisplay(zaloPhone)} để nâng gói hoặc cộng thêm lượt.`
        : `You can still view, download existing videos, and manage schedules. Message Zalo ${formatZaloDisplay(zaloPhone)} to upgrade or top up.`,
    },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#D94A27] dark:bg-[#F06441]" />
            <span className="text-base font-bold tracking-[-0.03em]">Sub-Pilot</span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-[var(--muted)]">
            <a href="#features" className="hover:text-[var(--text)] transition-colors">
              {isVi ? "Tính năng" : "Features"}
            </a>
            <a href="#pricing" className="hover:text-[var(--text)] transition-colors">
              {isVi ? "Bảng giá" : "Pricing"}
            </a>
            <a href="#faq" className="hover:text-[var(--text)] transition-colors">
              FAQ
            </a>
            <Link href="/guide" className="hover:text-[var(--text)] transition-colors">
              {isVi ? "Hướng dẫn" : "Guide"}
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setLocale("vi")}
                className={`rounded px-2 py-1 ${
                  locale === "vi" ? "bg-[var(--bg)] text-[var(--text)] shadow-xs" : "text-[var(--muted)]"
                }`}
              >
                VI
              </button>
              <button
                type="button"
                onClick={() => setLocale("en")}
                className={`rounded px-2 py-1 ${
                  locale === "en" ? "bg-[var(--bg)] text-[var(--text)] shadow-xs" : "text-[var(--muted)]"
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              aria-label="Toggle theme"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <Link href="/login" className="btn-secondary hidden sm:inline-flex py-1.5 text-xs">
              <LogIn className="h-3.5 w-3.5" />
              {isVi ? "Đăng nhập" : "Sign in"}
            </Link>

            <button
              type="button"
              onClick={() => openCheckout("monthly_30d")}
              className="btn-accent py-1.5 text-xs"
            >
              <QrCode className="h-3.5 w-3.5" />
              {isVi ? "Mua ngay" : "Buy Now"}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pt-14 pb-16 md:px-8 md:pt-20 md:pb-20">
        <div className="max-w-3xl space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--muted)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#D94A27] dark:bg-[#F06441]" />
            {isVi
              ? "Tự động Vietsub · Thuyết minh AI · Hẹn giờ đăng đa nền tảng"
              : "Auto Subtitles · AI Voiceover · Multi-Platform Scheduler"}
          </div>

          <h1 className="text-4xl font-bold tracking-[-0.035em] leading-[1.1] md:text-6xl">
            {isVi
              ? "Dán link video. Nhận ngay bản Vietsub thuyết minh sẵn sàng đăng."
              : "Paste a link. Get a dubbed, subtitled video ready to post."}
          </h1>

          <p className="max-w-2xl text-base leading-relaxed text-[var(--muted)] md:text-lg">
            {isVi
              ? "Từ Douyin, TikTok, YouTube Shorts, Facebook, Instagram đến X — Sub-Pilot tự tải HD không logo, dịch AI bám sát từng nhịp nói, lồng giọng thuyết minh phim miễn phí, chỉnh sửa video trực quan ngay trên trình duyệt và hẹn giờ đăng tự động."
              : "From Douyin, TikTok, YouTube Shorts, Facebook, Instagram, and X — download HD watermark-free, translate with word-level AI sync, add free neural voiceover, edit subtitles & video visually in your browser, and auto-schedule publishing."}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a href="#pricing" className="btn-accent px-5 py-2.5 text-sm">
              {isVi ? "Xem bảng giá (từ 5.000đ/ngày)" : "View Pricing (from 5,000đ/day)"}
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-md bg-[#0068FF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0055D4]"
            >
              <MessageCircle className="h-4 w-4" />
              {isVi ? `Liên hệ Zalo ${formatZaloDisplay(zaloPhone)}` : `Zalo ${formatZaloDisplay(zaloPhone)}`}
            </a>
            <Link href="/login" className="btn-secondary px-4 py-2.5 text-sm">
              {isVi ? "Đã có tài khoản? Đăng nhập" : "Already have an account?"}
            </Link>
          </div>
        </div>

        {/* Clean editorial stats strip */}
        <div className="mt-14 grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[var(--border)] border-y border-[var(--border)]">
          {[
            { k: "6+", v: isVi ? "Nền tảng hỗ trợ" : "Supported platforms" },
            { k: "24+", v: isVi ? "Giọng thuyết minh VI/EN" : "VI/EN neural voices" },
            { k: "CRF 18", v: isVi ? "Chất lượng xuất BT.709" : "BT.709 HD export" },
            { k: "5.000đ", v: isVi ? "Bắt đầu trải nghiệm / ngày" : "Daily trial starting price" },
          ].map((item) => (
            <div key={item.k} className="px-4 py-5 first:pl-0">
              <div className="font-mono text-2xl font-bold tracking-tight text-[var(--text)]">
                {item.k}
              </div>
              <div className="mt-1 text-xs text-[var(--muted)]">{item.v}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="border-t border-[var(--border)] bg-[var(--surface)]/60">
        <div className="mx-auto max-w-6xl px-4 py-16 md:px-8 space-y-10">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] md:text-3xl">
              {isVi ? "Mọi công cụ làm kênh video ngắn trong 1 nơi" : "Everything you need for short-form video"}
            </h2>
            <p className="text-sm text-[var(--muted)]">
              {isVi
                ? "Không cần cài FFmpeg, Python hay phần mềm dựng phim nặng máy — tất cả chạy ngay trên trình duyệt."
                : "No local installs or heavy video editors required — everything runs right in your browser."}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-5 space-y-2.5"
                >
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[#D94A27] dark:text-[#F06441]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">{f.title}</h3>
                  <p className="text-xs leading-relaxed text-[var(--muted)]">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="border-t border-[var(--border)]">
        <div className="mx-auto max-w-6xl px-4 py-16 md:px-8 space-y-10">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold tracking-[-0.025em] md:text-3xl">
                {isVi ? "Bảng giá linh hoạt" : "Simple, flexible pricing"}
              </h2>
              <p className="text-sm text-[var(--muted)]">
                {isVi
                  ? "Thanh toán nhanh qua VietQR · Kích hoạt qua Zalo trong vài phút · Không tự động trừ tiền."
                  : "Pay easily via VietQR · Activate via Zalo in minutes · No recurring auto-charges."}
              </p>
            </div>
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#0068FF] hover:underline"
            >
              {isVi
                ? `Cần gói riêng / doanh nghiệp? Nhắn Zalo ${formatZaloDisplay(zaloPhone)} →`
                : `Need a custom plan? Message Zalo ${formatZaloDisplay(zaloPhone)} →`}
            </a>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {PRICING_PLANS.map((plan) => (
              <div
                key={plan.id}
                className={`relative flex flex-col justify-between rounded-xl border p-5 space-y-5 ${
                  plan.popular
                    ? "border-[#D94A27] bg-[var(--bg)] shadow-[0_8px_30px_rgba(217,74,39,0.10)] dark:border-[#F06441]"
                    : "border-[var(--border)] bg-[var(--bg)]"
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text)]">
                        {isVi ? plan.nameVi : plan.nameEn}
                      </h3>
                      <p className="text-[11px] text-[var(--muted)]">
                        {plan.durationDays} {isVi ? "ngày sử dụng" : "days access"}
                      </p>
                    </div>
                    {(plan.badgeVi || plan.badgeEn) && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          plan.popular
                            ? "bg-[#D94A27] text-white"
                            : "bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]"
                        }`}
                      >
                        {isVi ? plan.badgeVi : plan.badgeEn}
                      </span>
                    )}
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-2xl font-bold tracking-tight text-[var(--text)]">
                      {plan.priceLabel}
                    </span>
                    <span className="text-xs text-[var(--muted)]">
                      {isVi ? plan.periodVi : plan.periodEn}
                    </span>
                  </div>

                  <ul className="space-y-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
                    {(isVi ? plan.featuresVi : plan.featuresEn).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    onClick={() => openCheckout(plan.id)}
                    className={plan.popular ? "btn-accent w-full py-2 text-xs" : "btn-primary w-full py-2 text-xs"}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    {isVi ? "Thanh toán VietQR" : "Pay with VietQR"}
                  </button>
                  <a
                    href={getZaloUrl(zaloPhone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary w-full py-2 text-xs"
                  >
                    <MessageCircle className="h-3.5 w-3.5 text-[#0068FF]" />
                    {isVi ? "Tư vấn qua Zalo" : "Ask on Zalo"}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-[var(--border)] bg-[var(--surface)]/50">
        <div className="mx-auto max-w-4xl px-4 py-16 md:px-8 space-y-8">
          <h2 className="text-2xl font-semibold tracking-[-0.025em]">
            {isVi ? "Câu hỏi thường gặp" : "Frequently asked questions"}
          </h2>
          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {faqs.map((item) => (
              <div key={item.q} className="py-4 space-y-1.5">
                <h3 className="text-sm font-semibold text-[var(--text)]">{item.q}</h3>
                <p className="text-sm leading-relaxed text-[var(--muted)]">{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[var(--border)]">
        <div className="mx-auto max-w-6xl space-y-2 px-4 py-6 text-xs text-[var(--muted)] md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>© 2026 Sub-Pilot · Trịnh Gia Bảo · Zalo: {formatZaloDisplay(zaloPhone)}</span>
            <div className="flex items-center gap-3">
              <Link href="/guide" className="hover:text-[var(--text)] transition-colors">
                {isVi ? "Hướng dẫn" : "Guide"}
              </Link>
              <span>·</span>
              <Link href="/terms" className="hover:text-[var(--text)] transition-colors">
                Terms of Service
              </Link>
              <span>·</span>
              <Link href="/privacy" className="hover:text-[var(--text)] transition-colors">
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
        </div>
      </footer>

      <VietQRModal open={qrOpen} initialPlanId={qrPlanId} onClose={() => setQrOpen(false)} />
    </div>
  );
}
