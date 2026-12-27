export type Locale = "vi" | "en";
export type TargetLanguage = "vi" | "en";
export type HardsubMode = "box_overlay" | "blur" | "clean";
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

export interface SubtitleStyle {
  font_name?: string;
  font_size?: number;
  pos_x_pct?: number;
  pos_y_pct?: number;
  box_opacity?: number;
  box_width_pct?: number;
  box_padding?: number;
  line_height?: number;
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
  created_at?: string;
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
