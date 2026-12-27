"""Scheduled posts CRUD and 1-click TikTok publish mode switch."""

from datetime import datetime
from typing import Any, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from backend.api.dispatcher import dispatch_scheduler_tick
from backend.core.auth import get_current_user
from backend.core.database import Database, get_db

router = APIRouter(prefix="/schedule", tags=["schedule"])

PublishMode = Literal["tiktok_api_draft", "tiktok_playwright", "tiktok_zernio", "facebook_reels_api"]


class ScheduleCreateRequest(BaseModel):
    job_id: str
    channel_id: str
    publish_mode: Optional[PublishMode] = None
    caption: str = Field(..., min_length=1)
    scheduled_at: datetime


class ScheduleUpdateRequest(BaseModel):
    publish_mode: Optional[PublishMode] = None
    caption: Optional[str] = Field(default=None, min_length=1)
    scheduled_at: Optional[datetime] = None


@router.get("")
def list_scheduled_posts(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    return db.list_scheduled_posts(status=status, limit=limit, user_id=current_user["id"])


@router.post("", status_code=201)
def create_scheduled_post(
    payload: ScheduleCreateRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    job = db.get_job(payload.job_id)
    if not job or job.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=404, detail="Job not found")

    channel = db.get_channel(payload.channel_id)
    if not channel or channel.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=404, detail="Channel not found")

    publish_mode = payload.publish_mode or channel["publish_mode"]
    return db.create_scheduled_post(
        {
            "user_id": current_user["id"],
            "job_id": payload.job_id,
            "channel_id": payload.channel_id,
            "publish_mode": publish_mode,
            "caption": payload.caption,
            "scheduled_at": payload.scheduled_at.isoformat(),
            "status": "PENDING",
        }
    )


@router.patch("/{post_id}")
def update_scheduled_post(
    post_id: str,
    payload: ScheduleUpdateRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    existing = db.get_scheduled_post(post_id)
    if not existing or existing.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=404, detail="Scheduled post not found")

    updates: dict[str, Any] = {}
    if payload.publish_mode is not None:
        updates["publish_mode"] = payload.publish_mode
    if payload.caption is not None:
        updates["caption"] = payload.caption
    if payload.scheduled_at is not None:
        updates["scheduled_at"] = payload.scheduled_at.isoformat()

    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    updated = db.update_scheduled_post(post_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Scheduled post not found")
    return updated


@router.delete("/{post_id}", status_code=204)
def delete_scheduled_post(
    post_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> None:
    existing = db.get_scheduled_post(post_id)
    if not existing or existing.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=404, detail="Scheduled post not found")
    db.delete_scheduled_post(post_id)


@router.post("/run-now")
def trigger_scheduler_now(
    background_tasks: BackgroundTasks,
    force: bool = Query(default=False),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Lightweight cron-job.org endpoint: only spawns heavy worker when due posts exist."""
    due = db.get_due_scheduled_posts()
    if not due and not force:
        return {"due_count": 0, "dispatched": False, "mode": "idle"}

    mode = dispatch_scheduler_tick(background_tasks=background_tasks)
    return {"due_count": len(due), "dispatched": True, "mode": mode}
