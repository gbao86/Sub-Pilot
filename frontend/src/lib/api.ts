import type {
  Channel,
  DownloaderProvider,
  FontOption,
  HardsubMode,
  PlatformType,
  PublishMode,
  ScheduledPost,
  SourcePlatform,
  SubtitleSegment,
  SubtitleStyle,
  TargetLanguage,
  VideoJob,
} from "./types";

const DEFAULT_API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem("subpilot_api_url");
    if (saved) return saved.replace(/\/+$/, "");
  }
  return DEFAULT_API_BASE.replace(/\/+$/, "");
}

export function setApiBaseUrl(url: string): void {
  if (typeof window !== "undefined") {
    window.localStorage.setItem("subpilot_api_url", url.trim().replace(/\/+$/, ""));
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  health: () => apiFetch<{ status: string }>("/health"),
  listFonts: () => apiFetch<FontOption[]>("/api/fonts"),

  // Jobs
  listJobs: (status?: string) =>
    apiFetch<VideoJob[]>(`/api/jobs${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  getJob: (jobId: string) => apiFetch<VideoJob>(`/api/jobs/${jobId}`),
  createJob: (payload: {
    source_url: string;
    source_platform?: SourcePlatform;
    channel_id?: string | null;
    target_language?: TargetLanguage;
    hardsub_mode: HardsubMode;
    auto_approve: boolean;
  }) => apiFetch<VideoJob>("/api/jobs", { method: "POST", body: JSON.stringify(payload) }),
  createJobsBatch: (payload: {
    source_urls: string[];
    source_platform?: SourcePlatform;
    channel_id?: string | null;
    target_language?: TargetLanguage;
    hardsub_mode: HardsubMode;
    auto_approve: boolean;
  }) =>
    apiFetch<{ created: VideoJob[]; skipped: Array<{ input: string; reason: string }> }>(
      "/api/jobs/batch",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  updateJob: (
    jobId: string,
    payload: {
      vi_segments_json?: SubtitleSegment[];
      selected_caption?: string;
      hardsub_mode?: HardsubMode;
      target_language?: TargetLanguage;
      subtitle_style?: SubtitleStyle;
    }
  ) => apiFetch<VideoJob>(`/api/jobs/${jobId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  approveJob: (
    jobId: string,
    payload: {
      vi_segments_json?: SubtitleSegment[];
      selected_caption?: string;
      hardsub_mode?: HardsubMode;
      subtitle_style?: SubtitleStyle;
    }
  ) =>
    apiFetch<VideoJob>(`/api/jobs/${jobId}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  retryJob: (jobId: string) => apiFetch<VideoJob>(`/api/jobs/${jobId}/retry`, { method: "POST" }),
  deleteJob: (jobId: string) => apiFetch<void>(`/api/jobs/${jobId}`, { method: "DELETE" }),

  // Channels
  listChannels: () => apiFetch<Channel[]>("/api/channels"),
  createChannel: (payload: {
    name: string;
    platform: PlatformType;
    publish_mode: PublishMode;
    target_language: TargetLanguage;
    credentials: Record<string, unknown> | unknown[];
    proxy_url?: string | null;
  }) => apiFetch<Channel>("/api/channels", { method: "POST", body: JSON.stringify(payload) }),
  deleteChannel: (channelId: string) =>
    apiFetch<void>(`/api/channels/${channelId}`, { method: "DELETE" }),
  testChannelCookies: (channelId: string) =>
    apiFetch<{ valid: boolean; cookie_count: number; reason: string }>(
      `/api/channels/${channelId}/test-cookies`,
      { method: "POST" }
    ),
  getTikTokOAuthUrl: (params: { channelName: string; targetLanguage: TargetLanguage; returnUrl: string }) =>
    apiFetch<{ auth_url: string }>(
      `/api/channels/oauth/tiktok/start?channel_name=${encodeURIComponent(params.channelName)}&target_language=${encodeURIComponent(params.targetLanguage)}&return_url=${encodeURIComponent(params.returnUrl)}`
    ),

  // Schedule
  listSchedule: () => apiFetch<ScheduledPost[]>("/api/schedule"),
  createSchedule: (payload: {
    job_id: string;
    channel_id: string;
    publish_mode?: PublishMode;
    caption: string;
    scheduled_at: string;
  }) =>
    apiFetch<ScheduledPost>("/api/schedule", { method: "POST", body: JSON.stringify(payload) }),
  updateSchedule: (
    postId: string,
    payload: { publish_mode?: PublishMode; caption?: string; scheduled_at?: string }
  ) =>
    apiFetch<ScheduledPost>(`/api/schedule/${postId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteSchedule: (postId: string) =>
    apiFetch<void>(`/api/schedule/${postId}`, { method: "DELETE" }),

  // Providers
  listProviders: () => apiFetch<DownloaderProvider[]>("/api/providers"),
  updateProvider: (
    providerId: string,
    payload: { priority?: number; is_active?: boolean; cooldown_seconds?: number }
  ) =>
    apiFetch<DownloaderProvider>(`/api/providers/${providerId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  reorderProviders: (items: Array<{ id: string; priority: number }>) =>
    apiFetch<DownloaderProvider[]>("/api/providers/reorder", {
      method: "PUT",
      body: JSON.stringify({ items }),
    }),
};
