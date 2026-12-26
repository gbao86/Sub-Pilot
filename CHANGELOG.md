# Changelog

All notable changes to **Sub-Pilot** will be documented in this file.

## [0.0.3] - 2026-12-26

### Added
- **Milestone 4: Multi-Platform Publishers & Scheduler Cron (`backend/services/publisher/`)**
  - `BasePublisher` adapter interface, `PublishContext`, `PublishResult`, and `PublishError` with error screenshot support (`base.py`).
  - **Facebook Reels Publisher** (`platforms/facebook_reels.py`): Meta Graph API 3-step flow (`start` → presigned `file_url` upload → `finish` & `PUBLISHED`).
  - **TikTok Mode 1 — Official API Inbox/Drafts** (`platforms/tiktok_api.py`): `/v2/post/publish/inbox/video/init/` (`FILE_UPLOAD` & `PULL_FROM_URL`), OAuth code exchange, automatic `refresh_token` rotation persisted back to Supabase, and `.strip()` credential hardening.
  - **TikTok Mode 2 — Playwright Studio Web** (`platforms/tiktok_web.py`): cookie normalization, residential/ISP `proxy_url` support, automatic upload & captioning, and instant PNG screenshot capture on login/CAPTCHA detection.
  - **Telegram Bot Notifier** (`notifier.py`): alerts for `PUBLISHED`, 1-tap copyable caption for TikTok `DRAFTED`, and `FAILED` alerts with error screenshots.
  - **On-Demand Scheduler & Cron** (`scheduler.py`): polls due `PENDING` posts, retries up to 2× with 10-minute backoff, uploads error screenshots to B2/R2, and cleans up media older than 48 hours.
  - Wired TikTok OAuth token exchange into `GET /api/channels/oauth/tiktok/callback` and manual trigger `POST /api/schedule/run-now`.
- **Multi-Platform Video Downloader (`ytdlp.py`)**
  - Added `YtDlpDownloader` supporting **YouTube / Shorts, Facebook, Instagram, X (Twitter), TikTok, and Douyin** with native DASH/HLS HD MP4 merging via FFmpeg.
  - Added automatic platform detection (`detect_source_platform`) and explicit **Video Source** selector (`Auto`, `Douyin`, `TikTok`, `YouTube`, `Facebook`, `Instagram`, `X`) on the Quick Add screen so requests route directly to the optimal provider.
- **Queue, Channel, Legal & Cloud Free-Tier UX**
  - Added per-job delete (`Trash2`), **Clear Failed**, and **Clear All** queue buttons with automatic Backblaze B2/S3 file cleanup.
  - Added **Download Final MP4** button in Review Studio with collision-free descriptive filenames (`<slug>_<lang>_<short_id>_<raw|final>.mp4`).
  - Upgraded **Settings → Channels** form with dedicated fields for Facebook Reels, TikTok Mode 1 (1-click OAuth + token fields), and TikTok Mode 2 (Cookies JSON + Proxy URL).
  - Added `/terms` and `/privacy` legal pages plus TikTok domain verification file for Production App Review.
  - Optimized `modal_app.py` for Modal's Free Tier (`0.25 CPU / 512MB` ASGI API + on-demand `run_scheduler_tick` triggered via free `cron-job.org` `POST /api/schedule/run-now`) and added a Light-mode API Status Landing Page at `GET /`.
- **Encrypted `.env` Inspection**
  - Added `python -m backend.scripts.env_crypto show` (safe masked preview) and `--key <NAME> --reveal`.

### Improved
- **Word-Level Subtitle Sync & Silence Split (`backend/services/processor/transcriber.py`)**
  - Enabled Groq Whisper `timestamp_granularities=["word", "segment"]` with `align_segments_with_words()` so every subtitle cue snaps tightly to exact speech onset and offset, splits across silence gaps (`>= 0.55s`), and filters hallucinated music-only cues.
- **Long-Video Auto-Chunking & Faster AI Translation (`backend/services/processor/translator.py`, `backend/core/config.py`)**
  - Added automatic chunked translation (`<= 100` segments per batch) with 3-line rolling context handoff so short clips run 1-shot while 20–60 min videos translate cleanly without `504 DEADLINE_EXCEEDED` or `413 Request too large`.
  - Added `OpenAICompatibleTranslator` fallback support for **OpenRouter (`OPENROUTER_API_KEY`)**, **NVIDIA NIM (`NVIDIA_API_KEY`)**, and **GitHub Models (`GITHUB_MODELS_TOKEN`)** (with AES-256-GCM `.env` encryption support in `env_crypto.py`).
  - Updated Gemini model chain (`gemini-3.8-flash` → `gemini-3.5-flash-lite`, `gemini-3.7-flash`, `gemini-helium`, `gemini-4-helium`, `gemini-4-hydrogen`) with strict `75s` per-batch timeouts and fast fallback pacing.
- **Testing**
  - Added `backend/tests/test_milestone4.py`, `test_word_level_sync_and_silence_split`, and `test_translator_auto_chunking_for_long_videos` — full backend suite now **26/26 passing tests**.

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
