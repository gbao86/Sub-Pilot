"""Analytics endpoints: personal stats for every user + system-wide deep analytics for admins."""

from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException

from backend.core.auth import get_current_user
from backend.core.database import Database, get_db

router = APIRouter(prefix="/analytics", tags=["analytics"])

ANALYTICS_ELIGIBLE_PLANS = {"monthly_30d", "studio_90d", "pro", "lifetime", "admin"}


def _has_analytics_access(user: dict[str, Any]) -> bool:
    """Only Admin and Monthly/Quarterly (or higher) subscribers can view analytics."""
    if user.get("role") == "admin":
        return True
    plan = str(user.get("plan") or "").strip().lower()
    return plan in ANALYTICS_ELIGIBLE_PLANS


def _parse_iso_dt(value: Optional[str]) -> Optional[datetime]:
    if not value or not isinstance(value, str):
        return None
    try:
        raw = value.replace("Z", "+00:00")
        dt = datetime.fromisoformat(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _build_daily_series(
    jobs: list[dict[str, Any]],
    posts: list[dict[str, Any]],
    users: Optional[list[dict[str, Any]]] = None,
    days: int = 14,
) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    day_keys = [(now - timedelta(days=i)).strftime("%Y-%m-%d") for i in range(days - 1, -1, -1)]
    buckets: dict[str, dict[str, Any]] = {
        k: {
            "date": k,
            "label": k[5:],  # MM-DD
            "jobs": 0,
            "failed_jobs": 0,
            "published": 0,
            "new_users": 0,
        }
        for k in day_keys
    }

    for job in jobs:
        dt = _parse_iso_dt(job.get("created_at"))
        if not dt:
            continue
        k = dt.strftime("%Y-%m-%d")
        if k in buckets:
            buckets[k]["jobs"] += 1
            if job.get("status") == "FAILED":
                buckets[k]["failed_jobs"] += 1

    for post in posts:
        dt = _parse_iso_dt(post.get("published_at") or post.get("created_at") or post.get("scheduled_at"))
        if not dt:
            continue
        k = dt.strftime("%Y-%m-%d")
        if k in buckets and post.get("status") in ("PUBLISHED", "DRAFTED"):
            buckets[k]["published"] += 1

    if users:
        for u in users:
            dt = _parse_iso_dt(u.get("created_at"))
            if not dt:
                continue
            k = dt.strftime("%Y-%m-%d")
            if k in buckets:
                buckets[k]["new_users"] += 1

    return [buckets[k] for k in day_keys]


def _count_map(rows: list[dict[str, Any]], field: str, fallback: str = "unknown") -> list[dict[str, Any]]:
    counts = Counter(str(r.get(field) or fallback) for r in rows)
    return [{"key": k, "count": v} for k, v in counts.most_common()]


@router.get("/me")
def get_my_analytics(
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Basic personal analytics scoped strictly to the authenticated user (monthly+ plans)."""
    if not _has_analytics_access(current_user):
        raise HTTPException(
            status_code=403,
            detail=(
                "Tính năng Phân tích chỉ mở cho gói Pro Tháng (30 ngày) và Studio Quý (90 ngày). "
                "Vui lòng nâng cấp gói để sử dụng."
            ),
        )
    uid = current_user["id"]
    jobs = db.list_jobs(limit=500, user_id=uid)
    channels = db.list_channels(user_id=uid)
    posts = db.list_scheduled_posts(limit=500, user_id=uid)

    total_jobs = len(jobs)
    ready_jobs = sum(1 for j in jobs if j.get("status") == "READY")
    waiting_review = sum(1 for j in jobs if j.get("status") == "WAITING_REVIEW")
    failed_jobs = sum(1 for j in jobs if j.get("status") == "FAILED")
    in_progress = total_jobs - ready_jobs - waiting_review - failed_jobs
    completed_base = ready_jobs + waiting_review + failed_jobs
    success_rate = round(((ready_jobs + waiting_review) / completed_base) * 100, 1) if completed_base else 0.0

    published_posts = sum(1 for p in posts if p.get("status") in ("PUBLISHED", "DRAFTED"))
    pending_posts = sum(1 for p in posts if p.get("status") == "PENDING")
    failed_posts = sum(1 for p in posts if p.get("status") == "FAILED")

    recent_jobs = [
        {
            "id": str(j["id"]),
            "title": str(j.get("source_title") or j.get("source_url") or ""),
            "status": str(j.get("status") or "QUEUED"),
            "target_language": str(j.get("target_language") or "vi"),
            "provider_used": j.get("provider_used"),
            "created_at": j.get("created_at"),
        }
        for j in jobs[:6]
    ]

    return {
        "scope": "user",
        "summary": {
            "total_jobs": total_jobs,
            "ready_jobs": ready_jobs,
            "waiting_review": waiting_review,
            "in_progress": in_progress,
            "failed_jobs": failed_jobs,
            "success_rate_pct": success_rate,
            "total_channels": len(channels),
            "active_channels": sum(1 for c in channels if c.get("is_active", True)),
            "total_posts": len(posts),
            "published_posts": published_posts,
            "pending_posts": pending_posts,
            "failed_posts": failed_posts,
        },
        "daily_activity": _build_daily_series(jobs, posts, days=14),
        "jobs_by_status": _count_map(jobs, "status"),
        "jobs_by_language": _count_map(jobs, "target_language", fallback="vi"),
        "jobs_by_provider": _count_map([j for j in jobs if j.get("provider_used")], "provider_used"),
        "channels_by_mode": _count_map(channels, "publish_mode"),
        "recent_jobs": recent_jobs,
    }


@router.get("/admin")
def get_admin_analytics(
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """System-wide deep analytics restricted exclusively to Admin users."""
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin role required for system analytics")

    users = db.list_users(limit=500)
    jobs = db.list_jobs(limit=1000)
    channels = db.list_channels()
    posts = db.list_scheduled_posts(limit=1000)
    providers = db.list_providers()

    now = datetime.now(timezone.utc)
    cutoff_24h = now - timedelta(hours=24)
    cutoff_7d = now - timedelta(days=7)
    epoch_min = datetime.min.replace(tzinfo=timezone.utc)

    jobs_24h = sum(1 for j in jobs if (_parse_iso_dt(j.get("created_at")) or epoch_min) >= cutoff_24h)
    jobs_7d = sum(1 for j in jobs if (_parse_iso_dt(j.get("created_at")) or epoch_min) >= cutoff_7d)

    total_jobs = len(jobs)
    ready_jobs = sum(1 for j in jobs if j.get("status") == "READY")
    waiting_review = sum(1 for j in jobs if j.get("status") == "WAITING_REVIEW")
    failed_jobs = sum(1 for j in jobs if j.get("status") == "FAILED")
    completed_jobs = ready_jobs + waiting_review + failed_jobs
    job_success_rate = round(((ready_jobs + waiting_review) / completed_jobs) * 100, 1) if completed_jobs else 0.0

    published_posts = sum(1 for p in posts if p.get("status") in ("PUBLISHED", "DRAFTED"))
    pending_posts = sum(1 for p in posts if p.get("status") == "PENDING")
    failed_posts = sum(1 for p in posts if p.get("status") == "FAILED")
    finished_posts = published_posts + failed_posts
    publish_success_rate = round((published_posts / finished_posts) * 100, 1) if finished_posts else 0.0

    # Per-user activity rollups
    jobs_per_user = Counter(str(j.get("user_id") or "") for j in jobs)
    channels_per_user = Counter(str(c.get("user_id") or "") for c in channels)
    published_per_user = Counter(
        str(p.get("user_id") or "") for p in posts if p.get("status") in ("PUBLISHED", "DRAFTED")
    )

    users_breakdown = [
        {
            "id": str(u["id"]),
            "display_name": str(u.get("display_name") or u.get("email", "").split("@")[0]),
            "email": str(u.get("email") or ""),
            "role": str(u.get("role") or "user"),
            "created_at": u.get("created_at"),
            "job_count": jobs_per_user.get(str(u["id"]), 0),
            "channel_count": channels_per_user.get(str(u["id"]), 0),
            "published_count": published_per_user.get(str(u["id"]), 0),
        }
        for u in users
    ]

    # Error diagnostics (latest 10 failed jobs + 10 failed scheduled posts)
    recent_job_errors = [
        {
            "id": str(j["id"]),
            "source_url": str(j.get("source_url") or ""),
            "title": str(j.get("source_title") or j.get("source_url") or ""),
            "provider_used": j.get("provider_used"),
            "error_message": str(j.get("error_message") or "Unknown error")[:300],
            "updated_at": j.get("updated_at") or j.get("created_at"),
        }
        for j in jobs
        if j.get("status") == "FAILED"
    ][:10]

    recent_post_errors = [
        {
            "id": str(p["id"]),
            "publish_mode": str(p.get("publish_mode") or ""),
            "retry_count": int(p.get("retry_count") or 0),
            "error_message": str(p.get("error_message") or "Unknown error")[:300],
            "scheduled_at": p.get("scheduled_at"),
        }
        for p in posts
        if p.get("status") == "FAILED"
    ][:10]

    return {
        "scope": "admin",
        "overview": {
            "total_users": len(users),
            "admin_users": sum(1 for u in users if u.get("role") == "admin"),
            "total_jobs": total_jobs,
            "jobs_last_24h": jobs_24h,
            "jobs_last_7d": jobs_7d,
            "ready_jobs": ready_jobs,
            "waiting_review": waiting_review,
            "failed_jobs": failed_jobs,
            "job_success_rate_pct": job_success_rate,
            "total_channels": len(channels),
            "active_channels": sum(1 for c in channels if c.get("is_active", True)),
            "total_posts": len(posts),
            "pending_posts": pending_posts,
            "published_posts": published_posts,
            "failed_posts": failed_posts,
            "publish_success_rate_pct": publish_success_rate,
        },
        "daily_trend": _build_daily_series(jobs, posts, users=users, days=14),
        "users_breakdown": users_breakdown,
        "pipeline_stats": {
            "jobs_by_status": _count_map(jobs, "status"),
            "jobs_by_language": _count_map(jobs, "target_language", fallback="vi"),
            "jobs_by_hardsub": _count_map(jobs, "hardsub_mode", fallback="box_overlay"),
            "jobs_by_provider": _count_map([j for j in jobs if j.get("provider_used")], "provider_used"),
            "providers_config": providers,
        },
        "publishing_stats": {
            "channels_by_platform": _count_map(channels, "platform"),
            "channels_by_mode": _count_map(channels, "publish_mode"),
            "posts_by_status": _count_map(posts, "status"),
            "posts_by_mode": _count_map(posts, "publish_mode"),
        },
        "recent_errors": {
            "jobs": recent_job_errors,
            "posts": recent_post_errors,
        },
    }
