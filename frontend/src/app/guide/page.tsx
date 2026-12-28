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
              ? "Kéo thả khối phụ đề trực tiếp trên video để đặt đúng vị trí cần che (tự hút vào trục giữa X = 50% kiểu CapCut); kéo hai mép trái/phải để nới rộng khung chữ, chỉnh font chữ, cỡ chữ và độ mờ hộp."
              : "Drag the subtitle overlay directly on the video to position it (auto-snaps to center X = 50% like CapCut); resize box width, font family, font size, and opacity."}
          </li>
          <li>
            {isVi
              ? "Tùy chọn bật Thuyết minh AI (Edge Neural TTS) miễn phí 100%, không giới hạn: chọn giọng Tiếng Việt/Anh, chọn phong cách thuyết minh phim, bấm Nghe thử trực tiếp và chỉnh âm lượng tiếng gốc (Audio Ducking)."
              : "Optionally enable free unlimited AI Voiceover (Edge Neural TTS): pick a VI/EN voice and narration preset, preview directly, and adjust original audio ducking."}
          </li>
          <li>
            {isVi
              ? "Chọn một trong 3 caption AI gợi ý rồi bấm Duyệt & Render (FFmpeg CRF 18, chuẩn màu BT.709). Xong có thể tải MP4 về máy hoặc lên lịch đăng."
              : "Pick one of the 3 AI captions and click Approve & Render (FFmpeg CRF 18, BT.709). Download the final MP4 or schedule it."}
          </li>
        </ul>
      </section>

      {/* Step 4: Beginner-Friendly Channel Setup */}
      <section className="space-y-6 border-b border-[var(--border)] pb-8">
        <div className="space-y-2">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "4. Kết nối kênh TikTok và Facebook của riêng bạn" : "4. Connect your TikTok and Facebook channels"}
          </h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
            {isVi
              ? "Để Sub-Pilot tự động đăng video lên kênh của bạn, vào Cài đặt → Kênh đăng → Thêm kênh mới rồi chọn 1 trong 4 cách dưới đây. Nếu mới dùng lần đầu, hãy chọn TikTok via Zernio vì dễ nhất và không cần kiến thức kỹ thuật."
              : "To let Sub-Pilot post to your channels, open Settings → Channels → Add new channel and choose one of the 4 methods below. If you are new, start with TikTok via Zernio."}
          </p>
        </div>

        {/* Comparison Table: Which method should I pick? */}
        <div className="overflow-x-auto border-y border-[var(--border)]">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--muted)]">
                <th className="py-2.5 pr-4">{isVi ? "Phương thức" : "Method"}</th>
                <th className="py-2.5 px-4">{isVi ? "Phù hợp với" : "Best for"}</th>
                <th className="py-2.5 px-4">{isVi ? "Độ khó" : "Difficulty"}</th>
                <th className="py-2.5 pl-4">{isVi ? "Khả năng đăng" : "Posting behavior"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-xs text-[var(--muted)]">
              <tr>
                <td className="py-3 pr-4 font-semibold text-[var(--text)]">TikTok via Zernio</td>
                <td className="py-3 px-4">
                  {isVi ? "Người mới (Khuyên dùng, miễn phí 2 kênh)" : "Beginners (Recommended, 2 free channels)"}
                </td>
                <td className="py-3 px-4">{isVi ? "Rất dễ (~2 phút)" : "Very easy (~2 min)"}</td>
                <td className="py-3 pl-4">
                  {isVi ? "Tự đăng công khai + Caption" : "Auto public post + Caption"}
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[var(--text)]">TikTok Official API</td>
                <td className="py-3 px-4">
                  {isVi ? "Tài khoản có quyền OAuth / Sandbox" : "Accounts with OAuth / Sandbox access"}
                </td>
                <td className="py-3 px-4">{isVi ? "Dễ (~1 phút)" : "Easy (~1 min)"}</td>
                <td className="py-3 pl-4">
                  {isVi ? "Tự đăng hoặc gửi Bản nháp" : "Auto post or Inbox Drafts"}
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[var(--text)]">TikTok Cookies</td>
                <td className="py-3 px-4">
                  {isVi ? "Muốn dùng nhiều kênh miễn phí" : "Multiple free channels"}
                </td>
                <td className="py-3 px-4">{isVi ? "Trung bình (~3 phút)" : "Medium (~3 min)"}</td>
                <td className="py-3 pl-4">
                  {isVi ? "Tự đăng qua TikTok Studio Web" : "Auto post via TikTok Studio Web"}
                </td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-[var(--text)]">Facebook Reels</td>
                <td className="py-3 px-4">
                  {isVi ? "Chủ Fanpage Facebook" : "Facebook Page admins"}
                </td>
                <td className="py-3 px-4">{isVi ? "Nâng cao (~5 phút)" : "Advanced (~5 min)"}</td>
                <td className="py-3 pl-4">
                  {isVi ? "Tự đăng thẳng lên Fanpage" : "Direct post to Fanpage"}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Clean underline selector */}
        <div className="flex flex-wrap gap-5 border-b border-[var(--border)]">
          {(
            [
              { id: "zernio", label: isVi ? "TikTok via Zernio (Khuyên dùng)" : "TikTok via Zernio (Recommended)" },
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

        <div className="surface-muted p-5 md:p-6 text-sm text-[var(--muted)] leading-relaxed space-y-4">
          {channelTab === "zernio" && (
            <>
              <p className="max-w-[65ch] text-[var(--text)]">
                {isVi
                  ? "Đây là cách đơn giản nhất cho người mới: không cần thẻ Visa, không cần chờ TikTok xét duyệt ứng dụng, vẫn tự động đăng video công khai kèm đầy đủ caption và hashtag."
                  : "Easiest option for beginners: no credit card, no TikTok app review required, and posts go live publicly with full captions and hashtags."}
              </p>

              <ol className="list-decimal pl-5 space-y-2.5 max-w-[65ch]">
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Đăng ký Zernio miễn phí: " : "Sign up free on Zernio: "}
                  </strong>
                  {isVi ? "Mở trang " : "Open "}
                  <a
                    href="https://zernio.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                  >
                    zernio.com
                  </a>
                  {isVi
                    ? ", bấm Sign Up và đăng nhập nhanh bằng tài khoản Google (gói miễn phí dùng được 2 kênh)."
                    : ", click Sign Up and continue with your Google account (free plan includes 2 channels)."}
                </li>
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Kết nối kênh TikTok vào Zernio: " : "Link your TikTok account inside Zernio: "}
                  </strong>
                  {isVi ? "Ở menu bên trái Zernio Console, mở mục " : "In the Zernio Console sidebar, open "}
                  <a
                    href="https://zernio.com/dashboard/console-profiles"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                  >
                    Profiles
                  </a>
                  {isVi ? " hoặc " : " or "}
                  <a
                    href="https://zernio.com/dashboard/console-platforms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                  >
                    Platforms
                  </a>
                  {isVi
                    ? " (hoặc bấm dòng Connect your first account ngay trên trang Set up) → chọn TikTok → đăng nhập đúng kênh bạn muốn đăng và bấm Authorize (Cho phép)."
                    : " (or click Connect your first account on Set up) → pick TikTok → sign in and click Authorize."}
                </li>
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Tạo và copy API Key: " : "Create and copy an API Key: "}
                  </strong>
                  {isVi ? "Ở menu bên trái, vào mục " : "In the left menu, go to "}
                  <a
                    href="https://zernio.com/dashboard/console-api-keys"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                  >
                    Configure → API Keys
                  </a>
                  {isVi
                    ? " → bấm Create API Key (đặt tên tùy ý như sub-pilot). Sao chép ngay mã bắt đầu bằng "
                    : " → click Create API Key (name it e.g. sub-pilot). Copy the key starting with "}
                  <code className="rounded bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)] border border-[var(--border)]">
                    sk_...
                  </code>
                  {isVi ? " (mã chỉ hiện đầy đủ 1 lần)." : " right away (shown once)."}
                </li>
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Dán vào Sub-Pilot và lưu: " : "Paste into Sub-Pilot and save: "}
                  </strong>
                  {isVi
                    ? "Quay lại Sub-Pilot → Cài đặt → Thêm kênh mới → chọn Nền tảng là TikTok, Chế độ đăng là TikTok via Zernio → dán API Key vào ô Zernio API Key → bấm nút Tải kênh. Chọn đúng tên kênh hiện ra, chọn Quyền riêng tư là PUBLIC_TO_EVERYONE (Công khai) rồi bấm Thêm kênh mới."
                    : "Back in Sub-Pilot → Settings → Add channel → select TikTok and TikTok via Zernio → paste the API Key → click Load Accounts. Choose your account, set Privacy to PUBLIC_TO_EVERYONE, and save."}
                </li>
              </ol>

              <p className="border-l-2 border-[#D94A27] pl-3 text-xs max-w-[65ch]">
                <strong className="font-semibold text-[var(--text)]">
                  {isVi ? "Mẹo xử lý lỗi: " : "Troubleshooting: "}
                </strong>
                {isVi
                  ? "Nếu bấm Tải kênh mà báo không tìm thấy kênh nào, hãy kiểm tra lại trên trang zernio.com xem tài khoản TikTok của bạn đã kết nối thành công và đang ở trạng thái hoạt động chưa."
                  : "If Load Accounts returns zero channels, double-check on zernio.com that your TikTok account finished authorizing and is active."}
              </p>
            </>
          )}

          {channelTab === "tiktok_mode1" && (
            <>
              <p className="max-w-[65ch] text-[var(--text)]">
                {isVi
                  ? "Cách này hoạt động giống nút Đăng nhập bằng TikTok, rất an toàn nhưng cần ứng dụng TikTok của hệ thống đã cấp quyền cho tài khoản bạn."
                  : "This works like Sign in with TikTok: safe and official, provided your account has access to the configured TikTok app."}
              </p>

              <ol className="list-decimal pl-5 space-y-2.5 max-w-[65ch]">
                <li>
                  {isVi
                    ? "Vào Cài đặt → Thêm kênh mới → chọn Nền tảng là TikTok và Chế độ đăng là TikTok Official API (Mode 1)."
                    : "Open Settings → Add channel → pick TikTok and TikTok Official API (Mode 1)."}
                </li>
                <li>
                  {isVi
                    ? "Nhập tên gợi nhớ cho kênh rồi bấm nút Kết nối TikTok 1-click (OAuth). Trang TikTok sẽ mở ra để bạn bấm Authorize (Cho phép)."
                    : "Enter a channel name and click Connect TikTok 1-click (OAuth). On TikTok, click Authorize."}
                </li>
                <li>
                  {isVi
                    ? "Trình duyệt tự động quay về Sub-Pilot và lưu kênh của bạn. Toàn bộ token được mã hóa AES-256-GCM tự động."
                    : "Your browser returns to Sub-Pilot automatically and saves your channel with AES-256-GCM encryption."}
                </li>
              </ol>

              <p className="border-l-2 border-[#D94A27] pl-3 text-xs max-w-[65ch]">
                <strong className="font-semibold text-[var(--text)]">
                  {isVi ? "Lưu ý về Bản nháp và Tự đăng: " : "Drafts vs Direct Post: "}
                </strong>
                {isVi
                  ? "Nếu tài khoản có quyền video.publish, Sub-Pilot tự đăng kèm caption. Nếu chỉ có quyền video.upload (hoặc đang dùng Sandbox), video sẽ được gửi an toàn vào mục Bản nháp (Inbox) trên ứng dụng TikTok điện thoại để bạn mở ra dán caption và bấm đăng."
                  : "With video.publish scope, videos auto-post with caption. With only video.upload (or Sandbox), videos land safely in your TikTok mobile app Inbox Drafts for final review."}
              </p>
            </>
          )}

          {channelTab === "tiktok_mode2" && (
            <>
              <p className="max-w-[65ch] text-[var(--text)]">
                {isVi
                  ? "Hiểu đơn giản, Cookie giống như thẻ ra vào phiên đăng nhập TikTok trên trình duyệt của bạn. Sub-Pilot dùng thẻ này để tự mở TikTok Studio Web, tải video lên, gõ sẵn caption và bấm đăng."
                  : "Simply put, a cookie is your browser's active TikTok login pass. Sub-Pilot uses it to open TikTok Studio Web, upload the video, enter your caption, and publish."}
              </p>

              <ol className="list-decimal pl-5 space-y-2.5 max-w-[65ch]">
                <li>
                  {isVi
                    ? "Trên trình duyệt máy tính (Chrome, Edge hoặc Cốc Cốc), cài tiện ích miễn phí tên là Cookie-Editor từ cửa hàng tiện ích."
                    : "On desktop Chrome or Edge, install the free Cookie-Editor browser extension."}
                </li>
                <li>
                  {isVi ? "Mở " : "Open "}
                  <a
                    href="https://www.tiktok.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                  >
                    tiktok.com
                  </a>
                  {isVi
                    ? " và đăng nhập đúng tài khoản kênh TikTok muốn tự đăng."
                    : " and sign in to the TikTok account you want to automate."}
                </li>
                <li>
                  {isVi
                    ? "Bấm vào biểu tượng Cookie-Editor ở góc trên bên phải trình duyệt → bấm nút Export → chọn Export as JSON. Trình duyệt sẽ tự copy một đoạn văn bản dài bắt đầu bằng dấu ["
                    : "Click the Cookie-Editor icon in the top-right toolbar → Export → Export as JSON. A JSON array starting with ["}
                  {isVi ? "." : " is copied to your clipboard."}
                </li>
                <li>
                  {isVi
                    ? "Quay lại Sub-Pilot → Cài đặt → Thêm kênh mới → chọn TikTok và TikTok Studio Cookies (Mode 2) → dán toàn bộ đoạn JSON vào ô TikTok Cookies JSON → bấm Thêm kênh mới."
                    : "Return to Sub-Pilot → Settings → Add channel → select TikTok and TikTok Studio Cookies (Mode 2) → paste the JSON → click Add channel."}
                </li>
                <li>
                  {isVi
                    ? "Ở danh sách kênh bên phải, bấm nút Kiểm tra Cookies. Nếu hiện Valid (hợp lệ) là bạn đã sẵn sàng lên lịch đăng."
                    : "In the channel list on the right, click Test Cookies. When it reports Valid, you are ready to schedule posts."}
                </li>
              </ol>

              <p className="border-l-2 border-[#D94A27] pl-3 text-xs max-w-[65ch]">
                <strong className="font-semibold text-[var(--text)]">
                  {isVi ? "Cảnh báo quan trọng: " : "Important warning: "}
                </strong>
                {isVi
                  ? "Sau khi xuất Cookie, TUYỆT ĐỐI KHÔNG bấm Đăng xuất (Log out) trên trình duyệt vì sẽ làm thẻ hết hạn ngay (bạn chỉ cần đóng tab là được). Nếu hệ thống báo dính CAPTCHA khi đăng từ server nước ngoài, hãy thêm 1 Proxy dân cư Việt Nam vào ô Proxy URL."
                  : "After exporting cookies, NEVER click Log out on your browser (just close the tab), or the session expires immediately. If CAPTCHA appears on cloud servers, add a residential proxy in the Proxy URL field."}
              </p>
            </>
          )}

          {channelTab === "facebook" && (
            <>
              <p className="max-w-[65ch] text-[var(--text)]">
                {isVi
                  ? "Chế độ này chỉ dùng cho Fanpage Facebook (Trang) mà bạn có quyền Quản trị viên (Admin), không dùng cho trang Facebook cá nhân."
                  : "This method works only for Facebook Pages (Fanpages) where you are an Admin, not personal Facebook profiles."}
              </p>

              <ol className="list-decimal pl-5 space-y-2.5 max-w-[65ch]">
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Lấy Page ID của Fanpage: " : "Find your Page ID: "}
                  </strong>
                  {isVi
                    ? "Mở Fanpage của bạn → vào mục Giới thiệu (About) → Tính minh bạch của Trang (Page Transparency) và sao chép dãy số ID trang."
                    : "Open your Facebook Page → About → Page Transparency and copy the numeric Page ID."}
                </li>
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Tạo Page Access Token: " : "Generate a Page Access Token: "}
                  </strong>
                  {isVi ? "Mở " : "Open "}
                  <a
                    href="https://developers.facebook.com/tools/explorer/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                  >
                    Meta Graph API Explorer
                  </a>
                  {isVi
                    ? " → chọn ứng dụng Meta của bạn → ở mục User or Page chọn đúng Fanpage → thêm 2 quyền "
                    : " → select your Meta app → under User or Page pick your Fanpage → add permissions "}
                  <code className="rounded bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)] border border-[var(--border)]">
                    pages_manage_posts
                  </code>
                  {isVi ? " và " : " and "}
                  <code className="rounded bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)] border border-[var(--border)]">
                    pages_read_engagement
                  </code>
                  {isVi
                    ? " → bấm Generate Access Token và sao chép mã bắt đầu bằng "
                    : " → click Generate Access Token and copy the token starting with "}
                  <code className="rounded bg-[var(--bg)] px-1.5 py-0.5 text-xs text-[var(--text)] border border-[var(--border)]">
                    EAAG...
                  </code>
                  .
                </li>
                <li>
                  <strong className="font-semibold text-[var(--text)]">
                    {isVi ? "Lưu vào Sub-Pilot: " : "Save in Sub-Pilot: "}
                  </strong>
                  {isVi
                    ? "Vào Cài đặt → Thêm kênh mới → chọn Nền tảng là Facebook Reels → dán Page ID và Page Access Token vào 2 ô tương ứng → bấm Thêm kênh mới."
                    : "Go to Settings → Add channel → choose Facebook Reels → paste the Page ID and Page Access Token → click Add channel."}
                </li>
              </ol>

              <p className="border-l-2 border-[#D94A27] pl-3 text-xs max-w-[65ch]">
                <strong className="font-semibold text-[var(--text)]">
                  {isVi ? "Mẹo dùng lâu dài: " : "Long-lived token tip: "}
                </strong>
                {isVi
                  ? "Token mặc định chỉ sống vài giờ. Sau khi lấy xong, bạn có thể dán vào công cụ Access Token Debugger của Meta rồi bấm Extend Access Token để đổi thành mã có hạn 60 ngày."
                  : "Default tokens expire after a few hours. Paste it into Meta's Access Token Debugger and click Extend Access Token for a 60-day token."}
              </p>
            </>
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
