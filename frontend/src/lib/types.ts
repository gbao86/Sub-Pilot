export type Locale = "vi" | "en";
export type TargetLanguage = "vi" | "en";
export type HardsubMode = "box_overlay" | "blur" | "clean";
export type BlurVisibilityMode = "with_subtitle" | "always";
export type SourcePlatform = "auto" | "douyin" | "tiktok" | "youtube" | "facebook" | "instagram" | "x";
export type PlatformType = "tiktok" | "facebook_reels";
export type PublishMode =
  | "tiktok_api_draft"
  | "tiktok_playwright"
  | "tiktok_zernio"
  | "facebook_reels_api";

export type JobStatus =
  | "QUEUED"
  | "DOWNLOADING"
  | "TRANSCRIBING"
  | "TRANSLATING"
  | "WAITING_REVIEW"
  | "RENDERING"
  | "READY"
  | "FAILED";

export type ScheduleStatus = "PENDING" | "PUBLISHING" | "PUBLISHED" | "DRAFTED" | "FAILED";

export interface SubtitleSegment {
  id: number;
  start: number;
  end: number;
  text: string;
}

export type TTSEngine = "edge" | "vieneu";
export type VoiceFXPreset =
  | "none"
  | "studio_warm"
  | "broadcast"
  | "deep_narrator"
  | "echo_hall"
  | "telephone"
  | "chipmunk";

export interface VoiceFXOption {
  id: VoiceFXPreset;
  label_vi: string;
  label_en: string;
}

export interface VoiceoverConfig {
  enabled: boolean;
  engine?: TTSEngine;
  voice: string;
  preset?: string;
  voice_fx?: VoiceFXPreset;
  rate_pct: number;
  pitch_hz: number;
  original_volume: number;
  voice_volume?: number;
  normalize?: boolean;
  denoise?: boolean;
  fade_in?: number;
  fade_out?: number;
  offset_sec?: number;
  auto_ducking?: boolean;
}

export interface TTSVoiceOption {
  id: string;
  name: string;
  gender: "male" | "female";
  locale: string;
  languages: TargetLanguage[];
  engine?: TTSEngine;
  sample_url?: string;
  style_vi: string;
  style_en: string;
  is_multilingual: boolean;
}

export interface TTSPresetOption {
  id: string;
  label_vi: string;
  label_en: string;
  rate_pct: number;
  pitch_hz: number;
}

export type OutputAspectRatio = "original" | "9:16" | "16:9" | "1:1";
export type AspectFitMode = "blur_bg" | "crop" | "black";

export interface VideoEditConfig {
  trim_start?: number;
  trim_end?: number | null;
  speed?: number;
  flip_h?: boolean;
  rotate?: 0 | 90 | 180 | 270;
  zoom?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
  color_preset?: string;
  output_aspect?: OutputAspectRatio;
  aspect_fit?: AspectFitMode;
  video_volume?: number;
}

export interface TextOverlayItem {
  id: string;
  text: string;
  pos_x_pct: number;
  pos_y_pct: number;
  font_size: number;
  color: string;
  bg_color: string;
  bg_opacity: number;
  bold: boolean;
  start: number;
  end: number; // 0 = show for entire video
}

export interface SubtitleStyle {
  font_name?: string;
  font_size?: number;
  pos_x_pct?: number;
  pos_y_pct?: number;
  box_opacity?: number;
  box_width_pct?: number;
  box_padding?: number;
  line_height?: number;
  text_color?: string;
  outline_color?: string;
  outline_width?: number;
  box_color?: string;
  bold?: boolean;
  italic?: boolean;
  uppercase?: boolean;
  blur_visibility?: BlurVisibilityMode;
  voiceover?: VoiceoverConfig;
  voiceover_preview_r2_key?: string | null;
  voiceover_preview_hash?: string | null;
  voiceover_preview_status?: "GENERATING" | "READY" | "FAILED" | null;
  voiceover_preview_error?: string | null;
  voiceover_preview_ts?: number | null;
  voiceover_sample_r2_key?: string | null;
  voiceover_sample_text?: string | null;
  voiceover_sample_status?: "GENERATING" | "READY" | "FAILED" | null;
  voiceover_sample_error?: string | null;
  voiceover_sample_voice?: string | null;
  voiceover_sample_ts?: number | null;
  video_edits?: VideoEditConfig;
  text_overlays?: TextOverlayItem[];
}

export interface FontOption {
  family: string;
  preview_url: string;
  file_count: number;
}

export interface Channel {
  id: string;
  name: string;
  platform: PlatformType;
  publish_mode: PublishMode;
  target_language: TargetLanguage;
  proxy_url?: string | null;
  style_preset?: Record<string, unknown>;
  is_active: boolean;
  has_credentials?: boolean;
  created_at?: string;
}

export interface DownloaderProvider {
  id: string;
  name: string;
  priority: number;
  is_active: boolean;
  cooldown_seconds: number;
}

export interface VideoJob {
  id: string;
  source_url: string;
  channel_id?: string | null;
  target_language: TargetLanguage;
  status: JobStatus;
  provider_used?: string | null;
  source_title?: string | null;
  raw_video_r2_key?: string | null;
  final_video_r2_key?: string | null;
  raw_video_url?: string | null;
  final_video_url?: string | null;
  voiceover_preview_url?: string | null;
  voiceover_sample_url?: string | null;
  raw_segments_json?: SubtitleSegment[] | null;
  vi_segments_json?: SubtitleSegment[] | null;
  caption_options_json?: string[] | null;
  selected_caption?: string | null;
  hardsub_mode: HardsubMode;
  subtitle_style?: SubtitleStyle | null;
  auto_approve: boolean;
  error_message?: string | null;
  created_at?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  role: "admin" | "user";
  is_active?: boolean;
  plan?: string;
  expires_at?: string | null;
  monthly_job_limit?: number;
  jobs_used_this_month?: number;
  remaining_jobs?: number | null;
  is_expired?: boolean;
  created_at?: string;
}

export interface PublicAppConfig {
  allow_public_registration: boolean;
  zalo_phone: string;
  vietqr_bank_id: string;
  vietqr_account_no: string;
  vietqr_account_name: string;
}

export interface AdminUserCreateResponse {
  user: UserProfile;
  plain_password: string;
}

export interface PaymentOrderResponse {
  id?: string;
  order_code: string;
  email: string;
  plan_id: string;
  plan_name: string;
  amount_vnd: number;
  duration_days: number;
  monthly_job_limit: number;
  status: "PENDING" | "PAID" | "EXPIRED";
  is_renewal: boolean;
  bank_id: string;
  account_no: string;
  account_name: string;
  qr_url: string;
  memo: string;
  expires_at: string;
  auto_verify_enabled: boolean;
  email_enabled: boolean;
}

export interface PaymentOrderStatusResponse {
  order_code: string;
  status: "PENDING" | "PAID" | "EXPIRED";
  plan_id: string;
  plan_name: string;
  amount_vnd: number;
  is_renewal: boolean;
  email_sent: boolean;
  paid_at?: string | null;
  expires_at?: string | null;
}

export interface AdminPaymentOrder {
  id: string;
  order_code: string;
  email: string;
  display_name?: string;
  plan_id: string;
  amount_vnd: number;
  duration_days: number;
  monthly_job_limit: number;
  status: "PENDING" | "PAID" | "EXPIRED";
  is_renewal: boolean;
  bank_tx_id?: string | null;
  transfer_amount?: number | null;
  email_sent: boolean;
  email_error?: string | null;
  paid_at?: string | null;
  expires_at?: string | null;
  created_at?: string | null;
}

export interface AdminApproveOrderResponse {
  order: AdminPaymentOrder;
  user: UserProfile;
  plain_password?: string | null;
  is_renewal: boolean;
  email_sent: boolean;
  email_error?: string | null;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserProfile;
}

export interface ScheduledPost {
  id: string;
  job_id: string;
  channel_id: string;
  publish_mode: PublishMode;
  caption: string;
  scheduled_at: string;
  status: ScheduleStatus;
  retry_count?: number;
  error_message?: string | null;
  error_screenshot_url?: string | null;
  published_at?: string | null;
}

export interface DailyMetricPoint {
  date: string;
  label: string;
  jobs: number;
  failed_jobs: number;
  published: number;
  new_users: number;
}

export interface KeyCount {
  key: string;
  count: number;
}

export interface UserAnalyticsResponse {
  scope: "user";
  summary: {
    total_jobs: number;
    ready_jobs: number;
    waiting_review: number;
    in_progress: number;
    failed_jobs: number;
    success_rate_pct: number;
    total_channels: number;
    active_channels: number;
    total_posts: number;
    published_posts: number;
    pending_posts: number;
    failed_posts: number;
  };
  daily_activity: DailyMetricPoint[];
  jobs_by_status: KeyCount[];
  jobs_by_language: KeyCount[];
  jobs_by_provider: KeyCount[];
  channels_by_mode: KeyCount[];
  recent_jobs: Array<{
    id: string;
    title: string;
    status: JobStatus;
    target_language: TargetLanguage;
    provider_used?: string | null;
    created_at?: string | null;
  }>;
}

export interface AdminAnalyticsResponse {
  scope: "admin";
  overview: {
    total_users: number;
    admin_users: number;
    total_jobs: number;
    jobs_last_24h: number;
    jobs_last_7d: number;
    ready_jobs: number;
    waiting_review: number;
    failed_jobs: number;
    job_success_rate_pct: number;
    total_channels: number;
    active_channels: number;
    total_posts: number;
    pending_posts: number;
    published_posts: number;
    failed_posts: number;
    publish_success_rate_pct: number;
  };
  daily_trend: DailyMetricPoint[];
  users_breakdown: Array<{
    id: string;
    display_name: string;
    email: string;
    role: "admin" | "user";
    created_at?: string | null;
    job_count: number;
    channel_count: number;
    published_count: number;
  }>;
  pipeline_stats: {
    jobs_by_status: KeyCount[];
    jobs_by_language: KeyCount[];
    jobs_by_hardsub: KeyCount[];
    jobs_by_provider: KeyCount[];
    providers_config: DownloaderProvider[];
  };
  publishing_stats: {
    channels_by_platform: KeyCount[];
    channels_by_mode: KeyCount[];
    posts_by_status: KeyCount[];
    posts_by_mode: KeyCount[];
  };
  recent_errors: {
    jobs: Array<{
      id: string;
      source_url: string;
      title: string;
      provider_used?: string | null;
      error_message: string;
      updated_at?: string | null;
    }>;
    posts: Array<{
      id: string;
      publish_mode: string;
      retry_count: number;
      error_message: string;
      scheduled_at?: string | null;
    }>;
  };
}
