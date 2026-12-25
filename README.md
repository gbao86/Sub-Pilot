<div align="center">

<!-- Animated Wave Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:4F46E5,50:6366F1,100:0EA5E9&height=200&section=header&text=Sub-Pilot&fontSize=64&fontColor=ffffff&fontAlignY=38&desc=Douyin%20Auto-Edit%20%26%20Multi-Platform%20Publisher&descAlignY=62&descSize=18&animation=fadeIn" width="100%" alt="Sub-Pilot Banner" />

<!-- Animated Typing Tagline -->
<a href="https://github.com/gbao86/Sub-Pilot">
  <img src="https://readme-typing-svg.demolab.com?font=Be+Vietnam+Pro&weight=600&size=18&duration=3000&pause=900&color=4F46E5&center=true&vCenter=true&width=720&lines=Paste+a+Douyin+link+%E2%86%92+HD+Video+%2B+AI+Subtitles+%2B+3+Captions;Real-Time+Review+Studio+(9%3A16+%26+16%3A9+%C2%B7+Drag+%26+Resize+Sub);High-Retention+FFmpeg+CRF+18+%C2%B7+BT.709+%C2%B7+Zero+Timestamp+Drift;Cloud-First+on+Next.js+%2B+FastAPI+%2B+Supabase+%2B+Modal" alt="Typing SVG" />
</a>

<br />

<!-- Tech Stack Badges -->
<p>
  <img src="https://img.shields.io/badge/Version-0.0.2-4F46E5?style=for-the-badge" alt="Version" />
  <img src="https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/FastAPI-Python%203.11+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/FFmpeg-CRF%2018-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
  <img src="https://img.shields.io/badge/Languages-VI%20%7C%20EN-6366F1?style=for-the-badge" alt="VI | EN" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-CC%20BY--NC--ND%204.0-lightgrey?style=for-the-badge&logo=creativecommons&logoColor=white" alt="CC BY-NC-ND 4.0" /></a>
</p>

<!-- Subtle Animated Coding Mascot -->
<img src="https://media.giphy.com/media/LmNwrBhejkK9EFP504/giphy.gif" width="160" alt="Auto-Pilot Coding Cat" />

</div>

---

## ✨ What Sub-Pilot Does

> One paste, zero tedious editing — turn short-form Douyin videos into ready-to-publish **Vietnamese** or **English** clips with crisp burned-in subtitles and AI captions.

| Stage | Highlights |
| :--- | :--- |
| **1. Smart Download** | Pluggable watermark-free HD providers (`zsangtao` → `tikwm` → `savetik`) with automatic share-text URL sanitizer & quality gate. |
| **2. AI Transcribe & Translate** | Groq Whisper (`verbose_json`) + Gemini Structured JSON Output (1 request/video, zero timestamp drift, up to **5 backup models** per key + Groq LLM fallback). |
| **3. Interactive Review Studio** | Next.js PWA with **Light / Dark Mode**, **VI \| EN** UI, real-time synced subtitle overlay, **9:16 & 16:9** preview, drag-and-drop position, resizable box, font size & dynamic local `.ttf` fonts. |
| **4. High-Retention Render** | FFmpeg `libx264` (`-crf 18`, BT.709 color preservation, native FPS, AAC copy) with `box_overlay`, `blur`, and `clean` hardsub modes. |
| **5. Cloud-Ready Architecture** | FastAPI + Supabase + S3-compatible storage (Backblaze B2 / R2) + AES-256-GCM encrypted `.env` & credentials + swappable Modal.com / Docker entrypoints. |

---

## 🧭 Pipeline Flow

```mermaid
flowchart LR
    A[Douyin Share Link] --> B[Downloader Fallback Chain]
    B --> C[FFmpeg Audio + Groq Whisper]
    C --> D[Gemini / Groq 1-Shot Translate + 3 Captions]
    D --> E[Review Studio PWA]
    E --> F[FFmpeg CRF 18 Render]
    F --> G[Schedule & Multi-Platform Publish]
```

---

## 🚀 Quick Start

### 1. Backend (FastAPI + Worker)
```powershell
python -m venv .venv
.venv\Scripts\pip.exe install -r backend/requirements.txt
copy .env.example .env
# Fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GROQ_API_KEY, GEMINI_API_KEY
```

Encrypt sensitive keys in `.env` (optional, AES-256-GCM):
```powershell
.venv\Scripts\python.exe -m backend.scripts.env_crypto encrypt
```

Start Backend API:
```powershell
.venv\Scripts\uvicorn.exe backend.api.main:app --reload --port 8000
```

### 2. Frontend (Next.js PWA)
```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```
Open **http://localhost:3000** 🎉

### 3. Tests & Modal Deploy
```powershell
# Run automated backend tests
.venv\Scripts\python.exe -m pytest -v

# Deploy serverless API + worker to Modal.com
modal deploy backend/entrypoints/modal_app.py
```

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

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0EA5E9,50:6366F1,100:4F46E5&height=90&section=footer" width="100%" alt="Footer Wave" />

</div>
