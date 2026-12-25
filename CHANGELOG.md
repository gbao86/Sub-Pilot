# Changelog

All notable changes to **Sub-Pilot** will be documented in this file.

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
