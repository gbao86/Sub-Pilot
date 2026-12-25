# Sub-Pilot

Cloud-first **Douyin Auto-Edit & Multi-Platform Publisher** (Vietnamese & English).

Automates short-form video repurposing:
1. **Download** watermark-free HD Douyin videos via pluggable providers (`zsangtao`, `tikwm`, `savetik`) with automatic fallback and quality gate.
2. **Transcribe & Translate (AI)** with Groq Whisper (`verbose_json`) + Gemini Structured JSON Output (1-request-per-video, zero timestamp drift, up to 5 backup models per API key, automatic Groq LLM fallback).
3. **Interactive Review Studio (Next.js PWA)** Light/Dark mode, `VI | EN` i18n, real-time synced subtitle preview (`9:16` & `16:9`), drag-and-drop subtitle positioning, resizable box, font size & dynamic local font picker.
4. **Auto-Edit (High Quality)** `.ass` subtitles (`box_overlay`, `blur`, `clean`) burned with FFmpeg (`-crf 18`, BT.709 color preservation, native FPS, AAC copy).
5. **Cloud API & Worker** FastAPI + Supabase PostgreSQL + S3-compatible storage (Backblaze B2 / Cloudflare R2) + thin Modal.com / Docker entrypoints.

## Quick Start (Local)

### 1. Backend Setup
```powershell
python -m venv .venv
.venv\Scripts\pip.exe install -r backend/requirements.txt
copy .env.example .env
# Fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, GROQ_API_KEY, GEMINI_API_KEY (and optional S3/Backblaze B2 keys)
```

*(Optional)* Encrypt sensitive keys in `.env` with AES-256-GCM:
```powershell
.venv\Scripts\python.exe -m backend.scripts.env_crypto encrypt
.venv\Scripts\python.exe -m backend.scripts.env_crypto status
```

Run Backend API:
```powershell
.venv\Scripts\uvicorn.exe backend.api.main:app --reload --port 8000
```

### 2. Frontend PWA Setup
```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```
Open http://localhost:3000.

### 3. Tests & CLI
```powershell
# Run backend test suite
.venv\Scripts\python.exe -m pytest -v

# Run standalone CLI pipeline (Milestone 1)
.venv\Scripts\python.exe -m backend.test_pipeline "https://v.douyin.com/xxxx/" --lang vi --hardsub box_overlay
```

### 4. Deploy to Modal.com
```powershell
modal deploy backend/entrypoints/modal_app.py
```

See [CHANGELOG.md](CHANGELOG.md), [LICENSE](LICENSE), [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for details.
