"""Platform-agnostic FastAPI application entrypoint (NO Modal imports)."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.api.routes import channels, jobs, providers, schedule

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


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
