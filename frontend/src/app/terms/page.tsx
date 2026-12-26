import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of Service — Sub-Pilot",
};

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="surface-card p-6 md:p-8 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Terms of Service
          </h1>
          <p className="mt-1 text-xs text-zinc-500">Last updated: December 26, 2026 · Sub-Pilot</p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            1. Acceptance of Terms
          </h2>
          <p>
            By accessing or using Sub-Pilot (&ldquo;the Service&rdquo;), you agree to be bound by these Terms of
            Service and all applicable laws and platform policies (including TikTok and Meta terms).
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            2. User Content &amp; Responsibilities
          </h2>
          <p>
            Sub-Pilot provides automated video subtitle translation, editing, and scheduled
            publishing tools. You retain full responsibility for ensuring that any media you
            process, translate, or publish complies with copyright laws and the terms of service of
            the destination platforms.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            3. Third-Party Integrations
          </h2>
          <p>
            When you connect a TikTok or Facebook account via OAuth or API tokens, Sub-Pilot only
            performs actions explicitly requested by you (such as uploading video drafts or
            publishing scheduled Reels). You may revoke access at any time from your platform
            account settings or from Sub-Pilot Settings.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            4. Disclaimer &amp; Contact
          </h2>
          <p>
            The Service is provided &ldquo;as is&rdquo; without warranties of any kind. For questions or
            removal requests, contact Trịnh Gia Bảo (gbao86) at{" "}
            <a href="mailto:tiktokthu10@gmail.com" className="text-indigo-600 underline dark:text-indigo-400">
              tiktokthu10@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
