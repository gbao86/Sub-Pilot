"""Platform-agnostic FastAPI application entrypoint (NO Modal imports)."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from backend.api.routes import channels, fonts, jobs, providers, schedule
from backend.core.storage import LOCAL_STORAGE_ROOT

app = FastAPI(
    title="Douyin Auto-Edit & Multi-Platform Publisher API",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(jobs.router, prefix="/api")
app.include_router(channels.router, prefix="/api")
app.include_router(schedule.router, prefix="/api")
app.include_router(providers.router, prefix="/api")
app.include_router(fonts.router, prefix="/api")


@app.get("/api/media/{media_path:path}")
def serve_local_media(media_path: str) -> FileResponse:
    """Serve locally stored media when Cloudflare R2 is not configured in local dev."""
    base = LOCAL_STORAGE_ROOT.resolve()
    target = (base / media_path).resolve()
    if not str(target).startswith(str(base)) or not target.is_file():
        raise HTTPException(status_code=404, detail="Media file not found")
    return FileResponse(target)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
