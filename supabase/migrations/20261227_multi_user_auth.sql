-- Migration: Multi-User Auth (users table + user_id isolation) & Zernio publish_mode
-- Run this once in Supabase SQL Editor.

-- 1. Users table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Add user_id ownership columns for strict per-user isolation
ALTER TABLE channels ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;
ALTER TABLE scheduled_posts ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_channels_user_id ON channels (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_jobs_user_id ON video_jobs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_scheduled_posts_user_id ON scheduled_posts (user_id, scheduled_at ASC);

-- 3. Ensure Zernio publish_mode is allowed on existing tables
ALTER TABLE channels DROP CONSTRAINT IF EXISTS channels_publish_mode_check;
ALTER TABLE channels ADD CONSTRAINT channels_publish_mode_check
    CHECK (publish_mode IN ('tiktok_api_draft', 'tiktok_playwright', 'tiktok_zernio', 'facebook_reels_api'));

ALTER TABLE scheduled_posts DROP CONSTRAINT IF EXISTS scheduled_posts_publish_mode_check;
ALTER TABLE scheduled_posts ADD CONSTRAINT scheduled_posts_publish_mode_check
    CHECK (publish_mode IN ('tiktok_api_draft', 'tiktok_playwright', 'tiktok_zernio', 'facebook_reels_api'));

-- 4. Auto-update updated_at trigger on users
DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();
