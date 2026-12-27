import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service — Sub-Pilot",
};

export default function TermsPage() {
  return (
    <div className="max-w-3xl space-y-10 pb-10">
      <header className="space-y-2 border-b border-[var(--border)] pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] text-[var(--text)]">
          Terms of Service
        </h1>
        <p className="text-xs text-[var(--muted)]">
          Last updated: December 27, 2026 · Sub-Pilot
        </p>
      </header>

      <div className="divide-y divide-[var(--border)] border-b border-[var(--border)]">
        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            1. Acceptance of Terms
          </h2>
          <p className="max-w-[65ch]">
            By accessing or using Sub-Pilot (&ldquo;the Service&rdquo;), you agree to be bound by
            these Terms of Service and all applicable laws and platform policies (including TikTok
            and Meta terms).
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            2. User Content &amp; Responsibilities
          </h2>
          <p className="max-w-[65ch]">
            Sub-Pilot provides automated video subtitle translation, editing, and scheduled
            publishing tools. You retain full responsibility for ensuring that any media you
            process, translate, or publish complies with copyright laws and the terms of service of
            the destination platforms.
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            3. Multi-User Accounts &amp; Third-Party Integrations
          </h2>
          <p className="max-w-[65ch]">
            Each user maintains an isolated account protected by credentials and JWT authentication.
            When you connect a TikTok, Zernio, or Facebook account via OAuth, API keys, or tokens,
            Sub-Pilot only performs actions explicitly requested by you. You may revoke access or
            delete any connected channel at any time from Settings.
          </p>
        </section>

        <section className="space-y-2 py-6 text-sm leading-relaxed text-[var(--muted)]">
          <h2 className="text-base font-semibold text-[var(--text)]">
            4. Disclaimer &amp; Contact
          </h2>
          <p className="max-w-[65ch]">
            The Service is provided &ldquo;as is&rdquo; without warranties of any kind. For
            questions or removal requests, contact Trịnh Gia Bảo (gbao86) at{" "}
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
          Privacy Policy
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
