# Changelog

All notable changes to **Sub-Pilot** will be documented in this file.

## [0.0.6] - 2026-12-26

### Improved
- **Long-Video Auto-Chunking (`backend/services/processor/translator.py`)**
  - Added automatic chunked translation (`<= 100` segments per batch) in `TranslatorManager`: short videos (`<= 100` cues) still run in 1 single request, while long videos (20–60 min) split cleanly into `<= 100`-cue batches with 3-line rolling context handoff (preventing Gemini `504 DEADLINE_EXCEEDED` and Groq `413 Request too large` errors).
- **Updated Gemini Model Chain (`backend/core/config.py`)**
  - Replaced deprecated `gemini-2.5-flash` (`404 NOT_FOUND`) with `gemini-3.5-flash-lite` (`gemini-3.8-flash` primary → `gemini-3.5-flash-lite`, `gemini-3.7-flash`, `gemini-helium`, `gemini-4-helium`, `gemini-4-hydrogen`), with `75s` per-batch timeout.
- **Testing**
  - Added `test_translator_auto_chunking_for_long_videos` — full backend suite now **26/26 passing tests**.

## [0.0.5] - 2026-12-26

### Improved
- **Word-Level Subtitle Sync & Silence Split (`backend/services/processor/transcriber.py`)**
  - Enabled Groq Whisper `timestamp_granularities=["word", "segment"]` with `align_segments_with_words()` so every subtitle cue snaps tightly to exact speech onset and offset (eliminating early appearance and lingering tails during pauses).
  - Automatically splits long segments across silence gaps (`>= 0.55s`) and filters hallucinated music-only cues (`no_speech_prob` + `avg_logprob`), with CJK-aware word joining and non-overlapping monotonicity.
- **Faster AI Translation & Timeout Protection (`backend/services/processor/translator.py`, `backend/core/config.py`)**
  - Prioritized fast Flash models (`gemini-2.5-flash` → `gemini-3.8-flash` → `gemini-3.7-flash` → `gemini-helium` → `gemini-4-helium` → `gemini-4-hydrogen`) for low-latency 1-shot Structured JSON translation.
  - Added strict per-model HTTP timeouts (`45s` for Gemini/Groq LLM, `60s` for Groq Whisper), skipped redundant pacing sleeps between failed fallback attempts, and shortened rate-limit backoff so jobs never hang in `TRANSLATING`.
- **TikTok OAuth & Legal Pages (`backend/services/publisher/platforms/tiktok_api.py`, `frontend/`)**
  - Hardened TikTok OAuth credential trimming (`.strip()`) for clean Sandbox/Production secret handling.
  - Added `/terms` and `/privacy` legal pages plus TikTok domain verification file for Production App Review.
- **Testing**
  - Added `test_word_level_sync_and_silence_split` — full backend suite now **25/25 passing tests**.

## [0.0.4] - 2026-12-26

### Added
- **Multi-Platform Video Downloader (`ytdlp.py`)**
  - Added `YtDlpDownloader` supporting **YouTube / Shorts, Facebook, Instagram, X (Twitter), TikTok, and Douyin** with native DASH/HLS HD MP4 merging via FFmpeg.
  - Added automatic platform detection (`detect_source_platform`) and explicit **Video Source** selector (`Auto`, `Douyin`, `TikTok`, `YouTube`, `Facebook`, `Instagram`, `X`) on the Quick Add screen so requests route directly to the optimal provider.
- **Queue & Channel UX Upgrades**
  - Added per-job delete (`Trash2`), **Clear Failed**, and **Clear All** queue buttons with automatic Backblaze B2/S3 file cleanup.
  - Added **Download Final MP4** button in Review Studio with collision-free descriptive filenames (`<slug>_<lang>_<short_id>_<raw|final>.mp4`).
  - Upgraded **Settings → Channels** form with dedicated fields for Facebook Reels (`Page ID` + `Page Access Token`), TikTok Mode 1 (`Access Token` + `Refresh Token`), and TikTok Mode 2 (`Cookies JSON` + `Proxy URL`).
- **Cloud Cost Optimization & Root API Status Page**
  - Optimized `modal_app.py` for Modal's Free Tier (`0.25 CPU / 512MB` ASGI API + on-demand `run_scheduler_tick` triggered by free `cron-job.org` `POST /api/schedule/run-now` only when posts are due).
  - Added clean Light-mode API Status Landing Page at `GET /`.
  - Refreshed `README.md`, `assets/banner.svg`, PWA `manifest.json`, and app metadata to reflect the full multi-platform architecture (Douyin, TikTok, YouTube, Facebook, Instagram, X + Backblaze B2 + Modal + Vercel).

## [0.0.3] - 2026-12-26

### Added
- **Milestone 4: Multi-Platform Publishers & Scheduler Cron (`backend/services/publisher/`)**
  - `BasePublisher` adapter interface, `PublishContext`, `PublishResult`, and `PublishError` with error screenshot support (`base.py`).
  - **Facebook Reels Publisher** (`platforms/facebook_reels.py`): Meta Graph API 3-step flow (`start` → presigned `file_url` upload → `finish` & `PUBLISHED`).
  - **TikTok Mode 1 — Official API Inbox/Drafts** (`platforms/tiktok_api.py`): `/v2/post/publish/inbox/video/init/` (`FILE_UPLOAD` & `PULL_FROM_URL`), OAuth code exchange, and automatic `refresh_token` rotation persisted back to Supabase.
  - **TikTok Mode 2 — Playwright Studio Web** (`platforms/tiktok_web.py`): cookie normalization, residential/ISP `proxy_url` support, automatic upload & captioning, and instant PNG screenshot capture on login/CAPTCHA detection.
  - **Telegram Bot Notifier** (`notifier.py`): alerts for `PUBLISHED`, 1-tap copyable caption for TikTok `DRAFTED`, and `FAILED` alerts with error screenshots.
  - **5-Minute Scheduler Cron** (`scheduler.py`): polls due `PENDING` posts, retries up to 2× with 10-minute backoff, uploads error screenshots to B2/R2, and cleans up media older than 48 hours.
  - Wired TikTok OAuth token exchange into `GET /api/channels/oauth/tiktok/callback` and manual trigger `POST /api/schedule/run-now`.
- **Encrypted `.env` Inspection**
  - Added `python -m backend.scripts.env_crypto show` (safe masked preview) and `--key <NAME> --reveal`.
- **Testing**
  - Added `backend/tests/test_milestone4.py` — full suite now **23/23 passing tests**.

## [0.0.2] - 2026-12-25

### Added
- **Milestone 3: Next.js PWA Frontend (`frontend/`)**
  - Clean Light-first design system with persisted Light / Dark mode toggle (`Be Vietnam Pro` + `JetBrains Mono`).
  - Global Vietnamese & English (`VI | EN`) i18n (`frontend/messages/vi.json`, `en.json`) in header and Settings.
  - PWA `manifest.json` with Web Share Target support and responsive Desktop sidebar / Mobile bottom navigation.
  - 4 live API-connected screens: **Quick Add** (`/`), **Review Studio** (`/review`), **Schedule & Queue** (`/schedule` with 1-click TikTok mode switch), and **Settings** (`/settings`).
- **Review Studio Pro Subtitle Controls**
  - Real-time subtitle overlay synced to `<video>` playback (`onTimeUpdate` / click-to-seek) + Raw vs Rendered Final switcher.
  - Auto-detected & manual `Auto / 9:16 / 16:9` video preview aspect ratio.
  - Drag-and-drop subtitle positioning (`X% / Y%`), left/right box resize handles (`35%–96%`), font size slider (`24px–96px`), line spacing, padding, and box opacity — synced 1:1 to FFmpeg `.ass` (`{\an5\pos(x,y)}`) and `boxblur` band.
  - Dynamic font discovery & live `@font-face` serving (`backend/api/routes/fonts.py`) from `backend/services/processor/presets/fonts/` with portable `/usr/share/fonts/custom` fallback on Modal/Docker.
- **Encrypted `.env` Secret Management**
  - AES-256-GCM `enc:v1:...` secret encryption/decryption in `backend/core/crypto.py`, transparent auto-decryption in `Settings`, and CLI utility `backend/scripts/env_crypto.py` (`status` / `encrypt` / `decrypt`).
- **Generic S3-Compatible Storage**
  - Updated `backend/core/storage.py` and `config.py` to support **Backblaze B2** (10GB free, no credit card), Cloudflare R2, or MinIO via `S3_ENDPOINT_URL`, with automatic local-disk fallback (`/api/media/{path}`) for local development.

### Fixed
- Upgraded `zsangtao.py` to use the live 2-step `check.php` → `tiktok.php` (`D10` / `T10`) JSON API and direct CDN URL unwrapping, plus `Content-Type` validation and landscape resolution support in `DownloaderManager`.
- Added `subtitle_style JSONB` column to `supabase/schema.sql` and FastAPI `jobs` update/approve routes.

## [0.0.1] - 2026-12-25

### Added
- **Project Structure & Configuration**
  - Backend scaffold (`backend/`), `.env.example`, `.gitignore`, `pyproject.toml`, and `README.md`.
  - Vietnamese & English subtitle font presets (`Be Vietnam Pro`, `Montserrat`) and `styles.json`.
- **Module 1: Douyin Downloader (`backend/services/downloaders/`)**
  - Pluggable `BaseDownloader` adapter interface and `DownloaderManager` with URL sanitizer (strips Chinese share text), priority fallback chain, and `>=720p` `ffprobe` quality gate.
  - Providers: `zsangtao` (primary, `curl_cffi` + Playwright fallback, 6s cooldown), `tikwm` (fallback 1), `savetik` (fallback 2).
- **Module 2: AI Processing & Auto-Edit (`backend/services/processor/`)**
  - FFmpeg 16kHz mono MP3 audio extractor (`audio.py`).
  - Groq Whisper STT (`transcriber.py`) with `verbose_json` timestamps, `NO_SPEECH` detection, and multi-model fallback.
  - Gemini Structured JSON Output translator & caption generator (`translator.py`) with zero timestamp drift, 1-request-per-video pacing, Vietnamese (`vi`) & English (`en`) support, up to 5 backup models per API key, and automatic Groq LLM fallback.
  - `pysubs2` `.ass` Safe Zone 9:16 subtitle generator (`subtitle.py`) with `box_overlay`, `blur`, and `clean` modes.
  - High-retention FFmpeg renderer (`editor.py`: `-crf 18`, BT.709 color preservation, native FPS, AAC audio copy).
  - Local CLI test runner (`backend/test_pipeline.py`).
- **Milestone 2: Cloud Database, Storage, FastAPI & Deployment Entrypoints**
  - Supabase PostgreSQL schema (`supabase/schema.sql`) with multi-language `target_language` support.
  - AES-256-GCM credential encryption (`core/crypto.py`), Supabase repository (`core/database.py`), and Cloudflare R2 storage helper (`core/storage.py`).
  - Platform-agnostic FastAPI routes (`jobs`, `channels`, `schedule`, `providers`) with pluggable background job dispatcher.
  - Thin deployment wrappers: `backend/entrypoints/modal_app.py`, `backend/entrypoints/docker_worker.py`, and `backend/Dockerfile`.
- **Testing**
  - Automated unit and FastAPI integration tests (`backend/tests/test_milestone1.py`, `backend/tests/test_milestone2.py` — 17 passing tests).
