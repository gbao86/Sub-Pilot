"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Lock, RefreshCw } from "lucide-react";
import { useApp } from "@/components/providers";
import { StatusBadge } from "@/components/app-shell";
import { VietQRModal } from "@/components/vietqr-modal";
import { api } from "@/lib/api";
import { getPlanDisplayName, hasAnalyticsAccess } from "@/lib/plans";
import type {
  AdminAnalyticsResponse,
  DailyMetricPoint,
  KeyCount,
  UserAnalyticsResponse,
} from "@/lib/types";

type ViewScope = "admin" | "user";
type AdminSection = "overview" | "users" | "pipeline" | "publishing" | "errors";

function formatShortDate(iso?: string | null, isVi = true): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(isVi ? "vi-VN" : "en-US", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatDateTime(iso?: string | null, isVi = true): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(isVi ? "vi-VN" : "en-US", {
      timeZone: "Asia/Ho_Chi_Minh",
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function ActivityBarChart({
  data,
  showFailed,
  isVi,
}: {
  data: DailyMetricPoint[];
  showFailed?: boolean;
  isVi: boolean;
}) {
  const maxVal = useMemo(() => {
    let m = 1;
    for (const d of data) {
      if (d.jobs > m) m = d.jobs;
      if (d.published > m) m = d.published;
      if (showFailed && d.failed_jobs > m) m = d.failed_jobs;
    }
    return m;
  }, [data, showFailed]);

  const chartH = 160;
  const chartW = 700;
  const padLeft = 30;
  const padRight = 10;
  const padTop = 14;
  const padBottom = 26;
  const innerW = chartW - padLeft - padRight;
  const innerH = chartH - padTop - padBottom;
  const groupW = data.length > 0 ? innerW / data.length : innerW;
  const barCount = showFailed ? 3 : 2;
  const barGap = 2;
  const barW = Math.max(4, Math.min(14, (groupW - 10 - barGap * (barCount - 1)) / barCount));
  const yTicks = [0, Math.ceil(maxVal / 2), maxVal];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-5 text-xs text-[var(--muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#121212] dark:bg-[#E5E5E0]" />
          {isVi ? "Video xử lý" : "Jobs created"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#D94A27] dark:bg-[#F06441]" />
          {isVi ? "Đã đăng / gửi nháp" : "Published / drafted"}
        </span>
        {showFailed && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-600" />
            {isVi ? "Lỗi" : "Failed"}
          </span>
        )}
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          className="h-44 w-full min-w-[520px]"
          role="img"
          aria-label={isVi ? "Biểu đồ hoạt động 14 ngày gần nhất" : "14-day activity chart"}
        >
          {yTicks.map((tick, idx) => {
            const y = padTop + innerH - (tick / maxVal) * innerH;
            return (
              <g key={`${tick}-${idx}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={chartW - padRight}
                  y2={y}
                  stroke="currentColor"
                  className="text-[var(--border)]"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[var(--muted)] text-[10px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {data.map((d, i) => {
            const cx = padLeft + i * groupW + groupW / 2;
            const totalBarsW = barCount * barW + (barCount - 1) * barGap;
            const startX = cx - totalBarsW / 2;

            const jobsH = d.jobs > 0 ? Math.max(2, (d.jobs / maxVal) * innerH) : 0;
            const pubH = d.published > 0 ? Math.max(2, (d.published / maxVal) * innerH) : 0;
            const failH = d.failed_jobs > 0 ? Math.max(2, (d.failed_jobs / maxVal) * innerH) : 0;

            const showLabel = i % 2 === 0 || i === data.length - 1;

            return (
              <g key={d.date}>
                <title>
                  {`${d.date}: ${d.jobs} ${isVi ? "video" : "jobs"}, ${d.published} ${
                    isVi ? "đã đăng" : "published"
                  }${showFailed ? `, ${d.failed_jobs} ${isVi ? "lỗi" : "failed"}` : ""}`}
                </title>
                <rect
                  x={startX}
                  y={padTop + innerH - jobsH}
                  width={barW}
                  height={jobsH}
                  rx={1.5}
                  className="fill-[#121212] dark:fill-[#E5E5E0]"
                />
                <rect
                  x={startX + barW + barGap}
                  y={padTop + innerH - pubH}
                  width={barW}
                  height={pubH}
                  rx={1.5}
                  className="fill-[#D94A27] dark:fill-[#F06441]"
                />
                {showFailed && (
                  <rect
                    x={startX + 2 * (barW + barGap)}
                    y={padTop + innerH - failH}
                    width={barW}
                    height={failH}
                    rx={1.5}
                    className="fill-rose-600"
                  />
                )}
                {showLabel && (
                  <text
                    x={cx}
                    y={chartH - 8}
                    textAnchor="middle"
                    className="fill-[var(--muted)] text-[10px]"
                  >
                    {d.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function HorizontalBreakdown({
  title,
  items,
  labelFormatter,
  emptyText,
}: {
  title: string;
  items: KeyCount[];
  labelFormatter?: (key: string) => string;
  emptyText: string;
}) {
  const total = items.reduce((acc, item) => acc + item.count, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
        <h3 className="text-sm font-semibold text-[var(--text)]">{title}</h3>
        <span className="text-xs text-[var(--muted)]">{total}</span>
      </div>

      {items.length === 0 || total === 0 ? (
        <p className="py-3 text-sm text-[var(--muted)]">{emptyText}</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
            const displayLabel = labelFormatter ? labelFormatter(item.key) : item.key;
            return (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-medium text-[var(--text)]">{displayLabel}</span>
                  <span className="shrink-0 text-[var(--muted)]">
                    {item.count} ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                  <div
                    className="h-full rounded-full bg-[#121212] transition-[width] duration-300 dark:bg-[#F3F3F1]"
                    style={{ width: `${Math.max(2, pct)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AnalyticsPage() {
  const { locale, user, t, backendOnline } = useApp();
  const isVi = locale === "vi";
  const isAdmin = user?.role === "admin";
  const canViewAnalytics = hasAnalyticsAccess(user);

  const [scope, setScope] = useState<ViewScope>(isAdmin ? "admin" : "user");
  const [adminSection, setAdminSection] = useState<AdminSection>("overview");
  const [userStats, setUserStats] = useState<UserAnalyticsResponse | null>(null);
  const [adminStats, setAdminStats] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  useEffect(() => {
    setScope(isAdmin ? "admin" : "user");
  }, [isAdmin]);

  const loadAnalytics = useCallback(
    async (targetScope: ViewScope) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        if (targetScope === "admin" && isAdmin) {
          const data = await api.getAdminAnalytics();
          setAdminStats(data);
        } else {
          const data = await api.getMyAnalytics();
          setUserStats(data);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : isVi
              ? "Không thể tải dữ liệu phân tích."
              : "Failed to load analytics data."
        );
      } finally {
        setLoading(false);
      }
    },
    [isAdmin, isVi]
  );

  useEffect(() => {
    if (!user || !canViewAnalytics) {
      setLoading(false);
      return;
    }
    void loadAnalytics(scope);
  }, [user, canViewAnalytics, scope, backendOnline, loadAnalytics]);

  const formatMode = (key: string) => {
    const map: Record<string, string> = {
      tiktok_zernio: "TikTok via Zernio",
      tiktok_api_draft: "TikTok Official API",
      tiktok_playwright: "TikTok Cookies",
      facebook_reels_api: "Facebook Reels API",
    };
    return map[key] || key;
  };

  const formatPlatform = (key: string) => {
    if (key === "tiktok") return "TikTok";
    if (key === "facebook_reels") return "Facebook Reels";
    return key;
  };

  const formatStatus = (key: string) => {
    return (t.status as Record<string, string>)[key] || key;
  };

  const formatHardsub = (key: string) => {
    return (t.hardsub as Record<string, string>)[key] || key;
  };

  const formatLanguage = (key: string) => {
    if (key === "vi") return isVi ? "Tiếng Việt (VI)" : "Vietnamese (VI)";
    if (key === "en") return "English (EN)";
    return key.toUpperCase();
  };

  const emptyLabel = isVi ? "Chưa có dữ liệu." : "No data yet.";

  if (user && !canViewAnalytics) {
    return (
      <div className="max-w-2xl space-y-8 py-4">
        <div className="space-y-2.5">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
            {isVi ? "Mở khóa báo cáo phân tích hiệu suất" : "Unlock performance analytics"}
          </h1>
          <p className="max-w-[60ch] text-sm leading-relaxed text-[var(--muted)]">
            {isVi
              ? "Tính năng theo dõi số liệu chi tiết chỉ mở cho tài khoản đăng ký gói Pro Tháng (30 ngày) và Studio Quý (90 ngày)."
              : "Detailed analytics and performance tracking are available exclusively on Pro Monthly (30 days) and Studio Quarterly (90 days) plans."}
          </p>
        </div>

        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[13px] font-medium text-[var(--muted)]">
              {isVi ? "Gói hiện tại" : "Current plan"}
            </span>
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text)]">
              <Lock className="h-3.5 w-3.5 text-[var(--muted)]" />
              {getPlanDisplayName(user.plan, isVi)}
            </span>
          </div>
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-[13px] font-medium text-[var(--muted)]">
              {isVi ? "Gói hỗ trợ" : "Eligible plans"}
            </span>
            <span className="text-sm font-medium text-[var(--text)] tabular-nums">
              {isVi
                ? "Pro Tháng (49.000đ / 30 ngày) · Studio Quý (119.000đ / 90 ngày)"
                : "Pro Monthly (49,000đ / 30 days) · Studio Quarterly (119,000đ / 90 days)"}
            </span>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold text-[var(--text)]">
            {isVi ? "Nội dung mở khóa khi nâng cấp" : "Included after upgrading"}
          </h2>
          <ul className="space-y-2 text-sm leading-relaxed text-[var(--muted)]">
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D94A27] dark:bg-[#F06441]" />
              <span>
                {isVi
                  ? "Biểu đồ hoạt động xử lý video và đăng bài trong 14 ngày gần nhất."
                  : "14-day chart of processed videos and scheduled publications."}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D94A27] dark:bg-[#F06441]" />
              <span>
                {isVi
                  ? "Tỷ lệ xử lý thành công, trạng thái hàng đợi và thống kê theo ngôn ngữ."
                  : "Processing success rate, queue status distribution, and language breakdown."}
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D94A27] dark:bg-[#F06441]" />
              <span>
                {isVi
                  ? "Tổng quan hiệu suất theo từng kênh TikTok và Facebook Reels đã kết nối."
                  : "Channel breakdown across your connected TikTok and Facebook Reels accounts."}
              </span>
            </li>
          </ul>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setUpgradeOpen(true)}
            className="btn-primary text-sm"
          >
            {isVi ? "Nâng cấp gói Tháng / Quý" : "Upgrade to Monthly or Quarterly"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <VietQRModal
          open={upgradeOpen}
          initialPlanId="monthly_30d"
          onClose={() => setUpgradeOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
            {scope === "admin"
              ? isVi
                ? "Phân tích hệ thống"
                : "System analytics"
              : isVi
                ? "Phân tích cá nhân"
                : "Personal analytics"}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            {scope === "admin"
              ? isVi
                ? "Tổng quan người dùng, hiệu suất pipeline AI, tình trạng đăng bài và nhật ký lỗi toàn hệ thống."
                : "System-wide view of users, AI pipeline performance, publishing channels, and error logs."
              : isVi
                ? "Số liệu xử lý video, kênh đã kết nối và lịch sử đăng bài thuộc tài khoản của bạn."
                : "Your personal video volume, connected channels, and publishing performance."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <div className="inline-flex rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setScope("admin")}
                className={`rounded px-3 py-1.5 transition-colors duration-150 ${
                  scope === "admin"
                    ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {isVi ? "Toàn hệ thống (Admin)" : "System (Admin)"}
              </button>
              <button
                type="button"
                onClick={() => setScope("user")}
                className={`rounded px-3 py-1.5 transition-colors duration-150 ${
                  scope === "user"
                    ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {isVi ? "Cá nhân của tôi" : "My stats"}
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadAnalytics(scope)}
            className="btn-secondary text-xs py-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t.common.refresh}
          </button>
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </p>
      )}

      {loading && !(scope === "admin" ? adminStats : userStats) ? (
        <div className="py-16 text-center text-sm text-[var(--muted)]">{t.common.loading}</div>
      ) : null}

      {/* ===================== USER VIEW ===================== */}
      {scope === "user" && userStats && (
        <div className="space-y-10">
          {/* 4-column hairline KPI strip */}
          <div className="grid grid-cols-2 gap-px border-y border-[var(--border)] bg-[var(--border)] md:grid-cols-4">
            <div className="bg-[var(--bg)] p-3.5 sm:p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                {isVi ? "Tổng video" : "Total videos"}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text)]">
                {userStats.summary.total_jobs}
              </div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">
                {userStats.summary.ready_jobs} {isVi ? "sẵn sàng" : "ready"} ·{" "}
                {userStats.summary.waiting_review} {isVi ? "chờ duyệt" : "review"}
              </div>
            </div>

            <div className="bg-[var(--bg)] p-3.5 sm:p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                {isVi ? "Tỷ lệ thành công" : "Success rate"}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400">
                {userStats.summary.success_rate_pct}%
              </div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">
                {userStats.summary.failed_jobs} {isVi ? "lỗi" : "failed"}
              </div>
            </div>

            <div className="bg-[var(--bg)] p-3.5 sm:p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                {isVi ? "Kênh đã kết nối" : "Connected channels"}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text)]">
                {userStats.summary.total_channels}
              </div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">
                {userStats.summary.active_channels} {isVi ? "đang hoạt động" : "active"}
              </div>
            </div>

            <div className="bg-[var(--bg)] p-3.5 sm:p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                {isVi ? "Đã đăng / Chờ đăng" : "Published / Pending"}
              </div>
              <div className="mt-1 text-2xl font-semibold tracking-tight text-[#D94A27] dark:text-[#F06441]">
                {userStats.summary.published_posts}
              </div>
              <div className="mt-0.5 text-xs text-[var(--muted)]">
                {userStats.summary.pending_posts} {isVi ? "đang chờ lịch" : "scheduled"}
              </div>
            </div>
          </div>

          {/* 14-day activity chart */}
          <section className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {isVi ? "Hoạt động 14 ngày gần nhất" : "Last 14 days activity"}
            </h2>
            <div className="surface-muted p-4 md:p-5">
              <ActivityBarChart data={userStats.daily_activity} isVi={isVi} />
            </div>
          </section>

          {/* 2-column breakdown */}
          <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <HorizontalBreakdown
              title={isVi ? "Trạng thái video" : "Videos by status"}
              items={userStats.jobs_by_status}
              labelFormatter={formatStatus}
              emptyText={emptyLabel}
            />
            <div className="space-y-8">
              <HorizontalBreakdown
                title={isVi ? "Ngôn ngữ phụ đề" : "Subtitle language"}
                items={userStats.jobs_by_language}
                labelFormatter={formatLanguage}
                emptyText={emptyLabel}
              />
              <HorizontalBreakdown
                title={isVi ? "Kênh theo chế độ đăng" : "Channels by publish mode"}
                items={userStats.channels_by_mode}
                labelFormatter={formatMode}
                emptyText={emptyLabel}
              />
            </div>
          </section>

          {/* Recent 6 jobs */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text)]">
                {isVi ? "Video xử lý gần đây" : "Recent videos"}
              </h2>
              <Link
                href="/"
                className="text-xs font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors duration-150"
              >
                {isVi ? "Xem tất cả" : "View all"}
              </Link>
            </div>

            {userStats.recent_jobs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border)] px-6 py-8 text-center text-sm text-[var(--muted)]">
                {emptyLabel}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {userStats.recent_jobs.map((job) => (
                  <div
                    key={job.id}
                    className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
                        <StatusBadge status={job.status} />
                        <span>·</span>
                        <span className="uppercase">{job.target_language}</span>
                        {job.provider_used && (
                          <>
                            <span>·</span>
                            <span>{job.provider_used}</span>
                          </>
                        )}
                        {job.created_at && (
                          <>
                            <span>·</span>
                            <span>{formatShortDate(job.created_at, isVi)}</span>
                          </>
                        )}
                      </div>
                      <p className="truncate text-sm font-medium text-[var(--text)]">
                        {job.title}
                      </p>
                    </div>
                    <Link
                      href={`/review?jobId=${encodeURIComponent(job.id)}`}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--text)] hover:text-[#D94A27] dark:hover:text-[#F06441] transition-colors duration-150"
                    >
                      {isVi ? "Mở Review" : "Review"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===================== ADMIN VIEW ===================== */}
      {scope === "admin" && isAdmin && adminStats && (
        <div className="space-y-8">
          {/* Underline Section Tabs */}
          <div className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto whitespace-nowrap border-b border-[var(--border)] px-4 sm:mx-0 sm:px-0">
            {(
              [
                { id: "overview", label: isVi ? "Tổng quan" : "Overview" },
                { id: "users", label: isVi ? `Người dùng (${adminStats.overview.total_users})` : `Users (${adminStats.overview.total_users})` },
                { id: "pipeline", label: isVi ? "Pipeline & Nguồn tải" : "Pipeline & Sources" },
                { id: "publishing", label: isVi ? "Đăng bài & Kênh" : "Publishing & Channels" },
                {
                  id: "errors",
                  label: isVi
                    ? `Nhật ký lỗi (${adminStats.recent_errors.jobs.length + adminStats.recent_errors.posts.length})`
                    : `Errors (${adminStats.recent_errors.jobs.length + adminStats.recent_errors.posts.length})`,
                },
              ] as const
            ).map((tabItem) => (
              <button
                key={tabItem.id}
                type="button"
                onClick={() => setAdminSection(tabItem.id)}
                className={`border-b-2 pb-2.5 text-sm font-medium transition-colors duration-150 ${
                  adminSection === tabItem.id
                    ? "border-[#121212] text-[var(--text)] dark:border-[#F3F3F1]"
                    : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                {tabItem.label}
              </button>
            ))}
          </div>

          {/* Section 1: Overview */}
          {adminSection === "overview" && (
            <div className="space-y-10">
              {/* 6-KPI Hairline Grid */}
              <div className="grid grid-cols-2 gap-px border-y border-[var(--border)] bg-[var(--border)] lg:grid-cols-3">
                <div className="bg-[var(--bg)] p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    {isVi ? "Người dùng" : "Total users"}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text)]">
                    {adminStats.overview.total_users}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">
                    {adminStats.overview.admin_users} admin
                  </div>
                </div>

                <div className="bg-[var(--bg)] p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    {isVi ? "Tổng video đã xử lý" : "Total videos"}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text)]">
                    {adminStats.overview.total_jobs}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">
                    +{adminStats.overview.jobs_last_24h} (24h) · +{adminStats.overview.jobs_last_7d} (7d)
                  </div>
                </div>

                <div className="bg-[var(--bg)] p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    {isVi ? "Tỷ lệ dịch/render thành công" : "Pipeline success rate"}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-400">
                    {adminStats.overview.job_success_rate_pct}%
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">
                    {adminStats.overview.ready_jobs} {isVi ? "sẵn sàng" : "ready"} ·{" "}
                    {adminStats.overview.waiting_review} {isVi ? "chờ duyệt" : "review"}
                  </div>
                </div>

                <div className="bg-[var(--bg)] p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    {isVi ? "Kênh đăng toàn hệ thống" : "Total channels"}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-[var(--text)]">
                    {adminStats.overview.total_channels}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">
                    {adminStats.overview.active_channels} {isVi ? "đang hoạt động" : "active"}
                  </div>
                </div>

                <div className="bg-[var(--bg)] p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    {isVi ? "Bài đã đăng / gửi nháp" : "Published / drafted posts"}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-[#D94A27] dark:text-[#F06441]">
                    {adminStats.overview.published_posts}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">
                    {adminStats.overview.publish_success_rate_pct}% {isVi ? "thành công" : "success"} ·{" "}
                    {adminStats.overview.pending_posts} {isVi ? "chờ đăng" : "pending"}
                  </div>
                </div>

                <div className="bg-[var(--bg)] p-3.5 sm:p-4">
                  <div className="text-xs font-medium text-[var(--muted)]">
                    {isVi ? "Tổng lỗi" : "Total failures"}
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight text-rose-600 dark:text-rose-400">
                    {adminStats.overview.failed_jobs + adminStats.overview.failed_posts}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--muted)]">
                    {adminStats.overview.failed_jobs} video · {adminStats.overview.failed_posts}{" "}
                    {isVi ? "lịch đăng" : "posts"}
                  </div>
                </div>
              </div>

              {/* 14-day system trend */}
              <section className="space-y-3">
                <h2 className="text-base font-semibold text-[var(--text)]">
                  {isVi ? "Xu hướng xử lý & đăng bài (14 ngày)" : "System activity trend (14 days)"}
                </h2>
                <div className="surface-muted p-4 md:p-5">
                  <ActivityBarChart data={adminStats.daily_trend} showFailed isVi={isVi} />
                </div>
              </section>

              {/* Summary breakdowns */}
              <section className="grid grid-cols-1 gap-8 md:grid-cols-2">
                <HorizontalBreakdown
                  title={isVi ? "Phân bố trạng thái video" : "Jobs by status"}
                  items={adminStats.pipeline_stats.jobs_by_status}
                  labelFormatter={formatStatus}
                  emptyText={emptyLabel}
                />
                <HorizontalBreakdown
                  title={isVi ? "Phân bố chế độ đăng kênh" : "Channels by publish mode"}
                  items={adminStats.publishing_stats.channels_by_mode}
                  labelFormatter={formatMode}
                  emptyText={emptyLabel}
                />
              </section>
            </div>
          )}

          {/* Section 2: Users Table */}
          {adminSection === "users" && (
            <div className="overflow-x-auto border-y border-[var(--border)]">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--muted)]">
                    <th className="py-3 pr-4">{isVi ? "Người dùng" : "User"}</th>
                    <th className="py-3 px-4">{isVi ? "Vai trò" : "Role"}</th>
                    <th className="py-3 px-4 text-right">{isVi ? "Video đã tạo" : "Jobs"}</th>
                    <th className="py-3 px-4 text-right">{isVi ? "Kênh" : "Channels"}</th>
                    <th className="py-3 px-4 text-right">{isVi ? "Đã đăng" : "Published"}</th>
                    <th className="py-3 pl-4 text-right">{isVi ? "Ngày tham gia" : "Joined"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {adminStats.users_breakdown.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-sm text-[var(--muted)]">
                        {emptyLabel}
                      </td>
                    </tr>
                  ) : (
                    adminStats.users_breakdown.map((u) => (
                      <tr key={u.id} className="hover:bg-[var(--surface)]/60 transition-colors duration-150">
                        <td className="py-3 pr-4">
                          <div className="font-medium text-[var(--text)]">{u.display_name}</div>
                          <div className="text-xs text-[var(--muted)]">{u.email}</div>
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-[var(--muted)]">
                          {u.role === "admin" ? "Admin" : isVi ? "Thành viên" : "User"}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-[var(--text)]">
                          {u.job_count}
                        </td>
                        <td className="py-3 px-4 text-right text-[var(--muted)]">
                          {u.channel_count}
                        </td>
                        <td className="py-3 px-4 text-right text-[var(--muted)]">
                          {u.published_count}
                        </td>
                        <td className="py-3 pl-4 text-right text-xs text-[var(--muted)]">
                          {formatShortDate(u.created_at, isVi)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* Section 3: Pipeline & Downloaders */}
          {adminSection === "pipeline" && (
            <div className="space-y-10">
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
                <HorizontalBreakdown
                  title={isVi ? "Theo trạng thái" : "By status"}
                  items={adminStats.pipeline_stats.jobs_by_status}
                  labelFormatter={formatStatus}
                  emptyText={emptyLabel}
                />
                <HorizontalBreakdown
                  title={isVi ? "Theo nguồn tải (provider)" : "By downloader provider"}
                  items={adminStats.pipeline_stats.jobs_by_provider}
                  emptyText={emptyLabel}
                />
                <HorizontalBreakdown
                  title={isVi ? "Theo ngôn ngữ đích" : "By target language"}
                  items={adminStats.pipeline_stats.jobs_by_language}
                  labelFormatter={formatLanguage}
                  emptyText={emptyLabel}
                />
                <HorizontalBreakdown
                  title={isVi ? "Theo chế độ che phụ đề" : "By hardsub mode"}
                  items={adminStats.pipeline_stats.jobs_by_hardsub}
                  labelFormatter={formatHardsub}
                  emptyText={emptyLabel}
                />
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-semibold text-[var(--text)]">
                  {isVi ? "Cấu hình downloader hiện tại" : "Downloader providers configuration"}
                </h2>
                <div className="overflow-x-auto border-y border-[var(--border)]">
                  <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-xs font-medium text-[var(--muted)]">
                        <th className="py-2.5 pr-4">{isVi ? "Thứ tự" : "Priority"}</th>
                        <th className="py-2.5 px-4">{isVi ? "Nguồn tải" : "Provider"}</th>
                        <th className="py-2.5 px-4 text-right">{isVi ? "Cooldown (s)" : "Cooldown (s)"}</th>
                        <th className="py-2.5 pl-4 text-right">{isVi ? "Trạng thái" : "Status"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {adminStats.pipeline_stats.providers_config.map((prov) => (
                        <tr key={prov.id}>
                          <td className="py-3 pr-4 text-xs font-medium text-[var(--muted)]">
                            #{prov.priority}
                          </td>
                          <td className="py-3 px-4 font-medium text-[var(--text)]">{prov.name}</td>
                          <td className="py-3 px-4 text-right text-[var(--muted)]">
                            {prov.cooldown_seconds}
                          </td>
                          <td className="py-3 pl-4 text-right">
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  prov.is_active ? "bg-emerald-600" : "bg-neutral-400"
                                }`}
                              />
                              {prov.is_active
                                ? isVi
                                  ? "Bật"
                                  : "Active"
                                : isVi
                                  ? "Tắt"
                                  : "Disabled"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Section 4: Publishing & Channels */}
          {adminSection === "publishing" && (
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <HorizontalBreakdown
                title={isVi ? "Kênh theo nền tảng" : "Channels by platform"}
                items={adminStats.publishing_stats.channels_by_platform}
                labelFormatter={formatPlatform}
                emptyText={emptyLabel}
              />
              <HorizontalBreakdown
                title={isVi ? "Kênh theo chế độ đăng" : "Channels by publish mode"}
                items={adminStats.publishing_stats.channels_by_mode}
                labelFormatter={formatMode}
                emptyText={emptyLabel}
              />
              <HorizontalBreakdown
                title={isVi ? "Lịch đăng theo trạng thái" : "Posts by status"}
                items={adminStats.publishing_stats.posts_by_status}
                labelFormatter={formatStatus}
                emptyText={emptyLabel}
              />
              <HorizontalBreakdown
                title={isVi ? "Lịch đăng theo chế độ" : "Posts by publish mode"}
                items={adminStats.publishing_stats.posts_by_mode}
                labelFormatter={formatMode}
                emptyText={emptyLabel}
              />
            </div>
          )}

          {/* Section 5: Error Diagnostics */}
          {adminSection === "errors" && (
            <div className="space-y-10">
              <div className="space-y-3">
                <h2 className="text-base font-semibold text-[var(--text)]">
                  {isVi
                    ? `Lỗi xử lý video gần nhất (${adminStats.recent_errors.jobs.length})`
                    : `Recent pipeline failures (${adminStats.recent_errors.jobs.length})`}
                </h2>
                {adminStats.recent_errors.jobs.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border)] px-6 py-8 text-center text-sm text-[var(--muted)]">
                    {isVi ? "Không có lỗi xử lý video nào." : "No failed video jobs."}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                    {adminStats.recent_errors.jobs.map((err) => (
                      <div key={err.id} className="py-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                          <span className="font-medium text-[var(--text)] truncate max-w-md">
                            {err.title}
                          </span>
                          <span>
                            {err.provider_used ? `${err.provider_used} · ` : ""}
                            {formatDateTime(err.updated_at, isVi)}
                          </span>
                        </div>
                        <p className="text-xs text-rose-600 dark:text-rose-400 break-words">
                          {err.error_message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <h2 className="text-base font-semibold text-[var(--text)]">
                  {isVi
                    ? `Lỗi đăng bài gần nhất (${adminStats.recent_errors.posts.length})`
                    : `Recent publish failures (${adminStats.recent_errors.posts.length})`}
                </h2>
                {adminStats.recent_errors.posts.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border)] px-6 py-8 text-center text-sm text-[var(--muted)]">
                    {isVi ? "Không có lỗi đăng bài nào." : "No failed scheduled posts."}
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                    {adminStats.recent_errors.posts.map((err) => (
                      <div key={err.id} className="py-4 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                          <span className="font-medium text-[var(--text)]">
                            {formatMode(err.publish_mode)} · {isVi ? "Thử lại" : "Retries"}:{" "}
                            {err.retry_count}
                          </span>
                          <span>{formatDateTime(err.scheduled_at, isVi)}</span>
                        </div>
                        <p className="text-xs text-rose-600 dark:text-rose-400 break-words">
                          {err.error_message}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
