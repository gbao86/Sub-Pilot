"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { StatusBadge } from "@/components/app-shell";
import { api } from "@/lib/api";
import type { Channel, PublishMode, ScheduledPost, VideoJob } from "@/lib/types";

function formatVNTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function SchedulePage() {
  const { t, locale, backendOnline, confirm } = useApp();
  const isVi = locale === "vi";

  const [posts, setPosts] = useState<ScheduledPost[]>([]);
  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [showForm, setShowForm] = useState(false);

  const [jobId, setJobId] = useState("");
  const [channelId, setChannelId] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [caption, setCaption] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setErrorMsg(null);
      try {
        const [p, j, c] = await Promise.all([
          api.listSchedule(),
          api.listJobs(),
          api.listChannels(),
        ]);
        setPosts(p);
        setJobs(j);
        setChannels(c);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Failed to load schedule from Backend API");
      }
    };
    void load();
  }, [backendOnline]);

  const readyJobs = jobs.filter((j) => j.status === "READY");

  const stats = {
    pending: posts.filter((p) => p.status === "PENDING").length,
    published: posts.filter((p) => p.status === "PUBLISHED").length,
    drafted: posts.filter((p) => p.status === "DRAFTED").length,
    failed: posts.filter((p) => p.status === "FAILED").length,
  };

  const handleToggleTikTokMode = async (post: ScheduledPost) => {
    if (post.publish_mode === "facebook_reels_api") return;
    const cycle: PublishMode[] = ["tiktok_zernio", "tiktok_api_draft", "tiktok_playwright"];
    const idx = cycle.indexOf(post.publish_mode);
    const nextMode: PublishMode = cycle[(idx + 1) % cycle.length];

    const ok = await confirm({
      title: isVi ? "Chuyển chế độ đăng TikTok?" : "Switch TikTok publish mode?",
      description: isVi
        ? `Đổi lịch đăng này từ "${modeLabel(post.publish_mode)}" sang "${modeLabel(nextMode)}".`
        : `Change this scheduled post from "${modeLabel(post.publish_mode)}" to "${modeLabel(nextMode)}".`,
      confirmLabel: isVi ? "Chuyển chế độ" : "Switch mode",
      tone: "primary",
    });
    if (!ok) return;

    setErrorMsg(null);
    try {
      const updated = await api.updateSchedule(post.id, { publish_mode: nextMode });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? updated : p)));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update publish mode");
    }
  };

  const handleDelete = async (postId: string) => {
    const ok = await confirm({
      title: isVi ? "Xóa lịch đăng này?" : "Delete this scheduled post?",
      description: isVi
        ? "Bài viết sẽ bị hủy khỏi hàng đợi tự động đăng và không thể khôi phục."
        : "This post will be removed from the publishing queue.",
      confirmLabel: isVi ? "Xóa lịch đăng" : "Delete",
      tone: "danger",
    });
    if (!ok) return;

    setErrorMsg(null);
    try {
      await api.deleteSchedule(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete scheduled post");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobId || !channelId || !scheduledAt || !caption.trim()) return;

    const ch = channels.find((c) => c.id === channelId);
    const isoDate = new Date(scheduledAt).toISOString();

    setErrorMsg(null);
    try {
      const created = await api.createSchedule({
        job_id: jobId,
        channel_id: channelId,
        publish_mode: ch?.publish_mode,
        caption: caption.trim(),
        scheduled_at: isoDate,
      });
      setPosts((prev) => [created, ...prev]);
      setShowForm(false);
      setCaption("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to create schedule");
    }
  };

  const handleJobSelect = (selectedId: string) => {
    setJobId(selectedId);
    const found = jobs.find((j) => j.id === selectedId);
    if (found?.selected_caption) {
      setCaption(found.selected_caption);
    }
  };

  const modeLabel = (mode: PublishMode) => {
    if (mode === "tiktok_zernio") return t.schedule.modeZernio;
    if (mode === "tiktok_api_draft") return t.schedule.modeDraft;
    if (mode === "tiktok_playwright") return t.schedule.modeAuto;
    return t.schedule.modeFb;
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
            {t.schedule.title}
          </h1>
          <p className="text-sm text-[var(--muted)]">{t.schedule.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="btn-primary self-start sm:self-auto"
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? t.common.cancel : t.schedule.newPost}
        </button>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </p>
      )}

      {/* Flat Hairline Metric Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[var(--border)] border-y border-[var(--border)]">
        {[
          { label: t.schedule.stats.pending, value: stats.pending, tone: "text-amber-600 dark:text-amber-400" },
          { label: t.schedule.stats.published, value: stats.published, tone: "text-emerald-700 dark:text-emerald-400" },
          { label: t.schedule.stats.drafted, value: stats.drafted, tone: "text-[var(--text)]" },
          { label: t.schedule.stats.failed, value: stats.failed, tone: "text-rose-600 dark:text-rose-400" },
        ].map((kpi) => (
          <div key={kpi.label} className="px-4 py-3.5 first:pl-0">
            <div className="text-xs font-medium text-[var(--muted)]">{kpi.label}</div>
            <div className={`mt-1 text-2xl font-semibold tracking-tight ${kpi.tone}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Create Schedule Form */}
      {showForm && (
        <form onSubmit={handleCreate} className="surface-muted p-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
                {t.schedule.selectReadyJob}
              </label>
              <select
                required
                value={jobId}
                onChange={(e) => handleJobSelect(e.target.value)}
                className="input-field"
              >
                <option value="">-- Select video --</option>
                {readyJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {(j.source_title || j.source_url).slice(0, 48)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
                {t.schedule.selectChannel}
              </label>
              <select
                required
                value={channelId}
                onChange={(e) => setChannelId(e.target.value)}
                className="input-field"
              >
                <option value="">-- Select channel --</option>
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.name} ({ch.platform})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
                {t.schedule.scheduleTime}
              </label>
              <input
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
              {t.schedule.captionLabel}
            </label>
            <textarea
              rows={3}
              required
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="input-field"
            />
          </div>

          <div className="flex justify-end">
            <button type="submit" className="btn-accent">
              <CalendarClock className="h-4 w-4" />
              {t.schedule.createSchedule}
            </button>
          </div>
        </form>
      )}

      {/* Queue List — Flat Hairline Rows */}
      {posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">
          {t.schedule.emptyQueue}
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {posts.map((post) => {
            const ch = channels.find((c) => c.id === post.channel_id);
            const isTikTok = post.publish_mode !== "facebook_reels_api";
            return (
              <div
                key={post.id}
                className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--muted)]">
                    <StatusBadge status={post.status} />
                    <span>·</span>
                    <span className="font-semibold text-[var(--text)]">
                      {ch?.name || post.channel_id}
                    </span>
                    <span>·</span>
                    <span>{formatVNTime(post.scheduled_at)}</span>
                  </div>
                  <p className="text-sm text-[var(--text)] line-clamp-2">
                    {post.caption}
                  </p>
                  {post.error_message && (
                    <p className="text-xs text-rose-600 dark:text-rose-400">{post.error_message}</p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isTikTok ? (
                    <button
                      type="button"
                      title={t.schedule.switchHint}
                      onClick={() => void handleToggleTikTokMode(post)}
                      className="btn-secondary text-xs py-1.5"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5 text-[#D94A27] dark:text-[#F06441]" />
                      {modeLabel(post.publish_mode)}
                    </button>
                  ) : (
                    <span className="text-xs font-medium text-[var(--muted)] px-2">
                      {modeLabel(post.publish_mode)}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleDelete(post.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] transition-colors duration-150 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
