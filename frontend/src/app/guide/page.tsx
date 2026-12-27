"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Film,
  HelpCircle,
  Link2,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useApp } from "@/components/providers";

type ChannelGuideTab = "zernio" | "tiktok_mode1" | "tiktok_mode2" | "facebook";

export default function GuidePage() {
  const { locale, user } = useApp();
  const isVi = locale === "vi";
  const [channelTab, setChannelTab] = useState<ChannelGuideTab>("zernio");

  const steps = isVi
    ? [
        { id: "step-1", num: "01", title: "Tạo tài khoản riêng", icon: UserCheck },
        { id: "step-2", num: "02", title: "Dán link video", icon: PlusCircle },
        { id: "step-3", num: "03", title: "Chỉnh sub & Render", icon: Film },
        { id: "step-4", num: "04", title: "Kết nối kênh đăng", icon: Link2 },
        { id: "step-5", num: "05", title: "Hẹn giờ & FAQ", icon: CalendarClock },
      ]
    : [
        { id: "step-1", num: "01", title: "Create Account", icon: UserCheck },
        { id: "step-2", num: "02", title: "Paste Video Link", icon: PlusCircle },
        { id: "step-3", num: "03", title: "Review & Render", icon: Film },
        { id: "step-4", num: "04", title: "Connect Channels", icon: Link2 },
        { id: "step-5", num: "05", title: "Schedule & FAQ", icon: CalendarClock },
      ];

  const faqs = isVi
    ? [
        {
          q: "Người khác vào cùng đường link web có xem được video hay kênh của tôi không?",
          a: "Không. Sub-Pilot yêu cầu đăng nhập và tách biệt 100% dữ liệu theo tài khoản (user_id). Toàn bộ API Key, OAuth Token và Cookies của bạn đều được mã hóa AES-256-GCM trước khi lưu cơ sở dữ liệu.",
        },
        {
          q: "Video dài 15–30 phút có dịch được không?",
          a: "Được. Hệ thống tự động chia nhỏ phụ đề thành từng lô <= 100 câu để gửi AI dịch nối tiếp (giữ nguyên ngữ cảnh xưng hô giữa các lô), nên cả clip 15 giây lẫn phim dài đều chạy mượt mà không bị quá tải.",
        },
        {
          q: "Tại sao phụ đề hiển thị khớp sát lời nói nhân vật?",
          a: "Sub-Pilot dùng Groq Whisper chế độ nhận diện mốc thời gian theo từng từ (Word-Level Sync) và tự cắt câu khi nhân vật im lặng >= 0.55 giây, tránh tình trạng chữ nhảy sớm hoặc treo quá lâu.",
        },
        {
          q: "Video lưu trên hệ thống bao lâu? Bấm xóa có mất thật không?",
          a: "Video thành phẩm được lưu tối đa 48 giờ rồi tự động dọn dẹp để tối ưu dung lượng. Khi bạn bấm nút Xóa (thùng rác) trên web, hệ thống sẽ xóa ngay cả file video trên lưu trữ đám mây lẫn bản ghi trong cơ sở dữ liệu.",
        },
      ]
    : [
        {
          q: "Can other visitors see my videos or connected channels?",
          a: "No. Sub-Pilot enforces user authentication with strict per-user (user_id) isolation. All channel API keys, OAuth tokens, and cookies are encrypted with AES-256-GCM.",
        },
        {
          q: "Can I translate long 15–30 minute videos?",
          a: "Yes. Videos with more than 100 subtitle lines are automatically split into <=100-line batches with rolling context handoff so long videos translate smoothly without timeouts.",
        },
        {
          q: "Why are subtitles synced tightly to speech?",
          a: "Sub-Pilot uses Groq Whisper word-level timestamps and automatic silence splitting (>=0.55s) so subtitles appear right when speech starts and hide during pauses.",
        },
        {
          q: "How long are videos stored and what does Delete do?",
          a: "Rendered media is retained for up to 48 hours before automatic cleanup. Clicking Delete immediately removes both the cloud video files and the database record.",
        },
      ];

  return (
    <div className="space-y-8 pb-8">
      {/* Hero Banner */}
      <section className="surface-card overflow-hidden p-6 md:p-8 bg-gradient-to-br from-indigo-50/90 via-white to-sky-50/70 dark:from-indigo-950/30 dark:via-[#151820] dark:to-sky-950/20">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/90 px-3 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
              <BookOpen className="h-3.5 w-3.5" />
              {isVi ? "Hướng dẫn cho người mới bắt đầu" : "Beginner's Quick-Start Guide"}
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {isVi
                ? "Làm chủ Sub-Pilot chỉ trong 5 phút"
                : "Master Sub-Pilot in 5 Minutes"}
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {isVi
                ? "Từ lúc dán link Douyin / TikTok / YouTube / Facebook / Instagram / X đến khi xuất video HD kèm phụ đề tiếng Việt chuẩn nhịp và hẹn giờ tự đăng lên kênh của riêng bạn."
                : "From pasting a link from Douyin, TikTok, YouTube, Facebook, Instagram, or X to exporting HD subtitled videos and auto-publishing to your own channels."}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            {user ? (
              <Link href="/" className="btn-primary">
                <Sparkles className="h-4 w-4" />
                {isVi ? "Bắt đầu tạo video ngay" : "Start Creating Now"}
              </Link>
            ) : (
              <Link href="/login" className="btn-primary">
                <UserCheck className="h-4 w-4" />
                {isVi ? "Đăng ký / Đăng nhập" : "Sign Up / Sign In"}
              </Link>
            )}
          </div>
        </div>

        {/* 5-step jump bar */}
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="flex items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-white/90 p-3 text-left transition hover:border-indigo-300 hover:shadow-subtle dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-indigo-700"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="font-mono text-[10px] font-semibold text-indigo-600 dark:text-indigo-400">
                    {isVi ? `BƯỚC ${s.num}` : `STEP ${s.num}`}
                  </div>
                  <div className="truncate text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    {s.title}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* STEP 1 */}
      <section id="step-1" className="surface-card p-6 space-y-4 scroll-mt-20">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
            01
          </span>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {isVi ? "Đăng ký tài khoản & Không gian làm việc riêng tư" : "Create Account & Private Workspace"}
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 text-sm text-zinc-600 dark:text-zinc-400">
          <div className="space-y-2">
            <p>
              {isVi
                ? "Sub-Pilot được thiết kế cho nhiều người dùng độc lập. Mỗi người tự tạo 1 tài khoản bằng Email & Mật khẩu tại trang Đăng nhập."
                : "Sub-Pilot is built for multiple independent users. Create your own account with Email & Password on the Sign In page."}
            </p>
            <ul className="space-y-1.5 text-xs">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  {isVi
                    ? "Hàng đợi video, bản dịch, kênh TikTok/Facebook và lịch đăng của bạn chỉ hiển thị với riêng bạn."
                    : "Your video queue, translations, channels, and schedules are visible only to you."}
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                <span>
                  {isVi
                    ? "Mật khẩu được băm bằng scrypt và toàn bộ Token/Cookie kênh được mã hóa AES-256-GCM."
                    : "Passwords are hashed with scrypt and all channel tokens/cookies are encrypted with AES-256-GCM."}
                </span>
              </li>
            </ul>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <div className="font-semibold text-emerald-900 dark:text-emerald-200">
                {isVi ? "An toàn dữ liệu cá nhân" : "Privacy by Design"}
              </div>
              <p className="text-emerald-800/90 dark:text-emerald-300/80 leading-relaxed">
                {isVi
                  ? "Người lạ mở đường link web sẽ chỉ thấy màn hình Đăng nhập và Trang Hướng dẫn này — tuyệt đối không thể xem hay thao tác dữ liệu của tài khoản khác."
                  : "Unauthenticated visitors only see the Sign In screen and this Guide — they can never view or modify any user's data."}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* STEP 2 */}
      <section id="step-2" className="surface-card p-6 space-y-4 scroll-mt-20">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
            02
          </span>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {isVi ? "Thêm nhanh video từ 6 nền tảng" : "Quick Add Videos from 6 Platforms"}
          </h2>
        </div>

        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {isVi
            ? "Tại trang Thêm nhanh (/), bạn chỉ cần sao chép đường link video và dán vào ô nhập liệu (hỗ trợ cả chế độ 1 link và Hàng loạt nhiều dòng)."
            : "On the Quick Add page (/), paste one or multiple video links (supports both Single URL and Batch mode)."}
        </p>

        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              {isVi ? "1. Chọn nguồn video" : "1. Select Video Source"}
            </div>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {isVi
                ? "Để Auto hoặc chọn đích danh Douyin, TikTok, YouTube, Facebook, Instagram, X. Bạn có thể dán nguyên đoạn chia sẻ tiếng Trung từ app Douyin — tool tự lọc sạch link."
                : "Keep Auto or pick Douyin, TikTok, YouTube, Facebook, Instagram, or X. Chinese share text from Douyin is stripped automatically."}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              {isVi ? "2. Ngôn ngữ & Che sub gốc" : "2. Language & Hardsub Mode"}
            </div>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {isVi
                ? "Chọn Tiếng Việt (VI) hoặc English (EN). Nếu video gốc có chữ Trung ở dưới, chọn Nền hộp mờ 60% hoặc Làm mờ dải phụ đề để đè kín chữ cũ."
                : "Pick Vietnamese (VI) or English (EN). For videos with baked-in source captions, choose 60% Box Overlay or Blur Band."}
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5">
            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
              {isVi ? "3. Theo dõi trạng thái" : "3. Track Pipeline Progress"}
            </div>
            <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {isVi
                ? "Job chạy qua: Đang tải → Nhận diện giọng nói → Đang dịch AI → Chờ duyệt. Khi hiện màu vàng Chờ duyệt, bấm Mở Review."
                : "Jobs progress through Downloading → Transcribing → Translating → Waiting Review. Click Open Review when ready."}
            </p>
          </div>
        </div>
      </section>

      {/* STEP 3 */}
      <section id="step-3" className="surface-card p-6 space-y-4 scroll-mt-20">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
            03
          </span>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {isVi ? "Chỉnh sửa chuyên nghiệp trong Review Studio" : "Fine-Tune & Render in Review Studio"}
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-2 text-xs text-zinc-600 dark:text-zinc-400">
          <ul className="space-y-2.5">
            <li className="flex items-start gap-2">
              <ArrowRight className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {isVi ? "Xem trước Real-Time (9:16 & 16:9): " : "Real-Time Preview (9:16 & 16:9): "}
                </strong>
                {isVi
                  ? "Phụ đề chạy khớp từng giây trên video. Bấm vào bất kỳ dòng chữ nào ở cột phải để tua video tới đúng câu đó."
                  : "Subtitles sync live on top of the video. Click any line on the right to jump straight to that timestamp."}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ArrowRight className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {isVi ? "Kéo thả vị trí & Co giãn khung box: " : "Drag Position & Resize Box: "}
                </strong>
                {isVi
                  ? "Giữ chuột kéo thẳng khối phụ đề trên màn hình video để che chuẩn chỗ chữ gốc; kéo 2 mép trái/phải để nới rộng hoặc thu gọn hộp chữ."
                  : "Drag the subtitle overlay directly on the video to cover original captions; drag left/right handles to adjust width."}
              </span>
            </li>
            <li className="flex items-start gap-2">
              <ArrowRight className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
              <span>
                <strong className="text-zinc-900 dark:text-zinc-100">
                  {isVi ? "Font chữ, Cỡ chữ & Caption AI: " : "Fonts, Size & AI Captions: "}
                </strong>
                {isVi
                  ? "Đổi font (Be Vietnam Pro, Montserrat...), cỡ chữ (24–96px), độ mờ nền hộp, chọn 1 trong 3 caption + hashtag gợi ý sẵn."
                  : "Switch fonts (Be Vietnam Pro, Montserrat...), font size (24–96px), box opacity, and pick from 3 AI-generated captions."}
              </span>
            </li>
          </ul>

          <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/20 space-y-2">
            <div className="font-semibold text-indigo-900 dark:text-indigo-200">
              {isVi ? "Xuất video HD chuẩn giữ chân người xem" : "High-Retention HD Export"}
            </div>
            <p className="leading-relaxed">
              {isVi
                ? "Bấm Duyệt & Render → hệ thống dùng FFmpeg (-crf 18, giữ chuẩn màu BT.709, giữ nguyên FPS gốc và copy âm thanh AAC) để ghép sub cứng vào video. Khi chuyển sang trạng thái Sẵn sàng đăng (READY), bạn có thể tải file MP4 về máy hoặc qua trang Lịch đăng để hẹn giờ."
                : "Click Approve & Render to burn crisp subtitles with FFmpeg (CRF 18, BT.709 color, native FPS, AAC copy). Once READY, download the MP4 or schedule it."}
            </p>
          </div>
        </div>
      </section>

      {/* STEP 4: CHANNEL CONNECTION TABS */}
      <section id="step-4" className="surface-card p-6 space-y-4 scroll-mt-20">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
            04
          </span>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {isVi ? "Kết nối kênh TikTok & Facebook của riêng bạn" : "Connect Your Own TikTok & Facebook Channels"}
          </h2>
        </div>

        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {isVi
            ? "Vào mục Cài đặt → Kênh đăng → Thêm kênh mới. Chọn 1 trong 4 phương thức dưới đây tùy nền tảng bạn muốn đăng:"
            : "Go to Settings → Channels → Add New Channel. Pick one of the 4 connection methods below:"}
        </p>

        {/* Channel guide tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                id: "zernio",
                label: isVi ? "TikTok via Zernio (Khuyên dùng)" : "TikTok via Zernio (Recommended)",
              },
              {
                id: "tiktok_mode1",
                label: isVi ? "TikTok Mode 1 (API Chính thức)" : "TikTok Mode 1 (Official API)",
              },
              {
                id: "tiktok_mode2",
                label: isVi ? "TikTok Mode 2 (Cookies)" : "TikTok Mode 2 (Cookies)",
              },
              {
                id: "facebook",
                label: "Facebook Reels (Graph API)",
              },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setChannelTab(item.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                channelTab === item.id
                  ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 md:p-5 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300 space-y-2.5">
          {channelTab === "zernio" && (
            <>
              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                {isVi
                  ? "TikTok 3rd-Party API (Zernio) — Tự đăng công khai kèm Caption, Free 2 kênh"
                  : "TikTok 3rd-Party API (Zernio) — Auto Public Post with Caption (Free 2 channels)"}
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                <li>
                  {isVi
                    ? "Đăng ký tài khoản miễn phí tại zernio.com (hỗ trợ miễn phí 2 kênh, đã được TikTok duyệt sẵn Production)."
                    : "Create a free account at zernio.com (2 free channels, pre-approved for TikTok Production)."}
                </li>
                <li>
                  {isVi
                    ? "Trong Zernio, kết nối tài khoản TikTok của bạn → vào mục API Keys để tạo 1 API Key."
                    : "Connect your TikTok account inside Zernio → create an API Key."}
                </li>
                <li>
                  {isVi
                    ? "Quay lại Sub-Pilot → Cài đặt → Thêm kênh mới → chọn Nền tảng TikTok → chế độ TikTok 3rd-Party API (Zernio) → dán API Key → bấm Tải kênh → chọn kênh và bấm Lưu."
                    : "In Sub-Pilot → Settings → Add Channel → select TikTok → Zernio API → paste API Key → click Load Accounts → Save."}
                </li>
              </ol>
            </>
          )}

          {channelTab === "tiktok_mode1" && (
            <>
              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                {isVi
                  ? "TikTok Mode 1 (Official API) — Kết nối 1-click OAuth, an toàn 100%"
                  : "TikTok Mode 1 (Official API) — 1-Click OAuth, Zero Ban Risk"}
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                <li>
                  {isVi
                    ? "Vào Cài đặt → Thêm kênh mới → chọn TikTok → chế độ TikTok API (Mode 1)."
                    : "Go to Settings → Add Channel → select TikTok → TikTok API (Mode 1)."}
                </li>
                <li>
                  {isVi
                    ? "Bấm nút Kết nối TikTok 1-click (OAuth) và xác nhận cấp quyền trên trang TikTok."
                    : "Click Connect TikTok 1-click (OAuth) and authorize your account."}
                </li>
                <li>
                  {isVi
                    ? "Nếu app đã có quyền video.publish, hệ thống sẽ tự đăng kèm caption; nếu chỉ có video.upload, video sẽ được đẩy an toàn vào mục Bản nháp (Inbox Drafts) trên app TikTok điện thoại."
                    : "With video.publish scope, videos auto-post with caption; otherwise they upload safely to your TikTok Inbox Drafts."}
                </li>
              </ol>
            </>
          )}

          {channelTab === "tiktok_mode2" && (
            <>
              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                {isVi
                  ? "TikTok Mode 2 (Playwright + Cookies) — Tự động 100% qua TikTok Studio Web"
                  : "TikTok Mode 2 (Playwright + Cookies) — Automated TikTok Studio Web"}
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                <li>
                  {isVi
                    ? "Cài tiện ích Cookie-Editor trên Chrome/Edge → đăng nhập tiktok.com → bấm Export → Export as JSON."
                    : "Install Cookie-Editor on Chrome/Edge → log into tiktok.com → Export → Export as JSON."}
                </li>
                <li>
                  {isVi
                    ? "Dán đoạn JSON vào ô Cookies trên Sub-Pilot (có thể thêm Proxy dân cư VN nếu chạy trên server Mỹ) → Lưu → bấm Test Cookies để kiểm tra."
                    : "Paste the JSON into Sub-Pilot (optionally add a residential proxy) → Save → click Test Cookies."}
                </li>
                <li>
                  {isVi
                    ? "Lưu ý: Không bấm Đăng xuất (Log out) trên trình duyệt sau khi xuất cookie (chỉ cần đóng tab)."
                    : "Note: Never click Log out on the browser after exporting cookies (simply close the tab)."}
                </li>
              </ol>
            </>
          )}

          {channelTab === "facebook" && (
            <>
              <div className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                {isVi
                  ? "Facebook Reels — Đăng thẳng lên Fanpage bằng Meta Graph API"
                  : "Facebook Reels — Direct Page Publishing via Meta Graph API"}
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
                <li>
                  {isVi
                    ? "Lấy Facebook Page ID của Fanpage bạn quản lý và tạo Page Access Token (có quyền pages_manage_posts, pages_read_engagement) từ Meta for Developers."
                    : "Obtain your Facebook Page ID and a Page Access Token (with pages_manage_posts, pages_read_engagement) from Meta for Developers."}
                </li>
                <li>
                  {isVi
                    ? "Vào Cài đặt → Thêm kênh mới → chọn Nền tảng Facebook Reels → nhập Page ID & Page Access Token → Lưu."
                    : "Go to Settings → Add Channel → select Facebook Reels → enter Page ID & Page Access Token → Save."}
                </li>
              </ol>
            </>
          )}
        </div>
      </section>

      {/* STEP 5 + FAQ */}
      <section id="step-5" className="surface-card p-6 space-y-5 scroll-mt-20">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
            05
          </span>
          <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
            {isVi ? "Lên lịch tự động đăng & Câu hỏi thường gặp (FAQ)" : "Auto-Schedule & Frequently Asked Questions"}
          </h2>
        </div>

        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {isVi
            ? "Sau khi video chuyển sang trạng thái Sẵn sàng đăng (READY), vào tab Lịch đăng → chọn video → chọn kênh → chỉnh lại caption nếu muốn → chọn ngày giờ đăng (giờ Việt Nam) → bấm Lên lịch. Đến đúng giờ hẹn, hệ thống tự động đăng và báo kết quả."
            : "Once a video is READY, open Schedule → pick the video & channel → customize caption & publish time → click Schedule. The cloud worker publishes automatically when due."}
        </p>

        <div className="grid gap-3 md:grid-cols-2">
          {faqs.map((item) => (
            <div
              key={item.q}
              className="rounded-xl border border-zinc-200/80 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-1.5"
            >
              <div className="flex items-start gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                <HelpCircle className="h-4 w-4 text-indigo-500 shrink-0 mt-0.5" />
                <span>{item.q}</span>
              </div>
              <p className="pl-6 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {item.a}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
