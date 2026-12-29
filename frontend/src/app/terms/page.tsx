"use client";

import React from "react";
import Link from "next/link";
import { useApp } from "@/components/providers";
import { DEFAULT_ZALO_PHONE, formatZaloDisplay, getZaloUrl } from "@/lib/plans";

export default function TermsPage() {
  const { locale, publicConfig } = useApp();
  const isVi = locale === "vi";
  const zaloPhone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;

  return (
    <div className="max-w-3xl space-y-10 pb-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
          {isVi ? "Điều khoản sử dụng (Terms of Service)" : "Terms of Service"}
        </h1>
        <p className="text-xs text-[var(--muted)]">
          {isVi
            ? "Cập nhật lần cuối: 29/12/2026 · Sub-Pilot (v0.0.4)"
            : "Last updated: December 29, 2026 · Sub-Pilot (v0.0.4)"}
        </p>
      </header>

      <div className="divide-y divide-[var(--border)] border-b border-[var(--border)]">
        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "1. Chấp nhận điều khoản" : "1. Acceptance of Terms"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Khi truy cập hoặc sử dụng Sub-Pilot (“Dịch vụ”), bạn đồng ý tuân thủ các điều khoản này cùng toàn bộ quy định pháp luật hiện hành và chính sách của các nền tảng liên kết (bao gồm TikTok, Meta/Facebook, YouTube, Instagram, Douyin và X)."
              : "By accessing or using Sub-Pilot (“the Service”), you agree to be bound by these Terms of Service, all applicable laws, and the policies of connected platforms (including TikTok, Meta/Facebook, YouTube, Instagram, Douyin, and X)."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi
              ? "2. Tài khoản thương mại, Gói cước & Thanh toán VietQR"
              : "2. Commercial Accounts, Plans & VietQR Payment"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Sub-Pilot không mở đăng ký tài khoản tự do công khai. Tài khoản được Admin cấp và kích hoạt sau khi bạn lựa chọn gói cước (1 ngày, 7 ngày, 30 ngày, 90 ngày hoặc gói thỏa thuận riêng) và hoàn tất thanh toán qua VietQR hoặc liên hệ Zalo. Mỗi gói có thời hạn sử dụng và hạn mức số video xử lý mỗi tháng (monthly_job_limit) riêng biệt; dịch vụ không tự động gia hạn hoặc tự động trừ tiền."
              : "Sub-Pilot does not offer open public self-registration. Accounts are provisioned and activated by the administrator after you select a plan (1-day, 7-day, 30-day, 90-day, or custom) and complete payment via VietQR or Zalo. Each plan carries a specific expiration date and monthly video processing quota; the Service does not auto-renew or auto-charge."}
          </p>
          <p className="max-w-[65ch]">
            {isVi
              ? "Bạn không được chia sẻ, bán lại hoặc dùng chung một tài khoản cho nhiều người nhằm lách hạn mức. Admin có quyền tạm khóa tài khoản nếu phát hiện hành vi lạm dụng hoặc vi phạm điều khoản."
              : "You may not share, resell, or redistribute account credentials to bypass usage quotas. We reserve the right to suspend accounts involved in abuse or policy violations."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "3. Gia hạn & Chính sách hoàn tiền" : "3. Renewals & Refunds"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Khi hết hạn hoặc dùng hết hạn mức video tháng, bạn vẫn có thể đăng nhập để xem lại thông tin cần thiết sau khi gia hạn qua VietQR/Zalo. Do đặc thù chi phí hạ tầng AI & máy chủ đã phát sinh ngay khi kích hoạt tài khoản, các gói đã kích hoạt không hoàn tiền sau khi đã sử dụng, trừ trường hợp lỗi kỹ thuật kéo dài từ phía hệ thống không thể khắc phục."
              : "When your plan expires or reaches its monthly quota, you can renew anytime via VietQR/Zalo to restore processing. Because AI and cloud compute costs are incurred immediately upon activation, activated plans are generally non-refundable once used, except in cases of prolonged unresolvable system outages."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "4. Nội dung người dùng & Trách nhiệm bản quyền" : "4. User Content & Copyright Responsibility"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Sub-Pilot cung cấp công cụ hỗ trợ tải video, tách/dịch phụ đề AI, tạo thuyết minh AI (Edge Neural TTS), chỉnh sửa Review Studio và hẹn giờ đăng bài. Bạn hoàn toàn chịu trách nhiệm đảm bảo mọi video, âm thanh, bản dịch và caption bạn xử lý hoặc đăng tải đều tuân thủ luật bản quyền và quy chuẩn cộng đồng của nền tảng đích."
              : "Sub-Pilot provides tools for video downloading, AI subtitle transcription/translation, neural voiceover generation (Edge Neural TTS), Review Studio editing, and scheduled publishing. You remain solely responsible for ensuring that all media, translations, voiceovers, and captions you process or publish comply with copyright laws and destination platform rules."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "5. Tích hợp bên thứ ba" : "5. Third-Party Integrations"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Khi bạn kết nối kênh TikTok (qua Official API, Zernio hoặc Cookies Playwright) hoặc Facebook Reels, Sub-Pilot chỉ thực hiện đúng các thao tác bạn chủ động cấu hình và lên lịch. Bạn có thể thu hồi quyền truy cập hoặc xóa kênh kết nối bất cứ lúc nào trong mục Cài đặt."
              : "When you connect a TikTok channel (via Official API, Zernio, or Playwright cookies) or Facebook Reels, Sub-Pilot only executes actions you explicitly configure and schedule. You may revoke access or delete any connected channel anytime in Settings."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "6. Giới hạn trách nhiệm & Liên hệ hỗ trợ" : "6. Disclaimer & Contact"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Dịch vụ được cung cấp theo hiện trạng (“as is”) và có thể bị gián đoạn tạm thời do bảo trì hoặc thay đổi từ bên thứ ba (như Groq, Google Gemini, Microsoft Edge TTS, TikTok, Meta hoặc nguồn tải video). Mọi thắc mắc, kích hoạt tài khoản hoặc yêu cầu hỗ trợ, vui lòng liên hệ:"
              : "The Service is provided “as is” and may experience temporary interruptions due to maintenance or third-party changes (such as Groq, Google Gemini, Microsoft Edge TTS, TikTok, Meta, or upstream video sources). For questions, activation, or support, contact:"}
          </p>
          <p className="max-w-[65ch] text-[var(--text)]">
            {isVi ? "Quản trị viên:" : "Operator:"} <strong>Trịnh Gia Bảo (gbao86)</strong> · Zalo:{" "}
            <a
              href={getZaloUrl(zaloPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[#0068FF] underline underline-offset-2"
            >
              {formatZaloDisplay(zaloPhone)}
            </a>{" "}
            · Email:{" "}
            <a
              href="mailto:tiktokthu10@gmail.com"
              className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
            >
              tiktokthu10@gmail.com
            </a>
            .
          </p>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted)]">
        <Link href="/privacy" className="hover:text-[var(--text)] transition-colors duration-150">
          {isVi ? "Chính sách bảo mật" : "Privacy Policy"}
        </Link>
        <span>·</span>
        <Link href="/guide" className="hover:text-[var(--text)] transition-colors duration-150">
          {isVi ? "Hướng dẫn sử dụng" : "User Guide"}
        </Link>
        <span>·</span>
        <Link href="/" className="hover:text-[var(--text)] transition-colors duration-150">
          {isVi ? "Quay lại Sub-Pilot" : "Back to Sub-Pilot"}
        </Link>
      </div>
    </div>
  );
}
