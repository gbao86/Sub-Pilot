"""5-minute scheduler poller, retry backoff, Telegram alerts, and 48h storage cleanup."""

from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
import tempfile
from typing import Any, Optional

from backend.core.crypto import decrypt_json, encrypt_json
from backend.core.database import Database, get_db
from backend.core.storage import R2Storage
from backend.services.publisher.base import (
    BasePublisher,
    PublishContext,
    PublishError,
)
from backend.services.publisher.notifier import TelegramNotifier
from backend.services.publisher.platforms.facebook_reels import FacebookReelsPublisher
from backend.services.publisher.platforms.tiktok_api import TikTokApiDraftPublisher
from backend.services.publisher.platforms.tiktok_web import TikTokWebPublisher
from backend.services.publisher.platforms.tiktok_zernio import TikTokZernioPublisher

logger = logging.getLogger(__name__)

MAX_RETRIES = 2
RETRY_BACKOFF_MINUTES = 10
MEDIA_RETENTION_HOURS = 48


def build_default_publishers() -> dict[str, BasePublisher]:
    """Return the default publish_mode -> BasePublisher adapter registry."""
    adapters: list[BasePublisher] = [
        FacebookReelsPublisher(),
        TikTokApiDraftPublisher(),
        TikTokWebPublisher(),
        TikTokZernioPublisher(),
    ]
    return {pub.mode: pub for pub in adapters}


def process_due_posts(
    db: Optional[Database] = None,
    storage: Optional[R2Storage] = None,
    notifier: Optional[TelegramNotifier] = None,
    publishers: Optional[dict[str, BasePublisher]] = None,
    run_cleanup: bool = True,
) -> dict[str, int]:
    """Poll due PENDING scheduled_posts, publish them, handle retries, and clean old media."""
    db = db or get_db()
    storage = storage or R2Storage()
    notifier = notifier or TelegramNotifier()
    registry = publishers or build_default_publishers()

    now_utc = datetime.now(timezone.utc)
    due_posts = db.get_due_scheduled_posts(now_iso=now_utc.isoformat())
    logger.info("Scheduler tick: found %d due scheduled post(s)", len(due_posts))

    summary = {"processed": 0, "published": 0, "drafted": 0, "retried": 0, "failed": 0, "cleaned": 0}

    for post in due_posts:
        post_id = str(post["id"])
        publish_mode = str(post["publish_mode"])
        retry_count = int(post.get("retry_count") or 0)

        db.update_scheduled_post(post_id, {"status": "PUBLISHING", "error_message": None})
        summary["processed"] += 1

        channel_name = str(post.get("channel_id") or "Unknown Channel")
        try:
            publisher = registry.get(publish_mode)
            if not publisher:
                raise PublishError(f"Unsupported publish_mode: {publish_mode!r}")

            job = db.get_job(str(post["job_id"]))
            if not job:
                raise PublishError(f"Video job not found: {post['job_id']}")

            final_key = job.get("final_video_r2_key")
            if not final_key:
                raise PublishError(f"Job {post['job_id']} has no rendered final_video_r2_key")

            channel = db.get_channel(str(post["channel_id"]))
            if not channel:
                raise PublishError(f"Channel not found: {post['channel_id']}")
            channel_name = str(channel.get("name") or channel_name)

            credentials = decrypt_json(channel["credentials_encrypted"])
            video_url = storage.get_presigned_url(final_key, expires_in=3600)

            with tempfile.TemporaryDirectory(prefix=f"pub_{post_id}_") as tmp_dir:
                work_dir = Path(tmp_dir)
                local_video_path: Optional[Path] = None
                if publish_mode in ("tiktok_playwright", "tiktok_api_draft"):
                    local_video_path = storage.download_file(final_key, work_dir / "final.mp4")

                ctx = PublishContext(
                    post_id=post_id,
                    job_id=str(post["job_id"]),
                    channel_id=str(post["channel_id"]),
                    channel_name=channel_name,
                    publish_mode=publish_mode,
                    caption=str(post["caption"]),
                    video_url=video_url,
                    credentials=credentials,
                    local_video_path=local_video_path,
                    proxy_url=channel.get("proxy_url"),
                    work_dir=work_dir,
                )

                try:
                    result = publisher.publish(ctx)
                except PublishError as pub_err:
                    # Upload error screenshot inside TemporaryDirectory before cleanup
                    screenshot_url: Optional[str] = None
                    if pub_err.screenshot_path and pub_err.screenshot_path.exists():
                        ss_key = f"errors/{post_id}/{pub_err.screenshot_path.name}"
                        try:
                            storage.upload_file(pub_err.screenshot_path, ss_key, content_type="image/png")
                            screenshot_url = storage.get_presigned_url(ss_key, expires_in=86400)
                        except Exception as upload_exc:
                            logger.warning("Failed to upload error screenshot: %s", upload_exc)

                    _handle_publish_failure(
                        db=db,
                        notifier=notifier,
                        post_id=post_id,
                        channel_name=channel_name,
                        publish_mode=publish_mode,
                        retry_count=retry_count,
                        error_message=str(pub_err),
                        screenshot_path=pub_err.screenshot_path,
                        screenshot_url=screenshot_url,
                        summary=summary,
                    )
                    continue

            # Persist refreshed OAuth tokens if publisher refreshed them
            if result.updated_credentials is not None:
                db.update_channel(
                    str(channel["id"]),
                    {"credentials_encrypted": encrypt_json(result.updated_credentials)},
                )

            db.update_scheduled_post(
                post_id,
                {
                    "status": result.status,
                    "published_at": datetime.now(timezone.utc).isoformat(),
                    "error_message": None,
                },
            )

            if result.status == "DRAFTED":
                summary["drafted"] += 1
                notifier.notify_drafted_tiktok(channel_name=channel_name, caption=str(post["caption"]))
            else:
                summary["published"] += 1
                notifier.notify_published(
                    channel_name=channel_name,
                    publish_mode=publish_mode,
                    caption=str(post["caption"]),
                    platform_post_id=result.platform_post_id,
                )

        except Exception as exc:
            logger.exception("Unexpected error publishing post %s: %s", post_id, exc)
            _handle_publish_failure(
                db=db,
                notifier=notifier,
                post_id=post_id,
                channel_name=channel_name,
                publish_mode=publish_mode,
                retry_count=retry_count,
                error_message=str(exc),
                screenshot_path=None,
                screenshot_url=None,
                summary=summary,
            )

    if run_cleanup:
        summary["cleaned"] = cleanup_old_media(db=db, storage=storage)

    return summary


def _handle_publish_failure(
    db: Database,
    notifier: TelegramNotifier,
    post_id: str,
    channel_name: str,
    publish_mode: str,
    retry_count: int,
    error_message: str,
    screenshot_path: Optional[Path],
    screenshot_url: Optional[str],
    summary: dict[str, int],
) -> None:
    next_retry = retry_count + 1
    will_retry = next_retry <= MAX_RETRIES

    updates: dict[str, Any] = {
        "retry_count": next_retry,
        "error_message": error_message[:2000],
    }
    if screenshot_url:
        updates["error_screenshot_url"] = screenshot_url

    if will_retry:
        next_time = datetime.now(timezone.utc) + timedelta(minutes=RETRY_BACKOFF_MINUTES)
        updates["status"] = "PENDING"
        updates["scheduled_at"] = next_time.isoformat()
        summary["retried"] += 1
    else:
        updates["status"] = "FAILED"
        summary["failed"] += 1

    db.update_scheduled_post(post_id, updates)
    notifier.notify_failed(
        channel_name=channel_name,
        publish_mode=publish_mode,
        error_message=error_message,
        retry_count=next_retry,
        will_retry=will_retry,
        screenshot_path=screenshot_path,
        screenshot_url=screenshot_url,
    )


def cleanup_old_media(
    db: Database,
    storage: R2Storage,
    max_age_hours: int = MEDIA_RETENTION_HOURS,
) -> int:
    """Delete S3/B2/R2 objects for jobs older than max_age_hours with no pending posts."""
    cutoff = datetime.now(timezone.utc) - timedelta(hours=max_age_hours)
    jobs = db.list_jobs(limit=200)
    pending_posts = db.list_scheduled_posts(status="PENDING", limit=200)
    protected_job_ids = {str(p["job_id"]) for p in pending_posts}

    cleaned_count = 0
    for job in jobs:
        job_id = str(job["id"])
        if job_id in protected_job_ids:
            continue

        raw_key = job.get("raw_video_r2_key")
        final_key = job.get("final_video_r2_key")
        if not raw_key and not final_key:
            continue

        created_raw = job.get("created_at")
        if not created_raw:
            continue
        try:
            created_dt = datetime.fromisoformat(str(created_raw).replace("Z", "+00:00"))
        except ValueError:
            continue

        if created_dt > cutoff:
            continue

        for key in (raw_key, final_key):
            if key:
                try:
                    storage.delete_object(key)
                except Exception as exc:
                    logger.warning("Cleanup failed for key %s: %s", key, exc)

        db.update_job(job_id, {"raw_video_r2_key": None, "final_video_r2_key": None})
        cleaned_count += 1

    if cleaned_count:
        logger.info("Cleaned up expired media for %d job(s) (> %dh)", cleaned_count, max_age_hours)
    return cleaned_count
