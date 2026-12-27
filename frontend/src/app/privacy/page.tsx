import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Sub-Pilot",
};

export default function PrivacyPage() {
  return (
    <div className="max-w-3xl space-y-10 pb-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
          Privacy Policy
        </h1>
        <p className="text-xs text-[var(--muted)]">
          Last updated: December 27, 2026 · Sub-Pilot
        </p>
      </header>

      <div className="divide-y divide-[var(--border)] border-b border-[var(--border)]">
        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            1. Data We Collect
          </h2>
          <p className="max-w-[65ch]">
            When you register and connect a TikTok, Zernio, or Facebook account, Sub-Pilot stores
            your email, display name, hashed password, and only the minimum tokens or channel
            identifiers required to process videos and publish on your behalf. We do not sell, rent,
            or share your personal data with third parties.
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            2. Security, Isolation &amp; Encryption
          </h2>
          <p className="max-w-[65ch]">
            Passwords are hashed with scrypt and every OAuth token, API key, and session cookie is
            encrypted at rest using AES-256-GCM. All videos, channels, and scheduled posts are
            strictly isolated per user account (user_id) and cannot be accessed by other users.
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            3. Temporary Media Retention
          </h2>
          <p className="max-w-[65ch]">
            Processed video files are stored temporarily in private object storage solely to enable
            previewing, rendering, and platform upload, and are automatically deleted after 48 hours
            (or immediately when you delete a job).
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            4. Data Deletion &amp; Contact
          </h2>
          <p className="max-w-[65ch]">
            You may delete any connected channel, scheduled post, or video job directly in the
            Sub-Pilot interface at any time, which permanently removes stored credentials and media.
            For privacy inquiries, contact{" "}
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
          Terms of Service
        </Link>
        <span>·</span>
        <Link href="/guide" className="hover:text-[var(--text)] transition-colors duration-150">
          User Guide
        </Link>
        <span>·</span>
        <Link href="/" className="hover:text-[var(--text)] transition-colors duration-150">
          Back to Sub-Pilot
        </Link>
      </div>
    </div>
  );
}
