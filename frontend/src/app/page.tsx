"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Layers,
  Link2,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { StatusBadge } from "@/components/app-shell";
import { api } from "@/lib/api";
import type { Channel, HardsubMode, TargetLanguage, VideoJob } from "@/lib/types";

const URL_REGEX = /https?:\/\/[^\s]+/g;

function extractLinks(input: string): string[] {
  const matches = input.match(URL_REGEX) || [];
  return matches.map((m) => m.replace(/["')\]}.,!?;:。，！？》】]+$/, ""));
}

function QuickAddContent() {
  const { t, backendOnline } = useApp();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<"single" | "batch">("single");
  const [urlInput, setUrlInput] = useState("");
  const [channelId, setChannelId] = useState<string>("");
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>("vi");
  const [hardsubMode, setHardsubMode] = useState<HardsubMode>("box_overlay");
  const [autoApprove, setAutoApprove] = useState(false);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Support PWA Web Share Target (?url=...&text=...)
  useEffect(() => {
    const sharedUrl = searchParams.get("url") || searchParams.get("text");
    if (sharedUrl) {
      setUrlInput(sharedUrl);
    }
  }, [searchParams]);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [chList, jobList] = await Promise.all([api.listChannels(), api.listJobs()]);
      setChannels(chList);
      setJobs(jobList);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load data from Backend API");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [backendOnline]);

  const detectedLinks = useMemo(() => extractLinks(urlInput), [urlInput]);

  const handleChannelChange = (newChannelId: string) => {
    setChannelId(newChannelId);
    const ch = channels.find((c) => c.id === newChannelId);
    if (ch) {
      setTargetLanguage(ch.target_language);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (detectedLinks.length === 0) return;

    setSubmitting(true);
    setNotice(null);
    try {
      if (mode === "single" && detectedLinks.length === 1) {
        const created = await api.createJob({
          source_url: detectedLinks[0],
          channel_id: channelId || null,
          target_language: targetLanguage,
          hardsub_mode: hardsubMode,
          auto_approve: autoApprove,
        });
        setJobs((prev) => [created, ...prev]);
      } else {
        const res = await api.createJobsBatch({
          source_urls: detectedLinks,
          channel_id: channelId || null,
          target_language: targetLanguage,
          hardsub_mode: hardsubMode,
          auto_approve: autoApprove,
        });
        setJobs((prev) => [...res.created, ...prev]);
      }
      setUrlInput("");
      setNotice(`+${detectedLinks.length} job(s) added to queue.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create job");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (jobId: string) => {
    setErrorMsg(null);
    try {
      const updated = await api.retryJob(jobId);
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to retry job");
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {t.quickAdd.title}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{t.quickAdd.subtitle}</p>
      </div>

      {/* Main Submission Card */}
      <form onSubmit={handleSubmit} className="surface-card p-5 md:p-6 space-y-5">
        {/* Mode Switcher */}
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-xs font-medium dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                mode === "single"
                  ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              {t.quickAdd.singleMode}
            </button>
            <button
              type="button"
              onClick={() => setMode("batch")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
                mode === "batch"
                  ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {t.quickAdd.batchMode}
            </button>
          </div>

          {detectedLinks.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.quickAdd.detectedLinks.replace("{count}", String(detectedLinks.length))}
            </span>
          )}
        </div>

        {/* URL Input */}
        <textarea
          rows={mode === "batch" ? 5 : 3}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder={mode === "batch" ? t.quickAdd.batchPlaceholder : t.quickAdd.urlPlaceholder}
          className="input-field font-mono text-xs md:text-sm leading-relaxed resize-y"
        />

        {/* Channel + Quick Output Language Override + Hardsub */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {t.quickAdd.channelLabel}
            </label>
            <select
              value={channelId}
              onChange={(e) => handleChannelChange(e.target.value)}
              className="input-field"
            >
              <option value="">{t.quickAdd.noChannel}</option>
              {channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.name} ({ch.platform === "tiktok" ? "TikTok" : "FB Reels"})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {t.quickAdd.outputLangLabel}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["vi", "en"] as TargetLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setTargetLanguage(lang)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    targetLanguage === lang
                      ? "border-indigo-600 bg-indigo-50/80 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200"
                      : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#0F1115] dark:text-zinc-400"
                  }`}
                >
                  {lang === "vi" ? "Tiếng Việt (VI)" : "English (EN)"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              {t.quickAdd.hardsubLabel}
            </label>
            <select
              value={hardsubMode}
              onChange={(e) => setHardsubMode(e.target.value as HardsubMode)}
              className="input-field"
            >
              <option value="box_overlay">{t.hardsub.box_overlay}</option>
              <option value="blur">{t.hardsub.blur}</option>
              <option value="clean">{t.hardsub.clean}</option>
            </select>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col gap-4 pt-2 border-t border-zinc-100 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800/80">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-zinc-600 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={autoApprove}
              onChange={(e) => setAutoApprove(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>{t.quickAdd.autoApprove}</span>
          </label>

          <button
            type="submit"
            disabled={submitting || detectedLinks.length === 0}
            className="btn-primary sm:w-auto w-full"
          >
            <Sparkles className="h-4 w-4" />
            {submitting
              ? t.quickAdd.submitting
              : mode === "batch" || detectedLinks.length > 1
              ? t.quickAdd.submitBatch
              : t.quickAdd.submitSingle}
          </button>
        </div>

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </form>

      {/* Recent Jobs Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {t.quickAdd.recentJobs}
          </h2>
          <button type="button" onClick={() => void loadData()} className="btn-secondary text-xs py-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t.common.refresh}
          </button>
        </div>

        {jobs.length === 0 && !loading ? (
          <div className="surface-card p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
            {t.quickAdd.emptyJobs}
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 surface-card overflow-hidden dark:divide-zinc-800/80">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-zinc-50/70 transition dark:hover:bg-zinc-800/30"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={job.status} />
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {job.target_language}
                    </span>
                    {job.provider_used && (
                      <span className="font-mono text-[11px] text-zinc-400">
                        via {job.provider_used}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {job.source_title || job.source_url}
                  </p>
                  <p className="truncate font-mono text-xs text-zinc-400">{job.source_url}</p>
                  {job.error_message && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{job.error_message}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {job.status === "FAILED" && (
                    <button
                      type="button"
                      onClick={() => void handleRetry(job.id)}
                      className="btn-secondary text-xs py-1.5"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {t.quickAdd.retry}
                    </button>
                  )}
                  {(job.status === "WAITING_REVIEW" || job.status === "READY") && (
                    <Link
                      href={`/review?jobId=${encodeURIComponent(job.id)}`}
                      className="btn-secondary text-xs py-1.5"
                    >
                      {t.quickAdd.openReview}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function QuickAddPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading...</div>}>
      <QuickAddContent />
    </Suspense>
  );
}
