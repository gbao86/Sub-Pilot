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
            ? "Cập nhật lần cuối: 30/12/2026 · Sub-Pilot (v0.0.6)"
            : "Last updated: December 30, 2026 · Sub-Pilot (v0.0.6)"}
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

        <section className="space-y-3 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi
              ? "4. Vai trò trung gian kỹ thuật & Miễn trừ trách nhiệm bản quyền"
              : "4. Technical Intermediary Role & Copyright Disclaimer"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi ? (
              <>
                Theo <strong className="text-[var(--text)]">Điều 198b Luật Sở hữu trí tuệ Việt Nam</strong>{" "}
                (sửa đổi, bổ sung bởi Luật số 07/2022/QH15) và thông lệ quốc tế, Sub-Pilot chỉ hoạt động như{" "}
                <strong className="text-[var(--text)]">một công cụ phần mềm xử lý kỹ thuật trung gian</strong>{" "}
                (hỗ trợ tải tệp theo liên kết do người dùng cung cấp, tách/dịch phụ đề AI, tạo thuyết minh AI,
                chỉnh sửa video và hẹn giờ đăng bài). Sub-Pilot <strong>không</strong> tạo lập kho nội dung công khai,{" "}
                <strong>không</strong> lựa chọn, biên tập hay phân phối video của bên thứ ba, và{" "}
                <strong>không</strong> có bất kỳ quan hệ liên kết, tài trợ hay đại diện nào với Douyin, TikTok,
                YouTube, Meta/Facebook, Instagram hoặc X.
              </>
            ) : (
              <>
                In accordance with <strong className="text-[var(--text)]">Article 198b of Vietnam’s Law on Intellectual Property</strong>{" "}
                (as amended by Law No. 07/2022/QH15) and international safe-harbor principles, Sub-Pilot operates solely as a{" "}
                <strong className="text-[var(--text)]">neutral technical intermediary tool</strong>{" "}
                (URL fetching at user direction, AI subtitle transcription/translation, neural voiceover, video editing, and scheduled publishing).
                Sub-Pilot does <strong>not</strong> host or curate a public content library, does <strong>not</strong> select or distribute third-party videos,
                and is <strong>not</strong> affiliated with, endorsed by, or sponsored by Douyin, TikTok, YouTube, Meta/Facebook, Instagram, or X.
              </>
            )}
          </p>
          <ul className="max-w-[65ch] list-disc space-y-2 pl-5">
            <li>
              {isVi ? (
                <>
                  <strong className="text-[var(--text)]">Cam kết quyền sở hữu hợp pháp:</strong> Bạn tự cam đoan và chịu toàn bộ trách nhiệm trước pháp luật rằng bạn là chủ sở hữu hợp pháp, có văn bản cấp phép từ chủ sở hữu quyền tác giả/quyền liên quan, hoặc sử dụng thuộc trường hợp ngoại lệ hợp pháp theo{" "}
                  <strong className="text-[var(--text)]">Điều 25 và Điều 32 Luật Sở hữu trí tuệ Việt Nam</strong>{" "}
                  đối với mọi đường dẫn, video, âm thanh, hình ảnh, phụ đề và caption bạn đưa vào hệ thống.
                </>
              ) : (
                <>
                  <strong className="text-[var(--text)]">User Rights Warranty:</strong> You represent and warrant that you own, hold written permission for, or rely on a lawful statutory exception (including Articles 25 &amp; 32 of Vietnam’s IP Law) for every URL, video, audio track, image, subtitle, and caption you process or publish.
                </>
              )}
            </li>
            <li>
              {isVi ? (
                <>
                  <strong className="text-[var(--text)]">Hành vi bị nghiêm cấm:</strong> Nghiêm cấm sử dụng Sub-Pilot để sao chép/phân phối trái phép tác phẩm có bản quyền, phá bỏ biện pháp công nghệ bảo vệ quyền (DRM), mạo danh, hoặc xử lý nội dung vi phạm{" "}
                  <strong className="text-[var(--text)]">Luật An ninh mạng 2018</strong> và pháp luật Việt Nam (bạo lực, chống phá, lừa đảo, xâm phạm đời tư/danh dự cá nhân).
                </>
              ) : (
                <>
                  <strong className="text-[var(--text)]">Prohibited Uses:</strong> You must not use Sub-Pilot for unauthorized copyright infringement, bypassing DRM/technical protection measures, impersonation, or processing content that violates Vietnam’s Cybersecurity Law 2018 or applicable laws (fraud, defamation, violence, privacy violations).
                </>
              )}
            </li>
            <li>
              {isVi ? (
                <>
                  <strong className="text-[var(--text)]">Miễn trừ &amp; Bồi hoàn (Indemnification):</strong> Người vận hành Sub-Pilot không chịu bất kỳ trách nhiệm dân sự, hành chính hay hình sự nào phát sinh từ nội dung do bạn xử lý hoặc đăng tải. Theo{" "}
                  <strong className="text-[var(--text)]">Bộ luật Dân sự 2015</strong>, bạn đồng ý tự giải quyết và bồi hoàn toàn bộ thiệt hại, chi phí pháp lý (nếu có) nếu hành vi sử dụng của bạn dẫn đến khiếu nại hoặc tranh chấp từ bên thứ ba.
                </>
              ) : (
                <>
                  <strong className="text-[var(--text)]">Disclaimer &amp; Indemnification:</strong> The operator assumes no civil, administrative, or criminal liability arising from user-submitted content. Under Vietnam’s Civil Code 2015, you agree to defend and indemnify the operator against any third-party claims, damages, or legal costs resulting from your use of the Service.
                </>
              )}
            </li>
          </ul>
        </section>

        <section className="space-y-3 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi
              ? "5. Quy trình khiếu nại & Gỡ bỏ bản quyền (Notice & Takedown / DMCA)"
              : "5. Copyright Notice & Takedown Procedure (Decree 17/2023 & DMCA)"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi ? (
              <>
                Sub-Pilot tôn trọng quyền sở hữu trí tuệ theo{" "}
                <strong className="text-[var(--text)]">Nghị định 17/2023/NĐ-CP</strong> và thông lệ quốc tế{" "}
                <strong className="text-[var(--text)]">DMCA (17 U.S.C. § 512)</strong>. Mọi tệp media trên hệ thống chỉ được lưu tạm phục vụ riêng cho tác vụ biên tập của tài khoản người dùng và có thể bị xóa vĩnh viễn bất cứ lúc nào.
              </>
            ) : (
              <>
                Sub-Pilot complies with notice-and-takedown principles under{" "}
                <strong className="text-[var(--text)]">Decree 17/2023/ND-CP (Vietnam)</strong> and{" "}
                <strong className="text-[var(--text)]">DMCA (17 U.S.C. § 512)</strong>. Media files are temporarily stored solely for an individual user’s private editing workflow and can be deleted at any time.
              </>
            )}
          </p>
          <p className="max-w-[65ch]">
            {isVi ? (
              <>
                Nếu bạn là chủ sở hữu bản quyền (hoặc người được ủy quyền hợp pháp) và phát hiện dữ liệu liên quan đến tác phẩm của bạn được lưu tạm trái phép trên hệ thống, vui lòng gửi thông báo đến{" "}
                <a
                  href="mailto:tiktokthu10@gmail.com?subject=%5BCopyright%20%2F%20DMCA%20Notice%5D"
                  className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                >
                  tiktokthu10@gmail.com
                </a>{" "}
                với tiêu đề <code>[Copyright / DMCA Notice]</code>, kèm: (1) thông tin liên hệ &amp; bằng chứng quyền sở hữu, (2) đường dẫn hoặc mô tả nội dung bị cho là vi phạm, và (3) lời cam đoan thông tin khiếu nại là trung thực.
              </>
            ) : (
              <>
                If you are a copyright owner (or authorized agent) and believe your work is temporarily stored without authorization, please email{" "}
                <a
                  href="mailto:tiktokthu10@gmail.com?subject=%5BCopyright%20%2F%20DMCA%20Notice%5D"
                  className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]"
                >
                  tiktokthu10@gmail.com
                </a>{" "}
                with subject <code>[Copyright / DMCA Notice]</code>, including: (1) your contact details &amp; proof of ownership, (2) the URL or description of the disputed content, and (3) a good-faith accuracy statement.
              </>
            )}
          </p>
          <p className="max-w-[65ch]">
            {isVi
              ? "Trong vòng 24–72 giờ làm việc kể từ khi nhận được yêu cầu hợp lệ, chúng tôi sẽ xóa vĩnh viễn toàn bộ tệp tạm và bản ghi liên quan khỏi hệ thống lưu trữ. Tài khoản người dùng cố tình tái phạm sẽ bị tạm khóa hoặc chấm dứt vĩnh viễn (Chính sách Repeat Infringer)."
              : "Within 24–72 business hours of receiving a valid notice, we will permanently remove the relevant temporary files and records from storage. Accounts involved in repeated infringement will be suspended or permanently terminated (Repeat Infringer Policy)."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "6. Tích hợp bên thứ ba" : "6. Third-Party Integrations"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Khi bạn kết nối kênh TikTok (qua Official API, Zernio hoặc Cookies Playwright) hoặc Facebook Reels, Sub-Pilot chỉ thực hiện đúng các thao tác bạn chủ động cấu hình và lên lịch. Bạn có thể thu hồi quyền truy cập hoặc xóa kênh kết nối bất cứ lúc nào trong mục Cài đặt."
              : "When you connect a TikTok channel (via Official API, Zernio, or Playwright cookies) or Facebook Reels, Sub-Pilot only executes actions you explicitly configure and schedule. You may revoke access or delete any connected channel anytime in Settings."}
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "7. Giới hạn trách nhiệm, Luật áp dụng & Liên hệ" : "7. Disclaimer, Governing Law & Contact"}
          </h2>
          <p className="max-w-[65ch]">
            {isVi
              ? "Dịch vụ được cung cấp theo hiện trạng (“as is”) và có thể bị gián đoạn tạm thời do bảo trì hoặc thay đổi từ bên thứ ba (như Groq, Google Gemini, Microsoft Edge TTS, TikTok, Meta hoặc nguồn tải video). Các điều khoản này được điều chỉnh và giải thích theo pháp luật nước Cộng hòa Xã hội Chủ nghĩa Việt Nam. Mọi thắc mắc, khiếu nại bản quyền, kích hoạt tài khoản hoặc yêu cầu hỗ trợ, vui lòng liên hệ:"
              : "The Service is provided “as is” and may experience temporary interruptions due to maintenance or third-party changes (such as Groq, Google Gemini, Microsoft Edge TTS, TikTok, Meta, or upstream video sources). These Terms are governed by and construed in accordance with the laws of the Socialist Republic of Vietnam. For questions, copyright notices, activation, or support, contact:"}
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
