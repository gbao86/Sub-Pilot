"""Video job endpoints: Quick Add (single/batch), Review Studio edit, approve & render."""

from datetime import datetime, timedelta, timezone
from typing import Any, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from backend.api.dispatcher import dispatch_job_stage
from backend.core.auth import get_current_user, get_month_start_utc_iso
from backend.core.config import get_settings
from backend.core.database import Database, get_db
from backend.core.storage import R2Storage, StorageError
from backend.core.url_utils import sanitize_url

router = APIRouter(prefix="/jobs", tags=["jobs"])

HardsubMode = Literal["box_overlay", "blur", "clean"]
BlurVisibility = Literal["with_subtitle", "always"]
TargetLanguage = Literal["vi", "en"]
SourcePlatform = Literal["auto", "douyin", "tiktok", "youtube", "facebook", "instagram", "x"]


class JobCreateRequest(BaseModel):
    source_url: str = Field(..., min_length=5)
    source_platform: SourcePlatform = "auto"
    channel_id: Optional[str] = None
    target_language: Optional[TargetLanguage] = None
    hardsub_mode: HardsubMode = "box_overlay"
    blur_visibility: Optional[BlurVisibility] = None
    auto_approve: bool = False


class JobBatchCreateRequest(BaseModel):
    source_urls: list[str] = Field(..., min_length=1, max_length=50)
    source_platform: SourcePlatform = "auto"
    channel_id: Optional[str] = None
    target_language: Optional[TargetLanguage] = None
    hardsub_mode: HardsubMode = "box_overlay"
    blur_visibility: Optional[BlurVisibility] = None
    auto_approve: bool = False


class JobUpdateRequest(BaseModel):
    vi_segments_json: Optional[list[dict[str, Any]]] = None
    selected_caption: Optional[str] = None
    hardsub_mode: Optional[HardsubMode] = None
    target_language: Optional[TargetLanguage] = None
    subtitle_style: Optional[dict[str, Any]] = None


class JobApproveRequest(BaseModel):
    vi_segments_json: Optional[list[dict[str, Any]]] = None
    selected_caption: Optional[str] = None
    hardsub_mode: Optional[HardsubMode] = None
    subtitle_style: Optional[dict[str, Any]] = None


class JobVoiceoverPreviewRequest(BaseModel):
    vi_segments_json: Optional[list[dict[str, Any]]] = None
    subtitle_style: Optional[dict[str, Any]] = None
    mode: Literal["single_cue", "full"] = "full"
    sample_text: Optional[str] = Field(default=None, max_length=400)


def _append_cache_buster(url: str, ts: Any) -> str:
    if not ts:
        return url
    sep = "&" if "?" in url else "?"
    return f"{url}{sep}v={ts}"


def _attach_media_urls(job: dict[str, Any]) -> dict[str, Any]:
    """Attach presigned R2 preview URLs if R2 is configured."""
    enriched = dict(job)
    try:
        storage = R2Storage()
        if job.get("raw_video_r2_key"):
            enriched["raw_video_url"] = storage.get_presigned_url(job["raw_video_r2_key"])
        if job.get("final_video_r2_key"):
            enriched["final_video_url"] = storage.get_presigned_url(job["final_video_r2_key"])
        style = job.get("subtitle_style")
        if isinstance(style, dict):
            if style.get("voiceover_preview_r2_key"):
                url = storage.get_presigned_url(str(style["voiceover_preview_r2_key"]))
                enriched["voiceover_preview_url"] = _append_cache_buster(
                    url, style.get("voiceover_preview_ts")
                )
            if style.get("voiceover_sample_r2_key"):
                surl = storage.get_presigned_url(str(style["voiceover_sample_r2_key"]))
                enriched["voiceover_sample_url"] = _append_cache_buster(
                    surl, style.get("voiceover_sample_ts")
                )
    except StorageError:
        pass
    return enriched


def _resolve_target_language(
    requested: Optional[TargetLanguage],
    channel_id: Optional[str],
    db: Database,
    user_id: str,
) -> TargetLanguage:
    if channel_id:
        channel = db.get_channel(channel_id)
        if not channel or channel.get("user_id") != user_id:
            raise HTTPException(status_code=404, detail="Channel not found")
        if not requested and channel.get("target_language") in ("vi", "en"):
            return channel["target_language"]
    return requested or "vi"


def _get_owned_job(job_id: str, user_id: str, db: Database) -> dict[str, Any]:
    job = db.get_job(job_id)
    if not job or job.get("user_id") != user_id:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


def _enforce_monthly_quota(current_user: dict[str, Any], db: Database, requested_count: int = 1) -> None:
    """Enforce monthly video quota for non-admin commercial customer accounts."""
    if current_user.get("role") == "admin":
        return
    limit = int(current_user.get("monthly_job_limit") or 0)
    if limit <= 0:
        return
    used = db.count_user_jobs_since(current_user["id"], get_month_start_utc_iso())
    if used + requested_count > limit:
        zalo = get_settings().zalo_phone
        raise HTTPException(
            status_code=403,
            detail=(
                f"Bạn đã dùng hết hạn mức {used}/{limit} video tháng này. "
                f"Vui lòng nâng cấp hoặc gia hạn qua Zalo {zalo}."
            ),
        )


STALE_IN_PROGRESS_STATUSES = ("DOWNLOADING", "TRANSCRIBING", "TRANSLATING", "RENDERING")
STALE_JOB_TIMEOUT_MINUTES = 15


def _recover_if_stale(job: dict[str, Any], db: Database) -> dict[str, Any]:
    """Auto-recover zombie jobs stuck in processing after a cloud worker hard timeout."""
    if job.get("status") not in STALE_IN_PROGRESS_STATUSES:
        return job
    ts_raw = job.get("updated_at") or job.get("created_at")
    if not isinstance(ts_raw, str) or not ts_raw:
        return job
    try:
        dt = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=STALE_JOB_TIMEOUT_MINUTES)
        if dt.astimezone(timezone.utc) < cutoff:
            recovered = db.update_job(
                str(job["id"]),
                {
                    "status": "FAILED",
                    "error_message": "Worker timed out (>15m on cloud). Click Retry to resume.",
                },
            )
            return recovered or {
                **job,
                "status": "FAILED",
                "error_message": "Worker timed out (>15m on cloud). Click Retry to resume.",
            }
    except Exception:
        pass
    return job


@router.get("")
def list_jobs(
    status: Optional[str] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = db.list_jobs(status=status, limit=limit, user_id=current_user["id"])
    return [_recover_if_stale(row, db) for row in rows]


@router.get("/{job_id}")
def get_job(
    job_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    job = _recover_if_stale(_get_owned_job(job_id, current_user["id"], db), db)
    return _attach_media_urls(job)


@router.post("", status_code=201)
def create_job(
    payload: JobCreateRequest,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    try:
        clean_url = sanitize_url(payload.source_url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    _enforce_monthly_quota(current_user, db, 1)

    target_lang = _resolve_target_language(payload.target_language, payload.channel_id, db, current_user["id"])
    job_data: dict[str, Any] = {
        "user_id": current_user["id"],
        "source_url": clean_url,
        "channel_id": payload.channel_id,
        "target_language": target_lang,
        "hardsub_mode": payload.hardsub_mode,
        "auto_approve": payload.auto_approve,
        "status": "QUEUED",
    }
    initial_style: dict[str, Any] = {}
    if payload.source_platform != "auto":
        initial_style["source_platform"] = payload.source_platform
    if payload.hardsub_mode == "blur" and payload.blur_visibility is not None:
        initial_style["blur_visibility"] = payload.blur_visibility
    if initial_style:
        job_data["subtitle_style"] = initial_style
    created = db.create_job(job_data)
    dispatch_job_stage(str(created["id"]), "ingest_and_translate", background_tasks=background_tasks)
    return created


@router.post("/batch", status_code=201)
def create_jobs_batch(
    payload: JobBatchCreateRequest,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    target_lang = _resolve_target_language(payload.target_language, payload.channel_id, db, current_user["id"])
    created_jobs: list[dict[str, Any]] = []
    skipped: list[dict[str, str]] = []
    valid_urls: list[str] = []

    for raw_url in payload.source_urls:
        try:
            valid_urls.append(sanitize_url(raw_url))
        except ValueError as exc:
            skipped.append({"input": raw_url, "reason": str(exc)})

    if valid_urls:
        _enforce_monthly_quota(current_user, db, len(valid_urls))

    for clean_url in valid_urls:
        job_data: dict[str, Any] = {
            "user_id": current_user["id"],
            "source_url": clean_url,
            "channel_id": payload.channel_id,
            "target_language": target_lang,
            "hardsub_mode": payload.hardsub_mode,
            "auto_approve": payload.auto_approve,
            "status": "QUEUED",
        }
        initial_style: dict[str, Any] = {}
        if payload.source_platform != "auto":
            initial_style["source_platform"] = payload.source_platform
        if payload.hardsub_mode == "blur" and payload.blur_visibility is not None:
            initial_style["blur_visibility"] = payload.blur_visibility
        if initial_style:
            job_data["subtitle_style"] = initial_style
        job = db.create_job(job_data)
        dispatch_job_stage(str(job["id"]), "ingest_and_translate", background_tasks=background_tasks)
        created_jobs.append(job)

    return {"created": created_jobs, "skipped": skipped}


@router.patch("/{job_id}")
def update_job(
    job_id: str,
    payload: JobUpdateRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    _get_owned_job(job_id, current_user["id"], db)
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    updated = db.update_job(job_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Job not found")
    return updated


@router.post("/{job_id}/voiceover-preview")
def generate_voiceover_preview(
    job_id: str,
    payload: JobVoiceoverPreviewRequest,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Save current edits and dispatch `preview_voiceover` (single cue or full track)."""
    job = _get_owned_job(job_id, current_user["id"], db)
    existing_style = job.get("subtitle_style") if isinstance(job.get("subtitle_style"), dict) else {}
    merged_style = dict(existing_style)
    if isinstance(payload.subtitle_style, dict):
        for k, v in payload.subtitle_style.items():
            # Preserve server-managed preview/sample metadata against stale client payloads
            if k.startswith("voiceover_preview_") or k.startswith("voiceover_sample_"):
                continue
            merged_style[k] = v

    merged_style["voiceover_preview_request_mode"] = payload.mode

    if payload.mode == "single_cue":
        clean_sample = " ".join((payload.sample_text or "").strip().split())[:400]
        if not clean_sample:
            candidate_segs = payload.vi_segments_json or job.get("vi_segments_json") or []
            for seg in candidate_segs:
                txt = " ".join(str(seg.get("text") or "").strip().split())
                if txt:
                    clean_sample = txt[:400]
                    break
        if not clean_sample:
            raise HTTPException(status_code=400, detail="Chưa có câu phụ đề nào để nghe thử.")
        merged_style["voiceover_sample_text"] = clean_sample
        merged_style["voiceover_sample_status"] = "GENERATING"
        merged_style["voiceover_sample_error"] = None
    else:
        merged_style["voiceover_preview_status"] = "GENERATING"
        merged_style["voiceover_preview_error"] = None

    updates: dict[str, Any] = {"subtitle_style": merged_style}
    if payload.vi_segments_json is not None:
        updates["vi_segments_json"] = payload.vi_segments_json

    updated = db.update_job(job_id, updates) or {**job, **updates}
    dispatch_job_stage(job_id, "preview_voiceover", background_tasks=background_tasks)
    return _attach_media_urls(updated)


@router.post("/{job_id}/approve")
def approve_and_render_job(
    job_id: str,
    payload: JobApproveRequest,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    job = _get_owned_job(job_id, current_user["id"], db)

    updates = payload.model_dump(exclude_none=True)
    updates["status"] = "RENDERING"
    updates["error_message"] = None
    updated = db.update_job(job_id, updates) or job

    dispatch_job_stage(job_id, "render_final", background_tasks=background_tasks)
    return updated


@router.post("/{job_id}/retry")
def retry_job(
    job_id: str,
    background_tasks: BackgroundTasks,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    job = _get_owned_job(job_id, current_user["id"], db)

    stage = "render_final" if job.get("raw_video_r2_key") and job.get("vi_segments_json") else "ingest_and_translate"
    updated = db.update_job(job_id, {"status": "QUEUED", "error_message": None}) or job
    dispatch_job_stage(job_id, stage, background_tasks=background_tasks)
    return updated


@router.delete("/{job_id}", status_code=204)
def delete_job(
    job_id: str,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> None:
    job = _get_owned_job(job_id, current_user["id"], db)

    # Clean up stored media files on B2/R2/local when deleting a job
    try:
        storage = R2Storage()
        for key in (job.get("raw_video_r2_key"), job.get("final_video_r2_key")):
            if key:
                storage.delete_object(key)
    except Exception:
        pass

    db.delete_job(job_id)
