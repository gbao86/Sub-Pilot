-- Douyin Auto-Edit & Multi-Platform Publisher
-- Supabase PostgreSQL Schema (includes Multi-language Addendum: vi / en)

-- 0. Users (Multi-user authentication & per-user data isolation)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    plan TEXT NOT NULL DEFAULT 'pro',
    expires_at TIMESTAMPTZ,
    monthly_job_limit INT NOT NULL DEFAULT 100,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 1. Channels (TikTok & Facebook Pages)
CREATE TABLE IF NOT EXISTS channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    platform TEXT NOT NULL CHECK (platform IN ('tiktok', 'facebook_reels')),
    publish_mode TEXT NOT NULL CHECK (publish_mode IN ('tiktok_api_draft', 'tiktok_playwright', 'tiktok_zernio', 'facebook_reels_api')),
    target_language TEXT NOT NULL DEFAULT 'vi' CHECK (target_language IN ('vi', 'en')),
    credentials_encrypted TEXT NOT NULL, -- AES-256 JSON (OAuth tokens or Playwright cookies)
    proxy_url TEXT,                      -- Optional residential/ISP proxy for Playwright on Cloud
    style_preset JSONB DEFAULT '{}'::jsonb, -- Font, colors, margins, Gemini tone prompt
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Downloader Providers (Dynamic priority & fallback)
CREATE TABLE IF NOT EXISTS downloader_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT UNIQUE NOT NULL,           -- 'zsangtao', 'tikwm', 'savetik'
    priority INT NOT NULL DEFAULT 1,
    is_active BOOLEAN DEFAULT TRUE,
    cooldown_seconds INT DEFAULT 0,      -- e.g., 6 for zsangtao.com
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO downloader_providers (name, priority, is_active, cooldown_seconds) VALUES
('zsangtao', 1, TRUE, 6),
('tikwm', 2, TRUE, 1),
('savetik', 3, TRUE, 2)
ON CONFLICT (name) DO NOTHING;

-- 3. Video Jobs (Module 1 & Module 2 Pipeline)
CREATE TABLE IF NOT EXISTS video_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    source_url TEXT NOT NULL,
    channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
    target_language TEXT NOT NULL DEFAULT 'vi' CHECK (target_language IN ('vi', 'en')),
    status TEXT NOT NULL DEFAULT 'QUEUED' CHECK (
        status IN ('QUEUED', 'DOWNLOADING', 'TRANSCRIBING', 'TRANSLATING', 'WAITING_REVIEW', 'RENDERING', 'READY', 'FAILED')
    ),
    provider_used TEXT,
    source_title TEXT,
    raw_video_r2_key TEXT,
    final_video_r2_key TEXT,
    raw_segments_json JSONB,             -- [{id, start, end, text}] from Groq Whisper
    vi_segments_json JSONB,              -- [{id, start, end, text}] translated (editable in UI)
    caption_options_json JSONB,          -- 3 AI-generated caption + hashtag options
    selected_caption TEXT,
    hardsub_mode TEXT DEFAULT 'box_overlay' CHECK (hardsub_mode IN ('box_overlay', 'blur', 'clean')),
    subtitle_style JSONB DEFAULT '{}'::jsonb, -- {font_size, pos_x_pct, pos_y_pct, box_opacity}
    auto_approve BOOLEAN DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_video_jobs_status ON video_jobs (status, created_at DESC);

-- 4. Scheduled Posts (Module 3 Publisher)
CREATE TABLE IF NOT EXISTS scheduled_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    job_id UUID NOT NULL REFERENCES video_jobs(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    publish_mode TEXT NOT NULL CHECK (publish_mode IN ('tiktok_api_draft', 'tiktok_playwright', 'tiktok_zernio', 'facebook_reels_api')),
    caption TEXT NOT NULL,
    scheduled_at TIMESTAMPTZ NOT NULL,   -- Stored UTC, displayed Asia/Ho_Chi_Minh
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (
        status IN ('PENDING', 'PUBLISHING', 'PUBLISHED', 'DRAFTED', 'FAILED')
    ),
    retry_count INT DEFAULT 0,
    error_message TEXT,
    error_screenshot_url TEXT,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scheduled_posts_due
    ON scheduled_posts (status, scheduled_at)
    WHERE status = 'PENDING';

-- Auto-update updated_at trigger
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_channels_updated_at ON channels;
CREATE TRIGGER trg_channels_updated_at
    BEFORE UPDATE ON channels
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_downloader_providers_updated_at ON downloader_providers;
CREATE TRIGGER trg_downloader_providers_updated_at
    BEFORE UPDATE ON downloader_providers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_video_jobs_updated_at ON video_jobs;
CREATE TRIGGER trg_video_jobs_updated_at
    BEFORE UPDATE ON video_jobs
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_scheduled_posts_updated_at ON scheduled_posts;
CREATE TRIGGER trg_scheduled_posts_updated_at
    BEFORE UPDATE ON scheduled_posts
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
