"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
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
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { StatusBadge } from "@/components/app-shell";
import { api } from "@/lib/api";
import { isJobActive, useAdaptivePoll } from "@/lib/use-adaptive-poll";
import type {
  BlurVisibilityMode,
  Channel,
  HardsubMode,
  SourcePlatform,
  TargetLanguage,
  VideoJob,
} from "@/lib/types";

const URL_REGEX = /https?:\/\/[^\s]+/g;

const SOURCE_PLATFORMS: Array<{ id: SourcePlatform; label: string; hint: string }> = [
  { id: "auto", label: "Auto", hint: "Tự nhận diện" },
  { id: "douyin", label: "Douyin", hint: "zsangtao → tikwm" },
  { id: "tiktok", label: "TikTok", hint: "zsangtao → tikwm" },
  { id: "youtube", label: "YouTube", hint: "yt-dlp HD" },
  { id: "facebook", label: "Facebook", hint: "yt-dlp HD" },
  { id: "instagram", label: "Instagram", hint: "yt-dlp HD" },
  { id: "x", label: "X / Twitter", hint: "yt-dlp HD" },
];

function detectPlatformFromUrl(url: string): SourcePlatform {
  const low = url.toLowerCase();
  if (low.includes("douyin.com") || low.includes("iesdouyin.com")) return "douyin";
  if (low.includes("tiktok.com")) return "tiktok";
  if (low.includes("youtube.com") || low.includes("youtu.be")) return "youtube";
  if (low.includes("facebook.com") || low.includes("fb.watch") || low.includes("fb.com")) return "facebook";
  if (low.includes("instagram.com") || low.includes("instagr.am")) return "instagram";
  if (low.includes("x.com") || low.includes("twitter.com") || low.includes("t.co")) return "x";
  return "auto";
}

function extractLinks(input: string): string[] {
  const matches = input.match(URL_REGEX) || [];
  return matches.map((m) => m.replace(/["')\]}.,!?;:。，！？》】]+$/, ""));
}

function QuickAddContent() {
  const { t, locale, backendOnline, confirm, user, refreshUser } = useApp();
  const isVi = locale === "vi";
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<"single" | "batch">("single");
  const [sourcePlatform, setSourcePlatform] = useState<SourcePlatform>("auto");
  const [urlInput, setUrlInput] = useState("");
  const [channelId, setChannelId] = useState<string>("");
  const [targetLanguage, setTargetLanguage] = useState<TargetLanguage>("vi");
  const [hardsubMode, setHardsubMode] = useState<HardsubMode>("box_overlay");
  const [blurVisibility, setBlurVisibility] = useState<BlurVisibilityMode>("with_subtitle");
  const [autoApprove, setAutoApprove] = useState(false);
  const [copyrightConfirmed, setCopyrightConfirmed] = useState(false);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pollResetTick, setPollResetTick] = useState(0);
  const jobsRef = useRef<VideoJob[]>(jobs);
  jobsRef.current = jobs;

  useEffect(() => {
    try {
      if (window.localStorage.getItem("subpilot_copyright_ok") === "1") {
        setCopyrightConfirmed(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleToggleCopyright = (checked: boolean) => {
    setCopyrightConfirmed(checked);
    try {
      window.localStorage.setItem("subpilot_copyright_ok", checked ? "1" : "0");
    } catch {
      // ignore storage errors
    }
  };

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

  const hasActiveJobs = useMemo(() => jobs.some((j) => isJobActive(j.status)), [jobs]);

  const jobFingerprint = (list: VideoJob[]): string =>
    list
      .map((j) => `${j.id}:${j.status}:${j.provider_used || ""}:${j.source_title || ""}:${j.error_message || ""}`)
      .join("|");

  const { intervalSec } = useAdaptivePoll({
    enabled: hasActiveJobs && Boolean(backendOnline),
    resetKey: pollResetTick,
    onPoll: async () => {
      const prevSig = jobFingerprint(jobsRef.current);
      const list = await api.listJobs();
      setJobs(list);
      return jobFingerprint(list) !== prevSig;
    },
  });

  const detectedLinks = useMemo(() => extractLinks(urlInput), [urlInput]);
  const detectedPlatform = useMemo(
    () => (detectedLinks.length > 0 ? detectPlatformFromUrl(detectedLinks[0]) : "auto"),
    [detectedLinks]
  );
  const effectivePlatform = sourcePlatform === "auto" ? detectedPlatform : sourcePlatform;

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
    if (!copyrightConfirmed) {
      setErrorMsg(
        isVi
          ? "Vui lòng xác nhận cam kết quyền sử dụng hợp pháp & bản quyền trước khi bắt đầu xử lý."
          : "Please confirm you have lawful rights to process this media before continuing."
      );
      return;
    }

    setSubmitting(true);
    setNotice(null);
    try {
      if (mode === "single" && detectedLinks.length === 1) {
        const created = await api.createJob({
          source_url: detectedLinks[0],
          source_platform: sourcePlatform,
          channel_id: channelId || null,
          target_language: targetLanguage,
          hardsub_mode: hardsubMode,
          blur_visibility: hardsubMode === "blur" ? blurVisibility : undefined,
          auto_approve: autoApprove,
        });
        setJobs((prev) => [created, ...prev]);
      } else {
        const res = await api.createJobsBatch({
          source_urls: detectedLinks,
          source_platform: sourcePlatform,
          channel_id: channelId || null,
          target_language: targetLanguage,
          hardsub_mode: hardsubMode,
          blur_visibility: hardsubMode === "blur" ? blurVisibility : undefined,
          auto_approve: autoApprove,
        });
        setJobs((prev) => [...res.created, ...prev]);
      }
      setUrlInput("");
      setPollResetTick((n) => n + 1);
      setNotice(`+${detectedLinks.length} job(s) added to queue.`);
      void refreshUser();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create job");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetry = async (jobId: string) => {
    const ok = await confirm({
      title: isVi ? "Chạy lại video này?" : "Retry this job?",
      description: isVi
        ? "Hệ thống sẽ xử lý lại từ bước tải/dịch hoặc render."
        : "The job will be re-queued and processed again.",
      confirmLabel: isVi ? "Chạy lại" : "Retry",
      tone: "accent",
    });
    if (!ok) return;

    setErrorMsg(null);
    try {
      const updated = await api.retryJob(jobId);
      setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
      setPollResetTick((n) => n + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to retry job");
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    const ok = await confirm({
      title: isVi ? "Xóa video này?" : "Delete this video job?",
      description: isVi
        ? "Hành động này sẽ xóa vĩnh viễn bản ghi trong database và toàn bộ file video trên Backblaze B2."
        : "This permanently deletes the database record and all media files on Backblaze B2.",
      confirmLabel: isVi ? "Xóa vĩnh viễn" : "Delete",
      tone: "danger",
    });
    if (!ok) return;

    setErrorMsg(null);
    try {
      await api.deleteJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete job");
    }
  };

  const handleClearQueue = async (onlyFailed: boolean) => {
    const targets = onlyFailed ? jobs.filter((j) => j.status === "FAILED") : jobs;
    if (targets.length === 0) return;
    const ok = await confirm({
      title: onlyFailed
        ? isVi
          ? `Xóa ${targets.length} video bị lỗi?`
          : `Delete ${targets.length} failed jobs?`
        : isVi
          ? `Xóa toàn bộ ${targets.length} video trong hàng đợi?`
          : `Clear all ${targets.length} jobs in queue?`,
      description: isVi
        ? "Các bản ghi và file video liên quan trên lưu trữ đám mây sẽ bị xóa vĩnh viễn và không thể hoàn tác."
        : "All selected records and associated cloud media files will be permanently deleted.",
      confirmLabel: isVi ? "Xóa tất cả" : "Clear",
      tone: "danger",
    });
    if (!ok) return;

    setErrorMsg(null);
    try {
      await Promise.all(targets.map((j) => api.deleteJob(j.id)));
      const deletedIds = new Set(targets.map((j) => j.id));
      setJobs((prev) => prev.filter((j) => !deletedIds.has(j.id)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to clear queue");
    }
  };

  return (
    <div className="space-y-10">
      {/* Page Header */}
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
          {t.quickAdd.title}
        </h1>
        <p className="text-sm text-[var(--muted)]">{t.quickAdd.subtitle}</p>
      </div>

      {/* Main Submission Workbench */}
      <form onSubmit={handleSubmit} className="surface-muted p-5 md:p-6 space-y-5">
        {/* Top Row: Segmented Mode Switch + Detected Count */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setMode("single")}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 transition-colors duration-150 ${
                mode === "single"
                  ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              {t.quickAdd.singleMode}
            </button>
            <button
              type="button"
              onClick={() => setMode("batch")}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1.5 transition-colors duration-150 ${
                mode === "batch"
                  ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {t.quickAdd.batchMode}
            </button>
          </div>

          {detectedLinks.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.quickAdd.detectedLinks.replace("{count}", String(detectedLinks.length))}
            </span>
          )}
          {user && user.role !== "admin" && Number(user.monthly_job_limit || 0) > 0 && (
            <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--muted)]">
              {isVi ? "Còn lại" : "Remaining"}:{" "}
              <strong className="text-[var(--text)]">
                {Math.max(0, Number(user.monthly_job_limit) - Number(user.jobs_used_this_month || 0))}/
                {user.monthly_job_limit}
              </strong>{" "}
              video
            </span>
          )}
        </div>

        {/* Source Platform Selector (Connected Segmented Bar) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <label className="font-medium text-[var(--muted)]">
              Nguồn video
            </label>
            <span className="text-[var(--muted)]">
              Route:{" "}
              <strong className="font-medium text-[var(--text)]">
                {effectivePlatform === "auto"
                  ? "Auto"
                  : effectivePlatform === "douyin" || effectivePlatform === "tiktok"
                  ? `${effectivePlatform.toUpperCase()} (zsangtao → tikwm → ytdlp)`
                  : `${effectivePlatform.toUpperCase()} (yt-dlp HD)`}
              </strong>
            </span>
          </div>
          <div className="inline-flex flex-wrap rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 gap-0.5">
            {SOURCE_PLATFORMS.map((sp) => {
              const active = sourcePlatform === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSourcePlatform(sp.id)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* URL Input */}
        <textarea
          rows={mode === "batch" ? 5 : 3}
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          placeholder={mode === "batch" ? t.quickAdd.batchPlaceholder : t.quickAdd.urlPlaceholder}
          className="input-field font-mono text-xs md:text-sm leading-relaxed resize-y"
        />

        {/* Channel + Output Language + Hardsub */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              {t.quickAdd.outputLangLabel}
            </label>
            <div className="grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
              {(["vi", "en"] as TargetLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setTargetLanguage(lang)}
                  className={`rounded py-1.5 text-xs font-medium transition-colors duration-150 ${
                    targetLanguage === lang
                      ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {lang === "vi" ? "Tiếng Việt" : "English"}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
            {hardsubMode === "blur" && (
              <div className="mt-2 grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 gap-0.5">
                {(
                  [
                    {
                      id: "with_subtitle" as BlurVisibilityMode,
                      label: isVi ? "Theo phụ đề" : "With subtitles",
                    },
                    {
                      id: "always" as BlurVisibilityMode,
                      label: isVi ? "Xuyên suốt video" : "Always on",
                    },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBlurVisibility(opt.id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                      blurVisibility === opt.id
                        ? "bg-[#D94A27] text-white"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions + Copyright Attestation */}
        <div className="space-y-4 pt-4 border-t border-[var(--border)]">
          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)]/70 px-3 py-2.5 text-xs leading-relaxed text-[var(--muted)]">
            <input
              type="checkbox"
              checked={copyrightConfirmed}
              onChange={(e) => handleToggleCopyright(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-[var(--border)] accent-[#D94A27]"
            />
            <span>
              {isVi ? (
                <>
                  Tôi xác nhận có quyền sử dụng hợp pháp đối với nội dung từ đường dẫn này và tự chịu toàn bộ trách nhiệm về bản quyền theo{" "}
                  <Link href="/terms" className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]">
                    Điều khoản sử dụng
                  </Link>{" "}
                  (Luật SHTT Việt Nam).
                </>
              ) : (
                <>
                  I confirm I have lawful rights or permission to process this media and accept sole copyright responsibility under the{" "}
                  <Link href="/terms" className="font-medium text-[#D94A27] underline underline-offset-2 dark:text-[#F06441]">
                    Terms of Service
                  </Link>
                  .
                </>
              )}
            </span>
          </label>

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[var(--muted)]">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border)] accent-[#D94A27]"
              />
              <span>{t.quickAdd.autoApprove}</span>
            </label>

            <button
              type="submit"
              disabled={submitting || detectedLinks.length === 0 || !copyrightConfirmed}
              className="btn-accent sm:w-auto w-full disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {submitting
                ? t.quickAdd.submitting
                : mode === "batch" || detectedLinks.length > 1
                ? t.quickAdd.submitBatch
                : t.quickAdd.submitSingle}
            </button>
          </div>
        </div>

        {notice && (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">{notice}</p>
        )}
        {errorMsg && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
        )}
      </form>

      {/* Recent Jobs Queue — Flat Hairline Rows */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {t.quickAdd.recentJobs} ({jobs.length})
            </h2>
            {hasActiveJobs && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {isVi ? `Tự cập nhật · ${intervalSec}s` : `Auto-sync · ${intervalSec}s`}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {jobs.some((j) => j.status === "FAILED") && (
              <button
                type="button"
                onClick={() => void handleClearQueue(true)}
                className="btn-secondary text-xs py-1.5 text-rose-600 dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xoá lỗi
              </button>
            )}
            {jobs.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearQueue(false)}
                className="btn-secondary text-xs py-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xoá tất cả
              </button>
            )}
            <button type="button" onClick={() => void loadData()} className="btn-secondary text-xs py-1.5">
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              {t.common.refresh}
            </button>
          </div>
        </div>

        {jobs.length === 0 && !loading ? (
          <div className="rounded-lg border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">
            {t.quickAdd.emptyJobs}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--muted)]">
                    <StatusBadge status={job.status} />
                    <span>·</span>
                    <span className="font-medium uppercase">{job.target_language}</span>
                    {job.provider_used && (
                      <>
                        <span>·</span>
                        <span>{job.provider_used}</span>
                      </>
                    )}
                  </div>
                  <p className="truncate text-sm font-medium text-[var(--text)]">
                    {job.source_title || job.source_url}
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--muted)]">{job.source_url}</p>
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
                  <button
                    type="button"
                    onClick={() => void handleDeleteJob(job.id)}
                    title={t.common.delete}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] transition-colors duration-150 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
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
