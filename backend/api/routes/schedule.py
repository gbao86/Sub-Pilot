"""Scheduled posts CRUD and 1-click TikTok publish mode switch."""

from datetime import datetime
from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from backend.core.database import Database, get_db

router = APIRouter(prefix="/schedule", tags=["schedule"])

PublishMode = Literal["tiktok_api_draft", "tiktok_playwright", "facebook_reels_api"]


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
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    return db.list_scheduled_posts(status=status, limit=limit)


@router.post("", status_code=201)
def create_scheduled_post(
    payload: ScheduleCreateRequest,
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    job = db.get_job(payload.job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    channel = db.get_channel(payload.channel_id)
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    publish_mode = payload.publish_mode or channel["publish_mode"]
    return db.create_scheduled_post(
        {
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
    db: Database = Depends(get_db),
) -> dict[str, Any]:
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
def delete_scheduled_post(post_id: str, db: Database = Depends(get_db)) -> None:
    if not db.delete_scheduled_post(post_id):
        raise HTTPException(status_code=404, detail="Scheduled post not found")


@router.post("/run-now")
def trigger_scheduler_now(db: Database = Depends(get_db)) -> dict[str, int]:
    """Manually trigger a scheduler tick to process due scheduled posts immediately."""
    from backend.services.publisher.scheduler import process_due_posts

    return process_due_posts(db=db)
