"""Pluggable background job stage dispatcher (keeps FastAPI decoupled from Modal/Docker)."""

import logging
from typing import Any, Callable, Optional

from fastapi import BackgroundTasks

logger = logging.getLogger(__name__)

JobDispatcherFn = Callable[[str, str], Any]
SchedulerDispatcherFn = Callable[[], Any]

_custom_dispatcher: Optional[JobDispatcherFn] = None
_custom_scheduler_dispatcher: Optional[SchedulerDispatcherFn] = None


def set_job_dispatcher(dispatcher: Optional[JobDispatcherFn]) -> None:
    """Register a runtime-specific async dispatcher (e.g., Modal `.spawn`)."""
    global _custom_dispatcher
    _custom_dispatcher = dispatcher


def set_scheduler_dispatcher(dispatcher: Optional[SchedulerDispatcherFn]) -> None:
    """Register a runtime-specific async scheduler dispatcher (e.g., Modal `.spawn`)."""
    global _custom_scheduler_dispatcher
    _custom_scheduler_dispatcher = dispatcher


def dispatch_scheduler_tick(background_tasks: Optional[BackgroundTasks] = None) -> str:
    """Trigger `process_due_posts()` on the active runtime worker."""
    from backend.services.publisher.scheduler import process_due_posts

    if _custom_scheduler_dispatcher is not None:
        logger.info("Dispatching scheduler tick via custom runtime dispatcher")
        _custom_scheduler_dispatcher()
        return "spawned"

    if background_tasks is not None:
        logger.info("Dispatching scheduler tick via FastAPI BackgroundTasks")
        background_tasks.add_task(process_due_posts)
        return "background"

    process_due_posts()
    return "inline"


def _safe_run_job_stage(job_id: str, stage: str) -> None:
    try:
        from backend.services.pipeline import execute_job_stage

        execute_job_stage(job_id, stage)
    except Exception as exc:
        logger.error("Background job %s stage '%s' ended with error: %s", job_id, stage, exc)


def dispatch_job_stage(
    job_id: str,
    stage: str,
    background_tasks: Optional[BackgroundTasks] = None,
) -> None:
    """Trigger a pipeline stage using the active runtime dispatcher or FastAPI BackgroundTasks."""
    if _custom_dispatcher is not None:
        logger.info("Dispatching job %s stage '%s' via custom runtime dispatcher", job_id, stage)
        _custom_dispatcher(job_id, stage)
        return

    if background_tasks is not None:
        logger.info("Dispatching job %s stage '%s' via FastAPI BackgroundTasks", job_id, stage)
        background_tasks.add_task(_safe_run_job_stage, job_id, stage)
        return

    from backend.services.pipeline import execute_job_stage

    logger.info("Running job %s stage '%s' inline", job_id, stage)
    execute_job_stage(job_id, stage)
