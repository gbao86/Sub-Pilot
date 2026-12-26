import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy — Sub-Pilot",
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 py-4">
      <div className="surface-card p-6 md:p-8 space-y-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            Privacy Policy
          </h1>
          <p className="mt-1 text-xs text-zinc-500">Last updated: December 26, 2026 · Sub-Pilot</p>
        </div>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            1. Data We Collect
          </h2>
          <p>
            When you connect a TikTok or Facebook account, Sub-Pilot stores only the minimum OAuth
            tokens and channel identifiers required to upload drafts or publish scheduled videos on
            your behalf. We do not sell, rent, or share your personal data with third parties.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            2. Security &amp; Encryption
          </h2>
          <p>
            All OAuth access tokens, refresh tokens, and platform credentials are encrypted at rest
            using AES-256-GCM before being stored in our database.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            3. Temporary Media Retention
          </h2>
          <p>
            Processed video files are stored temporarily in private object storage solely to enable
            previewing, rendering, and platform upload, and are automatically deleted after 48 hours
            (or immediately when you delete a job).
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            4. Data Deletion &amp; Contact
          </h2>
          <p>
            You may delete any connected channel or job directly in the Sub-Pilot interface at any
            time, which permanently removes stored credentials and media. For privacy inquiries,
            contact{" "}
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
