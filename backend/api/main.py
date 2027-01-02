"""Platform-agnostic FastAPI application entrypoint (NO Modal imports)."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse

from backend.api.routes import admin, analytics, auth, channels, fonts, jobs, payments, providers, schedule, tts
from backend.core.storage import LOCAL_STORAGE_ROOT

app = FastAPI(
    title="Sub-Pilot — Multi-Platform Video Auto-Sub & Publisher API",
    version="0.0.7",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(payments.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")
app.include_router(channels.router, prefix="/api")
app.include_router(schedule.router, prefix="/api")
app.include_router(providers.router, prefix="/api")
app.include_router(fonts.router, prefix="/api")
app.include_router(tts.router, prefix="/api")

# Auto-register GitHub Actions worker dispatcher when configured (Modal overrides in modal_app.py)
try:
    from backend.entrypoints.github_actions import register_github_actions_dispatcher_if_configured

    register_github_actions_dispatcher_if_configured()
except Exception:
    pass


@app.get("/api/media/{media_path:path}")
def serve_local_media(media_path: str) -> FileResponse:
    """Serve locally stored media when Cloudflare R2 is not configured in local dev."""
    base = LOCAL_STORAGE_ROOT.resolve()
    target = (base / media_path).resolve()
    if not str(target).startswith(str(base)) or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(target)


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
def root_status_page() -> str:
    """Clean, professional API status landing page at the root Modal URL."""
    return """<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Sub-Pilot API — Operational</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: "Be Vietnam Pro", system-ui, -apple-system, sans-serif;
      background: #F8F9FA;
      color: #111827;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 580px;
      background: #FFFFFF;
      border: 1px solid #E5E7EB;
      border-radius: 16px;
      padding: 32px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.04);
    }
    .header { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .logo {
      width: 40px; height: 40px; border-radius: 10px;
      background: #4F46E5; color: #FFFFFF;
      display: flex; align-items: center; justify-content: center;
      font-weight: 700; font-size: 15px; letter-spacing: -0.5px;
    }
    h1 { font-size: 20px; font-weight: 700; letter-spacing: -0.3px; }
    .sub { font-size: 13px; color: #6B7280; margin-top: 2px; }
    .pill {
      display: inline-flex; align-items: center; gap: 7px;
      padding: 6px 12px; border-radius: 999px;
      background: #ECFDF5; border: 1px solid #A7F3D0; color: #047857;
      font-size: 12px; font-weight: 600;
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #10B981; animation: pulse 2s infinite; }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 24px; }
    .stat {
      border: 1px solid #F3F4F6; background: #FAFAFA;
      border-radius: 10px; padding: 14px;
    }
    .stat-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #6B7280; font-weight: 600; }
    .stat-val { font-family: "JetBrains Mono", monospace; font-size: 13px; color: #111827; margin-top: 4px; font-weight: 500; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center;
      padding: 10px 16px; border-radius: 9px; font-size: 13px; font-weight: 600;
      text-decoration: none; transition: all 0.15s ease;
    }
    .btn-primary { background: #4F46E5; color: #FFFFFF; }
    .btn-primary:hover { background: #4338CA; }
    .btn-secondary { background: #FFFFFF; color: #374151; border: 1px solid #E5E7EB; }
    .btn-secondary:hover { background: #F9FAFB; }
    .footer {
      margin-top: 24px; padding-top: 16px; border-top: 1px solid #F3F4F6;
      font-size: 12px; color: #9CA3AF; display: flex; justify-content: space-between;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="brand">
        <div class="logo">SP</div>
        <div>
          <h1>Sub-Pilot API</h1>
          <div class="sub">Multi-Platform Video Auto-Sub &amp; Publisher</div>
        </div>
      </div>
      <span class="pill"><span class="dot"></span>Operational</span>
    </div>

    <div class="grid">
      <div class="stat">
        <div class="stat-label">Version</div>
        <div class="stat-val">v0.0.7 · FastAPI</div>
      </div>
      <div class="stat">
        <div class="stat-label">Compute</div>
        <div class="stat-val">Modal Serverless</div>
      </div>
      <div class="stat">
        <div class="stat-label">AI Pipeline</div>
        <div class="stat-val">Groq Whisper + Gemini + Edge TTS</div>
      </div>
      <div class="stat">
        <div class="stat-label">Encoding</div>
        <div class="stat-val">FFmpeg CRF 18 · BT.709</div>
      </div>
    </div>

    <div class="actions">
      <a class="btn btn-primary" href="/docs">Open API Docs (Swagger)</a>
      <a class="btn btn-secondary" href="/health">Health JSON</a>
      <a class="btn btn-secondary" href="/api/providers">Providers Status</a>
    </div>

    <div class="footer">
      <span>Trịnh Gia Bảo (@gbao86)</span>
      <span>CC BY-NC-ND 4.0</span>
    </div>
  </div>
</body>
</html>"""


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
