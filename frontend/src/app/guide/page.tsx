"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useApp } from "@/components/providers";

type ChannelGuideTab = "zernio" | "tiktok_mode1" | "tiktok_mode2" | "facebook";

export default function GuidePage() {
  const { locale, user } = useApp();
  const isVi = locale === "vi";
  const [channelTab, setChannelTab] = useState<ChannelGuideTab>("zernio");

  const faqs = isVi
    ? [
        {
          q: "Người khác mở cùng đường link web có xem được video hay kênh của tôi không?",
          a: "Không. Hệ thống bắt buộc đăng nhập và tách biệt 100% dữ liệu theo tài khoản (user_id). Toàn bộ API Key, OAuth Token và Cookies được mã hóa AES-256-GCM trước khi lưu.",
        },
        {
          q: "Video dài 15–30 phút có dịch được không?",
          a: "Được. Video dài hơn 100 câu thoại sẽ tự động chia thành từng lô <= 100 câu để gửi AI dịch nối tiếp (kèm 3 câu ngữ cảnh cuối lô trước), tránh lỗi quá tải hay hết thời gian chờ.",
        },
        {
          q: "Tại sao phụ đề khớp sát thời điểm nhân vật nói?",
          a: "Sub-Pilot dùng Groq Whisper ở chế độ nhận diện mốc theo từng từ (Word-Level Sync) và tự cắt câu tại khoảng lặng >= 0.55 giây để chữ chỉ hiện khi có giọng nói.",
        },
        {
          q: "Video lưu bao lâu và bấm Xóa có xóa trên lưu trữ đám mây không?",
          a: "Media tự động dọn dẹp sau 48 giờ. Khi bạn bấm nút Xóa trên web, hệ thống xóa ngay cả file video trên Backblaze B2 lẫn bản ghi trong Supabase.",
        },
      ]
    : [
        {
          q: "Can other visitors see my videos or channels?",
          a: "No. Sub-Pilot requires sign-in and isolates all data per account (user_id). Every API key, OAuth token, and cookie list is encrypted with AES-256-GCM.",
        },
        {
          q: "Can I process long 15–30 minute videos?",
          a: "Yes. Videos with more than 100 subtitle lines are automatically split into <=100-line batches with rolling context handoff so long videos finish cleanly.",
        },
        {
          q: "Why are subtitles synced tightly to speech?",
          a: "Sub-Pilot enables Groq Whisper word-level timestamps and splits across silences >= 0.55s so cues appear right when speech starts and disappear during pauses.",
        },
        {
          q: "How long are videos kept and what does Delete do?",
          a: "Files expire automatically after 48 hours. Clicking Delete immediately removes both the Backblaze B2 media files and the Supabase job record.",
        },
      ];

  return (
    <div className="max-w-3xl space-y-12 pb-10">
      {/* Direct Editorial Opening — No Marketing Hero Cage, No Eyebrow Pill */}
      <header className="space-y-4 border-b border-[var(--border)] pb-8">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
          {isVi ? "Hướng dẫn sử dụng Sub-Pilot" : "Sub-Pilot User Guide"}
        </h1>
        <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
          {isVi
            ? "Quy trình đầy đủ từ lúc tạo tài khoản riêng, dán link video đa nền tảng, chỉnh sửa phụ đề trực quan đến kết nối kênh TikTok / Facebook và hẹn giờ tự đăng."
            : "Complete walkthrough from creating your private workspace and pasting video links to fine-tuning subtitles and scheduling multi-platform posts."}
        </p>
        <div className="pt-1">
          <Link href={user ? "/" : "/login"} className="btn-primary">
            {user
              ? isVi
                ? "Mở trang Thêm nhanh"
                : "Open Quick Add"
              : isVi
                ? "Đăng ký / Đăng nhập"
                : "Sign up / Sign in"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Step 1 */}
      <section className="space-y-3 border-b border-[var(--border)] pb-8">
        <h2 className="text-base font-semibold text-[var(--text)]">
          {isVi ? "1. Tạo tài khoản và bảo mật dữ liệu riêng" : "1. Create your private account"}
        </h2>
        <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
          {isVi
            ? "Mỗi người dùng đăng ký một tài khoản độc lập bằng Email và mật khẩu. Hàng đợi video, bản dịch, kênh đăng và lịch hẹn của bạn được tách biệt hoàn toàn với người khác; mật khẩu băm scrypt và toàn bộ token/cookie kênh mã hóa AES-256-GCM."
            : "Each user registers an independent account with email and password. Your video queue, translations, channels, and schedules remain strictly isolated; passwords use scrypt and channel credentials use AES-256-GCM."}
        </p>
      </section>

      {/* Step 2 */}
      <section className="space-y-3 border-b border-[var(--border)] pb-8">
        <h2 className="text-base font-semibold text-[var(--text)]">
          {isVi ? "2. Dán link video từ 6 nền tảng" : "2. Paste links from 6 platforms"}
        </h2>
        <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
          {isVi
            ? "Tại trang Thêm nhanh, dán một hoặc nhiều link từ Douyin, TikTok, YouTube, Facebook, Instagram hoặc X (có thể dán nguyên đoạn chia sẻ có chữ thừa, hệ thống tự lọc sạch link)."
            : "On Quick Add, paste one or multiple links from Douyin, TikTok, YouTube, Facebook, Instagram, or X. Extra share text is stripped automatically."}
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--muted)] max-w-[65ch]">
          <li>
            <strong className="font-medium text-[var(--text)]">
              {isVi ? "Chọn ngôn ngữ đích: " : "Target language: "}
            </strong>
            {isVi ? "Tiếng Việt (VI) hoặc English (EN)." : "Vietnamese (VI) or English (EN)."}
          </li>
          <li>
            <strong className="font-medium text-[var(--text)]">
              {isVi ? "Chế độ che phụ đề gốc: " : "Source subtitle mode: "}
            </strong>
            {isVi
              ? "Chọn Nền hộp mờ 60% hoặc Làm mờ dải phụ đề nếu video gốc có sẵn chữ ở dưới; chọn Phụ đề sạch nếu video không có chữ cũ."
              : "Pick 60% Box Overlay or Blur Band to cover baked-in source captions, or Clean Outline when none exist."}
          </li>
        </ul>
      </section>

      {/* Step 3 */}
      <section className="space-y-3 border-b border-[var(--border)] pb-8">
        <h2 className="text-base font-semibold text-[var(--text)]">
          {isVi ? "3. Chỉnh sửa và Render trong Review Studio" : "3. Fine-tune and render in Review Studio"}
        </h2>
        <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
          {isVi
            ? "Khi job chuyển sang Chờ duyệt, bấm Mở Review để kiểm tra trước khi xuất video thành phẩm:"
            : "When a job reaches Waiting Review, click Open Review to inspect before rendering:"}
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-[var(--muted)] max-w-[65ch]">
          <li>
            {isVi
              ? "Phụ đề chạy đồng bộ real-time trên trình phát video (hỗ trợ cả khung 9:16 và 16:9). Bấm vào bất kỳ câu thoại nào để tua tới đúng giây đó."
              : "Subtitles sync live over the video player (9:16 and 16:9). Click any line to seek directly to its timestamp."}
          </li>
          <li>
            {isVi
              ? "Kéo thả khối phụ đề trực tiếp trên video để đặt đúng vị trí cần che; kéo hai mép trái/phải để nới rộng khung chữ, chỉnh font chữ, cỡ chữ và độ mờ hộp."
              : "Drag the subtitle overlay directly on the video to position it; resize box width, font family, font size, and opacity."}
          </li>
          <li>
            {isVi
              ? "Chọn một trong 3 caption AI gợi ý rồi bấm Duyệt & Render (FFmpeg CRF 18, chuẩn màu BT.709). Xong có thể tải MP4 về máy hoặc lên lịch đăng."
              : "Pick one of the 3 AI captions and click Approve & Render (FFmpeg CRF 18, BT.709). Download the final MP4 or schedule it."}
          </li>
        </ul>
      </section>

      {/* Step 4: Connected Segmented Channel Setup */}
      <section className="space-y-4 border-b border-[var(--border)] pb-8">
        <h2 className="text-base font-semibold text-[var(--text)]">
          {isVi ? "4. Kết nối kênh TikTok và Facebook của riêng bạn" : "4. Connect your TikTok and Facebook channels"}
        </h2>
        <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
          {isVi
            ? "Vào Cài đặt → Kênh đăng → Thêm kênh mới và chọn phương thức phù hợp:"
            : "Open Settings → Channels → Add new channel and choose your publishing mode:"}
        </p>

        {/* Clean underline selector — not a button wall */}
        <div className="flex flex-wrap gap-5 border-b border-[var(--border)]">
          {(
            [
              { id: "zernio", label: isVi ? "TikTok via Zernio (Khuyên dùng)" : "TikTok via Zernio" },
              { id: "tiktok_mode1", label: "TikTok Official API" },
              { id: "tiktok_mode2", label: "TikTok Cookies" },
              { id: "facebook", label: "Facebook Reels" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setChannelTab(item.id)}
              className={`border-b-2 pb-2 text-sm font-medium transition-colors duration-150 ${
                channelTab === item.id
                  ? "border-[#D94A27] text-[var(--text)] dark:border-[#F06441]"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="surface-muted p-4 text-sm text-[var(--muted)] leading-relaxed">
          {channelTab === "zernio" && (
            <ol className="list-decimal pl-5 space-y-1.5 max-w-[65ch]">
              <li>
                {isVi
                  ? "Tạo tài khoản miễn phí tại zernio.com (hỗ trợ miễn phí 2 kênh, tự đăng công khai kèm caption không cần TikTok Dev duyệt)."
                  : "Create a free account at zernio.com (2 free channels, auto public posts with caption without TikTok Dev review)."}
              </li>
              <li>
                {isVi
                  ? "Kết nối tài khoản TikTok trong Zernio rồi tạo một API Key."
                  : "Connect your TikTok account inside Zernio and generate an API Key."}
              </li>
              <li>
                {isVi
                  ? "Dán API Key vào Sub-Pilot (chế độ TikTok via Zernio) → bấm Tải kênh → chọn kênh và bấm Lưu."
                  : "Paste the API Key in Sub-Pilot (TikTok via Zernio) → click Load Accounts → select your account and Save."}
              </li>
            </ol>
          )}

          {channelTab === "tiktok_mode1" && (
            <ol className="list-decimal pl-5 space-y-1.5 max-w-[65ch]">
              <li>
                {isVi
                  ? "Chọn chế độ TikTok Official API (Mode 1) rồi bấm Kết nối TikTok 1-click (OAuth)."
                  : "Select TikTok Official API (Mode 1) and click Connect TikTok 1-click (OAuth)."}
              </li>
              <li>
                {isVi
                  ? "Nếu tài khoản có quyền video.publish, hệ thống tự đăng kèm caption; nếu chỉ có video.upload, video được đẩy an toàn vào mục Bản nháp trên app TikTok."
                  : "With video.publish scope, videos auto-post with caption; otherwise they upload safely to TikTok Inbox Drafts."}
              </li>
            </ol>
          )}

          {channelTab === "tiktok_mode2" && (
            <ol className="list-decimal pl-5 space-y-1.5 max-w-[65ch]">
              <li>
                {isVi
                  ? "Cài tiện ích Cookie-Editor trên Chrome/Edge → đăng nhập tiktok.com → Export as JSON."
                  : "Install Cookie-Editor on Chrome/Edge → sign in to tiktok.com → Export as JSON."}
              </li>
              <li>
                {isVi
                  ? "Dán JSON vào Sub-Pilot (có thể thêm Proxy dân cư VN nếu cần) → Lưu → bấm Kiểm tra Cookies."
                  : "Paste JSON into Sub-Pilot (optionally add a residential proxy) → Save → click Test Cookies."}
              </li>
              <li>
                {isVi
                  ? "Không bấm Đăng xuất trên trình duyệt sau khi xuất cookie (chỉ cần đóng tab)."
                  : "Never click Log out in your browser after exporting cookies (just close the tab)."}
              </li>
            </ol>
          )}

          {channelTab === "facebook" && (
            <ol className="list-decimal pl-5 space-y-1.5 max-w-[65ch]">
              <li>
                {isVi
                  ? "Lấy Facebook Page ID và Page Access Token (quyền pages_manage_posts, pages_read_engagement) từ Meta for Developers."
                  : "Get your Facebook Page ID and Page Access Token (pages_manage_posts, pages_read_engagement) from Meta for Developers."}
              </li>
              <li>
                {isVi
                  ? "Trong Sub-Pilot chọn nền tảng Facebook Reels → nhập Page ID & Token → bấm Lưu."
                  : "In Sub-Pilot select Facebook Reels → enter Page ID & Token → click Save."}
              </li>
            </ol>
          )}
        </div>
      </section>

      {/* Step 5 + FAQ */}
      <section className="space-y-6">
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "5. Lên lịch đăng tự động và câu hỏi thường gặp" : "5. Scheduling and FAQ"}
          </h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
            {isVi
              ? "Vào mục Lịch đăng → chọn video đã Sẵn sàng đăng (READY) → chọn kênh → chọn ngày giờ đăng (giờ Việt Nam) → bấm Lên lịch."
              : "Open Schedule → select a READY video → choose your channel and publish time → click Schedule."}
          </p>
        </div>

        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {faqs.map((item) => (
            <div key={item.q} className="py-4 space-y-1.5">
              <h3 className="text-sm font-semibold text-[var(--text)]">{item.q}</h3>
              <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">{item.a}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
