# Sub-Pilot

Cloud-first **Douyin Auto-Edit & Multi-Platform Publisher** (Vietnamese & English).

Automates short-form video repurposing:
1. **Download** watermark-free HD Douyin videos via pluggable providers (`zsangtao`, `tikwm`, `savetik`) with automatic fallback and `>=720p` quality gate.
2. **Transcribe & Translate (AI)** with Groq Whisper (`verbose_json`) + Gemini Structured JSON Output (1-request-per-video, zero timestamp drift, up to 5 backup models per API key, automatic Groq LLM fallback).
3. **Auto-Edit (High Quality)** `.ass` Safe Zone 9:16 subtitles (`box_overlay`, `blur`, `clean`) burned with FFmpeg (`-crf 18`, BT.709 color preservation, AAC copy).
4. **Cloud API & Worker** FastAPI + Supabase PostgreSQL + Cloudflare R2 + thin Modal.com / Docker entrypoints.

## Quick Start (Local)

```powershell
python -m venv .venv
.venv\Scripts\pip.exe install -r backend/requirements.txt
copy .env.example .env
# Fill in GROQ_API_KEY and GEMINI_API_KEY in .env
```

### Run Tests
```powershell
.venv\Scripts\python.exe -m pytest -v
```

### Run CLI Pipeline (Milestone 1)
```powershell
.venv\Scripts\python.exe -m backend.test_pipeline "https://v.douyin.com/xxxx/" --lang vi --hardsub box_overlay
```

### Run FastAPI Locally (Milestone 2)
```powershell
.venv\Scripts\uvicorn.exe backend.api.main:app --reload
```

### Deploy to Modal.com
```powershell
modal deploy backend/entrypoints/modal_app.py
```
