"use client";

import React from "react";
import Link from "next/link";
import { useApp } from "@/components/providers";
import { DEFAULT_ZALO_PHONE, formatZaloDisplay, getZaloUrl } from "@/lib/plans";

export default function PrivacyPage() {
  const { locale, publicConfig } = useApp();
  const isVi = locale === "vi";
  const zaloPhone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;

  return (
    <div className="max-w-3xl space-y-10 pb-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
          {isVi ? "Chính sách bảo mật (Privacy Policy)" : "Privacy Policy"}
        </h1>
        <p className="text-xs text-[var(--muted)]">
          {isVi
            ? "Cập nhật lần cuối: 30/12/2026 · Sub-Pilot (v0.0.6)"
            : "Last updated: December 30, 2026 · Sub-Pilot (v0.0.6)"}
        </p>
      </header>

      <div className="divide-y divide-[var(--border)] border-b border-[var(--border)]">
        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "1. Dữ liệu chúng tôi thu thập" : "1. Data We Collect"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Khi tài khoản của bạn được kích hoạt và bạn kết nối kênh TikTok, Zernio hoặc Facebook, Sub-Pilot chỉ lưu trữ các thông tin cần thiết để vận hành dịch vụ: email, tên hiển thị, mật khẩu đã băm, thông tin gói/thời hạn/số video đã xử lý trong tháng, cùng token/cookie hoặc mã kênh ở mức tối thiểu. Chúng tôi tuyệt đối không bán, cho thuê hoặc chia sẻ dữ liệu cá nhân của bạn cho bên thứ ba vì mục đích quảng cáo."
              : "When your account is activated and you connect a TikTok, Zernio, or Facebook channel, Sub-Pilot stores only the data necessary to operate the Service: email, display name, hashed password, plan/expiration/monthly usage counts, and minimal required tokens, cookies, or channel identifiers. We never sell, rent, or share your personal data for advertising."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "2. Xử lý AI & Dịch vụ bên thứ ba" : "2. AI & Third-Party Processing"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Để thực hiện tính năng nhận diện giọng nói, dịch phụ đề, tạo caption và lồng giọng thuyết minh, nội dung âm thanh/văn bản từ video bạn gửi sẽ được chuyển tới các nhà cung cấp kỹ thuật gồm Groq (Whisper & LLM), Google Gemini / OpenRouter / NVIDIA NIM / GitHub Models (dịch thuật dự phòng) và Microsoft Edge Neural TTS (đọc thuyết minh). Dữ liệu chỉ được gửi đúng khi bạn chủ động tạo job hoặc nghe thử giọng."
              : "To perform speech-to-text, subtitle translation, captioning, and AI voiceover, audio or text extracted from videos you submit is processed via Groq (Whisper & LLM), Google Gemini / OpenRouter / NVIDIA NIM / GitHub Models (translation fallbacks), and Microsoft Edge Neural TTS (voiceover). Data is transmitted strictly when you initiate a job or voice preview."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "3. Bảo mật thanh toán VietQR" : "3. VietQR Payment Privacy"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Giao dịch mua gói/gia hạn qua VietQR được thực hiện trực tiếp trên ứng dụng ngân hàng hoặc ví điện tử của bạn. Sub-Pilot không bao giờ thu thập, yêu cầu hoặc lưu trữ số thẻ ngân hàng, mật khẩu Internet Banking hay mã OTP của bạn."
              : "Plan purchases and renewals via VietQR take place directly inside your banking or e-wallet app. Sub-Pilot never collects, requests, or stores bank card numbers, banking passwords, or OTP codes."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "4. Mã hóa, Bảo mật & Cô lập dữ liệu" : "4. Security, Encryption & Isolation"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Mật khẩu được băm bằng scrypt kèm salt ngẫu nhiên, phiên đăng nhập dùng JWT ký HS256, và toàn bộ OAuth token, API key, cookie trình duyệt đều được mã hóa ở trạng thái nghỉ bằng AES-256-GCM. Mọi video, kênh đăng và lịch hẹn đều được cô lập nghiêm ngặt theo từng tài khoản (user_id) — người dùng khác không thể xem hoặc tác động vào dữ liệu của bạn."
              : "Passwords are hashed with scrypt using random salts, sessions use HS256-signed JWTs, and every OAuth token, API key, and session cookie is encrypted at rest with AES-256-GCM. All videos, channels, and schedules are strictly isolated per user account (user_id) and inaccessible to other users."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "5. Lưu trữ media tạm thời" : "5. Temporary Media Retention"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Video gốc, video thành phẩm và ảnh chụp lỗi đăng bài được lưu tạm trên kho lưu trữ riêng tư (Backblaze B2 / S3) chỉ để phục vụ xem trước, render và tải lên nền tảng đích. Các file media sẽ tự động bị xóa sau 48 giờ (hoặc xóa ngay lập tức khi bạn bấm xóa job trong hàng đợi)."
              : "Raw videos, rendered MP4 outputs, and error screenshots are stored temporarily in private object storage (Backblaze B2 / S3) solely for previewing, rendering, and publishing. Media files are automatically deleted after 48 hours, or immediately when you delete a job."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "6. Quyền xóa dữ liệu & Liên hệ" : "6. Data Deletion & Contact"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Bạn có thể tự đổi mật khẩu trong mục Cài đặt, cũng như tự xóa kênh kết nối, lịch đăng hoặc từng video bất cứ lúc nào ngay trên giao diện Sub-Pilot (dữ liệu và file media liên quan sẽ bị xóa vĩnh viễn). Để yêu cầu xóa toàn bộ tài khoản hoặc giải đáp thắc mắc về quyền riêng tư, vui lòng liên hệ:"
              : "You can change your password in Settings and delete any connected channel, scheduled post, or video job directly in Sub-Pilot at any time (permanently removing credentials and media). To request full account deletion or ask privacy questions, contact:"}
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
        <Link href="/terms" className="hover:text-[var(--text)] transition-colors duration-150">
          {isVi ? "Điều khoản sử dụng" : "Terms of Service"}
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
