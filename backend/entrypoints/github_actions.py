"""GitHub Actions workflow_dispatch adapter for free 4-vCPU / 16GB RAM background workers."""

import logging
from typing import Any, Optional

import httpx

from backend.api.dispatcher import set_job_dispatcher, set_scheduler_dispatcher
from backend.core.config import get_settings
from backend.core.database import get_db

logger = logging.getLogger(__name__)

GITHUB_API_VERSION = "2022-11-28"
DISPATCH_TIMEOUT_SECONDS = 20.0


def _build_dispatch_url(repo: str, workflow: str) -> str:
    return f"https://api.github.com/repos/{repo}/actions/workflows/{workflow}/dispatches"


def _dispatch_workflow(inputs: dict[str, str], *, timeout: float = DISPATCH_TIMEOUT_SECONDS) -> None:
    cfg = get_settings()
    token = (cfg.github_actions_token or "").strip()
    repo = (cfg.github_actions_repo or "").strip()
    ref = (cfg.github_actions_ref or "main").strip()
    workflow = (cfg.github_actions_workflow or "worker.yml").strip()

    if not token or not repo:
        raise RuntimeError(
            "GitHub Actions worker is not configured (missing GITHUB_ACTIONS_TOKEN or GITHUB_ACTIONS_REPO)."
        )

    url = _build_dispatch_url(repo, workflow)
    headers = {
        "Accept": "application/vnd.github+json",
        "Authorization": f"Bearer {token}",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
    }
    payload: dict[str, Any] = {
        "ref": ref,
        "inputs": inputs,
    }

    resp = httpx.post(url, headers=headers, json=payload, timeout=timeout)
    if resp.status_code < 200 or resp.status_code >= 300:
        detail = (resp.text or "").strip()[:300]
        raise RuntimeError(
            f"GitHub Actions dispatch failed (HTTP {resp.status_code}): {detail or 'unknown error'}"
        )


def _mark_job_failed(job_id: str, error_message: str, stage: Optional[str] = None) -> None:
    try:
        db = get_db()
        if stage == "preview_voiceover":
            job = db.get_job(str(job_id)) or {}
            cur_style = dict(job.get("subtitle_style") or {})
            if cur_style.get("voiceover_preview_request_mode") == "single_cue":
                cur_style["voiceover_sample_status"] = "FAILED"
                cur_style["voiceover_sample_error"] = error_message[:500]
            else:
                cur_style["voiceover_preview_status"] = "FAILED"
                cur_style["voiceover_preview_error"] = error_message[:500]
            db.update_job(str(job_id), {"subtitle_style": cur_style})
            return
        db.update_job(
            str(job_id),
            {
                "status": "FAILED",
                "error_message": error_message[:500],
            },
        )
    except Exception as db_exc:
        logger.warning("Failed to mark job %s as FAILED after dispatch error: %s", job_id, db_exc)


def dispatch_job_to_github_actions(job_id: str, stage: str) -> None:
    """Trigger `.github/workflows/worker.yml` to run a video pipeline stage."""
    logger.info("Dispatching job %s stage '%s' to GitHub Actions", job_id, stage)
    try:
        _dispatch_workflow(
            {
                "action": "job",
                "job_id": str(job_id),
                "stage": str(stage),
            }
        )
    except Exception as exc:
        logger.error("Job %s stage '%s' dispatch failed: %s", job_id, stage, exc)
        user_msg = "Hệ thống xử lý đang tạm gián đoạn. Vui lòng thử lại sau ít phút."
        _mark_job_failed(job_id, user_msg, stage=stage)
        raise RuntimeError(user_msg) from exc


def dispatch_scheduler_to_github_actions() -> None:
    """Trigger `.github/workflows/worker.yml` to run due scheduled posts."""
    logger.info("Dispatching scheduler tick to GitHub Actions")
    _dispatch_workflow(
        {
            "action": "scheduler",
            "job_id": "",
            "stage": "ingest_and_translate",
        }
    )


def register_github_actions_dispatcher_if_configured() -> bool:
    """Auto-register GitHub Actions dispatchers when token & repo env vars are set."""
    cfg = get_settings()
    token: Optional[str] = (cfg.github_actions_token or "").strip() or None
    repo: Optional[str] = (cfg.github_actions_repo or "").strip() or None
    if not token or not repo:
        return False

    set_job_dispatcher(dispatch_job_to_github_actions)
    set_scheduler_dispatcher(dispatch_scheduler_to_github_actions)
    logger.info(
        "Registered GitHub Actions dispatcher for %s (ref=%s, workflow=%s)",
        repo,
        cfg.github_actions_ref or "main",
        cfg.github_actions_workflow or "worker.yml",
    )
    return True
