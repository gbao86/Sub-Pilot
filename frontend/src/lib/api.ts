import type {
  AdminAnalyticsResponse,
  AdminApproveOrderResponse,
  AdminPaymentOrder,
  AdminUserCreateResponse,
  AuthResponse,
  BlurVisibilityMode,
  Channel,
  DownloaderProvider,
  FontOption,
  HardsubMode,
  PaymentOrderResponse,
  PaymentOrderStatusResponse,
  PlatformType,
  PublicAppConfig,
  PublishMode,
  ScheduledPost,
  SourcePlatform,
  SubtitleSegment,
  SubtitleStyle,
  TTSPresetOption,
  TTSVoiceOption,
  TargetLanguage,
  UserAnalyticsResponse,
  UserProfile,
  VideoJob,
  VoiceFXOption,
} from "./types";

const DEFAULT_API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000")
  .trim()
  .replace(/\/+$/, "");
const TOKEN_STORAGE_KEY = "subpilot_auth_token";
const API_URL_STORAGE_KEY = "subpilot_api_url";

export function getAuthToken(): string | null {
  if (typeof window !== "undefined") {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  }
  return null;
}

export function setAuthToken(token: string | null): void {
  if (typeof window !== "undefined") {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  }
}

function isProductionOverrideDefault(): boolean {
  return (
    DEFAULT_API_BASE.startsWith("http") &&
    !DEFAULT_API_BASE.includes("localhost") &&
    !DEFAULT_API_BASE.includes("127.0.0.1") &&
    !DEFAULT_API_BASE.includes(".modal.run")
  );
}

export function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const saved = window.localStorage.getItem(API_URL_STORAGE_KEY);
    if (saved) {
      const cleaned = saved.trim().replace(/\/+$/, "");
      if (cleaned.includes(".modal.run") && isProductionOverrideDefault()) {
        window.localStorage.removeItem(API_URL_STORAGE_KEY);
        return DEFAULT_API_BASE;
      }
      if (cleaned) return cleaned;
    }
  }
  return DEFAULT_API_BASE;
}

export interface HealthPingResult {
  ok: boolean;
  url: string;
  latencyMs: number;
  status?: number;
  error?: string;
}

export function getDefaultApiBaseUrl(): string {
  return DEFAULT_API_BASE;
}

export function resetApiBaseUrl(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(API_URL_STORAGE_KEY);
  }
}

export function setApiBaseUrl(url: string): void {
  if (typeof window !== "undefined") {
    const cleaned = url.trim().replace(/\/+$/, "");
    if (!cleaned || cleaned === DEFAULT_API_BASE) {
      window.localStorage.removeItem(API_URL_STORAGE_KEY);
    } else {
      window.localStorage.setItem(API_URL_STORAGE_KEY, cleaned);
    }
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const baseUrl = getApiBaseUrl();
  const requestInit: RequestInit = {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers || {}),
    },
    cache: "no-store",
  };

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, requestInit);
  } catch {
    if (typeof window !== "undefined" && baseUrl !== DEFAULT_API_BASE) {
      window.localStorage.removeItem(API_URL_STORAGE_KEY);
      try {
        res = await fetch(`${DEFAULT_API_BASE}${path}`, requestInit);
      } catch {
        throw new Error(
          "Không kết nối được tới máy chủ. Hệ thống có thể đang khởi động lại, vui lòng thử lại sau 10–20 giây."
        );
      }
    } else {
      throw new Error(
        "Không kết nối được tới máy chủ. Hệ thống có thể đang khởi động lại, vui lòng thử lại sau 10–20 giây."
      );
    }
  }
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/auth/")) {
      setAuthToken(null);
      window.dispatchEvent(new Event("subpilot:unauthorized"));
    }
    const text = await res.text().catch(() => "");
    let message = text || `HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.detail === "string") {
        message = parsed.detail;
      } else if (
        text.toLowerCase().includes("modal-http:") ||
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504
      ) {
        message = "Hệ thống đang tạm bảo trì hoặc khởi động lại, vui lòng thử lại sau ít phút.";
      }
    } catch {
      if (
        text.toLowerCase().includes("modal-http:") ||
        res.status === 502 ||
        res.status === 503 ||
        res.status === 504
      ) {
        message = "Hệ thống đang tạm bảo trì hoặc khởi động lại, vui lòng thử lại sau ít phút.";
      }
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function probeSimpleGet(url: string, timeoutMs = 10000): Promise<{ ok: boolean; status?: number; networkError?: boolean; aborted?: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Intentionally omit Content-Type & Authorization so the browser sends a simple GET with NO CORS preflight
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    const aborted = err instanceof DOMException && err.name === "AbortError";
    return { ok: false, networkError: true, aborted };
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  pingHealth: async (targetUrl?: string): Promise<HealthPingResult> => {
    const url = (targetUrl ?? getApiBaseUrl()).trim().replace(/\/+$/, "");
    if (!url) {
      return { ok: false, url: "", latencyMs: 0, error: "Địa chỉ Backend API không được để trống." };
    }
    const started = performance.now();
    let result = await probeSimpleGet(`${url}/health`, 10000);
    if (!result.ok && (result.networkError || result.status === 502 || result.status === 503 || result.status === 504)) {
      await new Promise((r) => setTimeout(r, 900));
      result = await probeSimpleGet(`${url}/health`, 10000);
    }
    if (result.ok) {
      return {
        ok: true,
        url,
        status: result.status,
        latencyMs: Math.max(1, Math.round(performance.now() - started)),
      };
    }
    if (result.networkError && !result.aborted) {
      const fallback = await probeSimpleGet(`${url}/api/auth/public-config`, 8000);
      if (fallback.ok) {
        return {
          ok: true,
          url,
          status: fallback.status,
          latencyMs: Math.max(1, Math.round(performance.now() - started)),
        };
      }
    }
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    let error = "Không thể kết nối tới máy chủ Backend API.";
    if (result.aborted) {
      error = "Hết thời gian chờ (10 giây). Máy chủ có thể đang khởi động lại.";
    } else if (result.status === 502 || result.status === 503 || result.status === 504) {
      error = `Máy chủ tạm thời không phản hồi (HTTP ${result.status}). Vui lòng thử lại sau ít giây.`;
    } else if (typeof result.status === "number") {
      error = `Máy chủ trả về mã lỗi HTTP ${result.status}.`;
    }
    return { ok: false, url, latencyMs, status: result.status, error };
  },
  health: async (): Promise<{ status: string }> => {
    const res = await api.pingHealth();
    if (!res.ok) {
      throw new Error(res.error || "Could not reach Backend API.");
    }
    return { status: "ok" };
  },
  listFonts: () => apiFetch<FontOption[]>("/api/fonts"),
  listTTSVoices: (lang?: TargetLanguage) =>
    apiFetch<{ voices: TTSVoiceOption[]; presets: TTSPresetOption[]; fx_presets?: VoiceFXOption[] }>(
      `/api/tts/voices${lang ? `?lang=${encodeURIComponent(lang)}` : ""}`
    ),
  requestVoiceoverPreview: (
    jobId: string,
    payload: {
      vi_segments_json?: SubtitleSegment[];
      subtitle_style?: SubtitleStyle;
      mode?: "single_cue" | "full";
      sample_text?: string;
    }
  ) =>
    apiFetch<VideoJob>(`/api/jobs/${jobId}/voiceover-preview`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  previewTTSVoice: async (payload: {
    text: string;
    voice: string;
    rate_pct: number;
    pitch_hz: number;
  }): Promise<Blob> => {
    const token = getAuthToken();
    const res = await fetch(`${getApiBaseUrl()}/api/tts/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let message = text || `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(text);
        if (parsed && typeof parsed.detail === "string") message = parsed.detail;
      } catch {
        // keep raw text
      }
      throw new Error(message);
    }
    return res.blob();
  },

  // Auth & Public Config
  getPublicConfig: () => apiFetch<PublicAppConfig>("/api/auth/public-config"),
  createPaymentOrder: (payload: { email: string; plan_id: string; display_name?: string }) =>
    apiFetch<PaymentOrderResponse>("/api/payments/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getPaymentOrderStatus: (orderCode: string) =>
    apiFetch<PaymentOrderStatusResponse>(`/api/payments/orders/${encodeURIComponent(orderCode)}`),
  register: (payload: { email: string; password: string; display_name?: string }) =>
    apiFetch<AuthResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  me: () => apiFetch<UserProfile>("/api/auth/me"),
  changePassword: (payload: { current_password: string; new_password: string }) =>
    apiFetch<{ status: string }>("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Admin Customer Management
  adminListUsers: () => apiFetch<UserProfile[]>("/api/admin/users"),
  adminListPaymentOrders: () => apiFetch<AdminPaymentOrder[]>("/api/payments/admin/orders"),
  adminApprovePaymentOrder: (orderId: string) =>
    apiFetch<AdminApproveOrderResponse>(`/api/payments/admin/orders/${encodeURIComponent(orderId)}/approve`, {
      method: "POST",
    }),
  adminDeletePaymentOrder: (orderId: string) =>
    apiFetch<void>(`/api/payments/admin/orders/${encodeURIComponent(orderId)}`, {
      method: "DELETE",
    }),
  adminCreateUser: (payload: {
    email: string;
    display_name?: string;
    password?: string;
    plan: string;
    duration_days: number;
    monthly_job_limit: number;
    role?: "user" | "admin";
  }) =>
    apiFetch<AdminUserCreateResponse>("/api/admin/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  adminUpdateUser: (
    userId: string,
    payload: {
      display_name?: string;
      is_active?: boolean;
      plan?: string;
      monthly_job_limit?: number;
      expires_at?: string;
      clear_expiry?: boolean;
      extend_days?: number;
      new_password?: string;
    }
  ) =>
    apiFetch<UserProfile>(`/api/admin/users/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  adminDeleteUser: (userId: string) =>
    apiFetch<void>(`/api/admin/users/${userId}`, { method: "DELETE" }),

  // Analytics
  getMyAnalytics: () => apiFetch<UserAnalyticsResponse>("/api/analytics/me"),
  getAdminAnalytics: () => apiFetch<AdminAnalyticsResponse>("/api/analytics/admin"),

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
    blur_visibility?: BlurVisibilityMode;
    auto_approve: boolean;
  }) => apiFetch<VideoJob>("/api/jobs", { method: "POST", body: JSON.stringify(payload) }),
  createJobsBatch: (payload: {
    source_urls: string[];
    source_platform?: SourcePlatform;
    channel_id?: string | null;
    target_language?: TargetLanguage;
    hardsub_mode: HardsubMode;
    blur_visibility?: BlurVisibilityMode;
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
  listZernioAccounts: (apiKey: string) =>
    apiFetch<{ accounts: Array<{ id: string; username: string; platform: string }> }>(
      "/api/channels/zernio/accounts",
      { method: "POST", body: JSON.stringify({ api_key: apiKey }) }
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
