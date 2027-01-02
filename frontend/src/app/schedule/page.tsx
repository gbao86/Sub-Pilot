"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownWideNarrow,
  ArrowLeftRight,
  ArrowUpNarrowWide,
  Calendar,
  CalendarClock,
  Filter,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { StatusBadge } from "@/components/app-shell";
import { api } from "@/lib/api";
import type { Channel, PublishMode, ScheduledPost, ScheduleStatus, VideoJob } from "@/lib/types";

type DatePreset = "all" | "today" | "tomorrow" | "last7" | "custom";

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

function getVNDateKey(input: Date | string): string {
  try {
    const dt = typeof input === "string" ? new Date(input) : input;
    if (Number.isNaN(dt.getTime())) return "";
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dt);
  } catch {
    return "";
  }
}

function shiftVNDateKey(base: Date, offsetDays: number): string {
  return getVNDateKey(new Date(base.getTime() + offsetDays * 86_400_000));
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

  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ScheduleStatus>("ALL");
  const [datePreset, setDatePreset] = useState<DatePreset>("all");
  const [customDate, setCustomDate] = useState<string>("");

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
    publishing: posts.filter((p) => p.status === "PUBLISHING").length,
    published: posts.filter((p) => p.status === "PUBLISHED").length,
    drafted: posts.filter((p) => p.status === "DRAFTED").length,
    failed: posts.filter((p) => p.status === "FAILED").length,
  };

  const filteredPosts = useMemo(() => {
    const now = new Date();
    const todayKey = getVNDateKey(now);
    const tomorrowKey = shiftVNDateKey(now, 1);
    const last7MinKey = shiftVNDateKey(now, -6);

    const list = posts.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (datePreset === "all") return true;
      const postKey = getVNDateKey(p.scheduled_at);
      if (!postKey) return false;
      if (datePreset === "today") return postKey === todayKey;
      if (datePreset === "tomorrow") return postKey === tomorrowKey;
      if (datePreset === "last7") return postKey >= last7MinKey && postKey <= todayKey;
      if (datePreset === "custom" && customDate) return postKey === customDate;
      return true;
    });

    return [...list].sort((a, b) => {
      const ta = Date.parse(a.scheduled_at) || 0;
      const tb = Date.parse(b.scheduled_at) || 0;
      return sortOrder === "desc" ? tb - ta : ta - tb;
    });
  }, [posts, statusFilter, datePreset, customDate, sortOrder]);

  const hasActiveFilters = statusFilter !== "ALL" || datePreset !== "all";

  const clearFilters = () => {
    setStatusFilter("ALL");
    setDatePreset("all");
    setCustomDate("");
  };

  const statusOptions: Array<{ id: "ALL" | ScheduleStatus; label: string; count: number }> = [
    { id: "ALL", label: isVi ? "Tất cả" : "All", count: posts.length },
    { id: "PENDING", label: t.schedule.stats.pending, count: stats.pending },
    ...(stats.publishing > 0
      ? [{ id: "PUBLISHING" as ScheduleStatus, label: t.status.PUBLISHING, count: stats.publishing }]
      : []),
    { id: "PUBLISHED", label: t.schedule.stats.published, count: stats.published },
    { id: "DRAFTED", label: t.schedule.stats.drafted, count: stats.drafted },
    { id: "FAILED", label: t.schedule.stats.failed, count: stats.failed },
  ];

  const dateOptions: Array<{ id: Exclude<DatePreset, "custom">; label: string }> = [
    { id: "all", label: isVi ? "Tất cả ngày" : "All dates" },
    { id: "today", label: isVi ? "Hôm nay" : "Today" },
    { id: "tomorrow", label: isVi ? "Ngày mai" : "Tomorrow" },
    { id: "last7", label: isVi ? "7 ngày qua" : "Last 7 days" },
  ];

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

      {/* Flat Hairline Metric Bar (click to quick-filter by status) */}
      <div className="grid grid-cols-2 gap-px border-y border-[var(--border)] bg-[var(--border)] md:grid-cols-4">
        {[
          { status: "PENDING" as ScheduleStatus, label: t.schedule.stats.pending, value: stats.pending, tone: "text-amber-600 dark:text-amber-400" },
          { status: "PUBLISHED" as ScheduleStatus, label: t.schedule.stats.published, value: stats.published, tone: "text-emerald-700 dark:text-emerald-400" },
          { status: "DRAFTED" as ScheduleStatus, label: t.schedule.stats.drafted, value: stats.drafted, tone: "text-[var(--text)]" },
          { status: "FAILED" as ScheduleStatus, label: t.schedule.stats.failed, value: stats.failed, tone: "text-rose-600 dark:text-rose-400" },
        ].map((kpi) => {
          const active = statusFilter === kpi.status;
          return (
            <button
              key={kpi.status}
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === kpi.status ? "ALL" : kpi.status))}
              className={`px-3.5 py-3.5 text-left transition-colors duration-150 sm:px-4 hover:bg-[var(--surface)] ${
                active
                  ? "bg-[var(--surface)] ring-1 ring-inset ring-[#121212]/15 dark:ring-[#F3F3F1]/25"
                  : "bg-[var(--bg)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--muted)]">
                <span>{kpi.label}</span>
                {active && (
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D94A27] dark:bg-[#F06441]" />
                )}
              </div>
              <div className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${kpi.tone}`}>
                {kpi.value}
              </div>
            </button>
          );
        })}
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

      {/* Filter & Sort Toolbar */}
      {posts.length > 0 && (
        <div className="space-y-3">
          {/* Row 1: Status Filter + Sort Order */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                <Filter className="h-3.5 w-3.5" />
                {isVi ? "Trạng thái" : "Status"}
              </span>
              <div className="inline-flex flex-wrap gap-0.5 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {statusOptions.map((opt) => {
                  const active = statusFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                        active
                          ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          active ? "opacity-80" : "opacity-60"
                        }`}
                      >
                        {opt.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
              className="btn-secondary self-start lg:self-auto py-1.5 text-xs"
            >
              {sortOrder === "desc" ? (
                <ArrowDownWideNarrow className="h-3.5 w-3.5" />
              ) : (
                <ArrowUpNarrowWide className="h-3.5 w-3.5" />
              )}
              {sortOrder === "desc"
                ? isVi
                  ? "Mới nhất → Cũ nhất"
                  : "Newest first"
                : isVi
                ? "Cũ nhất → Mới nhất"
                : "Oldest first"}
            </button>
          </div>

          {/* Row 2: Date Quick Filters + Exact Date Picker + Result Count */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                <Calendar className="h-3.5 w-3.5" />
                {isVi ? "Ngày" : "Date"}
              </span>
              <div className="inline-flex flex-wrap gap-0.5 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
                {dateOptions.map((opt) => {
                  const active = datePreset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDatePreset(opt.id);
                        setCustomDate("");
                      }}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                        active
                          ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <input
                type="date"
                value={customDate}
                title={isVi ? "Chọn ngày cụ thể (giờ VN)" : "Pick exact date (VN time)"}
                aria-label={isVi ? "Lọc theo ngày cụ thể" : "Filter by exact date"}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomDate(val);
                  setDatePreset(val ? "custom" : "all");
                }}
                className={`input-field w-auto py-1 text-xs ${
                  datePreset === "custom"
                    ? "border-[#121212] dark:border-[#F3F3F1]"
                    : ""
                }`}
              />
            </div>

            {hasActiveFilters && (
              <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                <span className="font-mono tabular-nums">
                  {isVi
                    ? `Hiển thị ${filteredPosts.length}/${posts.length}`
                    : `Showing ${filteredPosts.length}/${posts.length}`}
                </span>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-xs font-medium text-[var(--text)] transition-colors hover:bg-[var(--surface)]"
                >
                  <X className="h-3 w-3" />
                  {isVi ? "Xoá bộ lọc" : "Clear filters"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Queue List — Flat Hairline Rows */}
      {posts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] p-10 text-center text-sm text-[var(--muted)]">
          {t.schedule.emptyQueue}
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--border)] p-10 text-center space-y-3">
          <p className="text-sm text-[var(--muted)]">
            {isVi
              ? "Không có lịch đăng nào khớp bộ lọc hiện tại."
              : "No scheduled posts match the current filters."}
          </p>
          <button type="button" onClick={clearFilters} className="btn-secondary text-xs py-1.5">
            <X className="h-3.5 w-3.5" />
            {isVi ? "Xoá bộ lọc" : "Clear filters"}
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {filteredPosts.map((post) => {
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
