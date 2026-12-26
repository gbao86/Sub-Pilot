<div align="center">

<!-- Animated Local SVG Header (zero external downtime) -->
<img src="./assets/banner.svg" width="100%" alt="Sub-Pilot Banner" />

<!-- Animated Typing Tagline -->
<a href="https://github.com/gbao86/Sub-Pilot">
  <img src="https://readme-typing-svg.demolab.com?font=Be+Vietnam+Pro&weight=600&size=18&duration=3000&pause=900&color=4F46E5&center=true&vCenter=true&width=760&lines=Douyin+%C2%B7+TikTok+%C2%B7+YouTube+%C2%B7+Facebook+%C2%B7+Instagram+%C2%B7+X;Real-Time+Review+Studio+(9%3A16+%26+16%3A9+%C2%B7+Drag%2C+Resize+%26+Fonts);High-Retention+FFmpeg+CRF+18+%C2%B7+BT.709+%C2%B7+Zero+Timestamp+Drift;100%25+Cloud+Free-Tier%3A+Vercel+%2B+Modal+%2B+Supabase+%2B+Backblaze+B2" alt="Typing SVG" />
</a>

<br />

<!-- Tech Stack Badges -->
<p>
  <img src="https://img.shields.io/badge/Version-0.0.6-4F46E5?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Next.js-15%20PWA-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/FastAPI-Python%203.11+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/FFmpeg-CRF%2018-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Storage-Backblaze%20B2%20%2F%20S3-E21E29?style=for-the-badge" alt="Backblaze B2" />
  <img src="https://img.shields.io/badge/Languages-VI%20%7C%20EN-6366F1?style=for-the-badge" alt="VI | EN" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-CC%20BY--NC--ND%204.0-lightgrey?style=for-the-badge&logo=creativecommons&logoColor=white" alt="CC BY-NC-ND 4.0" /></a>
</p>

<!-- Subtle Animated Coding Mascot -->
<img src="https://media.giphy.com/media/LmNwrBhejkK9EFP504/giphy.gif" width="150" alt="Auto-Pilot Coding Cat" />

</div>

---

## ✨ What Sub-Pilot Does

> Paste any short-form or long-form video link from **Douyin, TikTok, YouTube, Facebook, Instagram, or X** → get a watermark-free HD video with **AI-translated Vietnamese or English subtitles**, 3 hook-driven captions, interactive visual styling, and scheduled multi-platform publishing.

| Stage | Highlights |
| :--- | :--- |
| **1. Multi-Platform Download** | Smart platform auto-detection & manual selector (**Douyin, TikTok, YouTube, Facebook, Instagram, X**): routes Douyin/TikTok via `zsangtao` → `tikwm` → `savetik` → `yt-dlp`, and YouTube/FB/IG/X directly via `yt-dlp` HD MP4 merge. |
| **2. AI Transcribe & Translate** | Groq Whisper (`whisper-large-v3-turbo`, **word-level timestamps + silence split** for frame-tight speech sync + `NO_SPEECH` filter) + fast Gemini Flash Structured JSON Output (1-shot for `<=100` cues, **auto-chunking** for long 20–60m videos, **zero timestamp drift**, up to **5 backup models per API key**, automatic Groq LLM fallback). |
| **3. Interactive Review Studio** | Next.js 15 PWA with **Light / Dark Mode**, **VI \| EN** UI, real-time synced subtitle overlay, **Auto / 9:16 / 16:9** preview, drag-and-drop position (`X%/Y%`), resizable box, font size (`24–96px`), line height, padding, opacity, dynamic `.ttf` font picker (`Be Vietnam Pro`, `Montserrat`), and collision-free **Download Final MP4**. |
| **4. High-Retention Render** | FFmpeg `libx264` (`-crf 18`, BT.709 color preservation, native FPS, AAC copy) with `box_overlay`, `blur` (follows dragged Y position), and `clean` hardsub modes. |
| **5. Multi-Platform Publisher & Cron** | **Facebook Reels** (Meta Graph API 3-step), **TikTok Dual-Mode** (Mode 1 Official API Inbox/Drafts with OAuth auto-refresh & Mode 2 Playwright Studio Web with Cookies/Proxy + error screenshots), **Telegram Bot alerts**, 2×10m retry backoff, and 48h auto-cleanup triggered via free `cron-job.org`. |
| **6. Security & Portability** | AES-256-GCM encrypted channel credentials & `.env` secrets (`env_crypto.py`), strict Modal isolation (`backend/entrypoints/modal_app.py` only), plus ready-to-run `Dockerfile` for VPS migration. |

---

## 🧭 System Architecture

```mermaid
flowchart LR
    A[Douyin · TikTok · YT · FB · IG · X] --> B[Smart Downloader Router\nzsangtao / tikwm / savetik / yt-dlp]
    B --> C[FFmpeg Audio + Groq Whisper]
    C --> D[Gemini / Groq 1-Shot Translate\n5-Model Fallback + 3 Captions]
    D --> E[Review Studio PWA\nDrag · Resize · Fonts · 9:16 & 16:9]
    E --> F[FFmpeg CRF 18 Render\nBackblaze B2 / S3]
    F --> G[FB Reels · TikTok Dual-Mode\nTelegram Alerts · cron-job.org]
```

---

## 🚀 Quick Start (Local)

### 1. Backend (FastAPI + Pipeline Worker)
```powershell
python -m venv .venv
.venv\Scripts\pip.exe install -r backend/requirements.txt
copy .env.example .env
# Fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, S3_* (Backblaze B2), GROQ_API_KEY, GEMINI_API_KEY
```

*(Optional)* Encrypt & inspect sensitive keys in `.env` (AES-256-GCM `enc:v1:...`):
```powershell
.venv\Scripts\python.exe -m backend.scripts.env_crypto encrypt
.venv\Scripts\python.exe -m backend.scripts.env_crypto show
```

Start Backend API:
```powershell
.venv\Scripts\uvicorn.exe backend.api.main:app --reload --port 8000
```

### 2. Frontend (Next.js 15 PWA)
```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```
Open **http://localhost:3000** 🎉

### 3. Tests & Standalone CLI
```powershell
# Run full test suite (26 tests covering Milestones 1–4)
.venv\Scripts\python.exe -m pytest -v

# Run standalone CLI pipeline on 1 URL
.venv\Scripts\python.exe -m backend.test_pipeline "https://v.douyin.com/xxxx/" --lang vi --hardsub box_overlay
```

---

## ☁️ 100% Cloud Free-Tier Deployment

1. **Database (Supabase):** Run [supabase/schema.sql](supabase/schema.sql) in SQL Editor.
2. **Media Storage (Backblaze B2 — 10GB Free, No Card):** Create a Private bucket with 48h Lifecycle auto-delete + CORS for S3 API.
3. **Backend (Modal.com):** Create Modal Secret `tool-auto-vietsub` with your `.env` keys and deploy:
   ```powershell
   .venv\Scripts\modal.exe deploy backend/entrypoints/modal_app.py
   ```
4. **Frontend (Vercel):** Import `gbao86/Sub-Pilot`, set Root Directory to `frontend`, add `NEXT_PUBLIC_API_BASE_URL=<your-modal-url>`, and deploy.
5. **Scheduler (cron-job.org — Free):** Schedule a `POST` request to `<your-modal-url>/api/schedule/run-now` every 5–10 minutes (spawns heavy worker only when posts are due).

---

## 📄 Docs & Policies
- 📋 [Changelog](CHANGELOG.md)
- 🤝 [Contributing](CONTRIBUTING.md)
- 🔒 [Security Policy](SECURITY.md)
- 📜 [License](LICENSE) *(CC BY-NC-ND 4.0 — Attribution, NonCommercial, NoDerivatives)*

---

<div align="center">

### 👨‍💻 Author

**Trịnh Gia Bảo (`gbao86`)**  
[![GitHub](https://img.shields.io/badge/GitHub-gbao86-181717?style=flat-square&logo=github)](https://github.com/gbao86)
[![Email](https://img.shields.io/badge/Email-tiktokthu10%40gmail.com-EA4335?style=flat-square&logo=gmail&logoColor=white)](mailto:tiktokthu10@gmail.com)

<img src="./assets/footer.svg" width="100%" alt="Footer Wave" />

</div>
