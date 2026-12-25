"""[ACTIVE TRIAL] Thin Modal.com deployment wrapper.

NOTE: This is the ONLY file in the entire repository permitted to import `modal`.
All business logic lives in `backend/services/`, `backend/core/`, and `backend/api/`.

Deploy command (from repo root):
    modal deploy backend/entrypoints/modal_app.py
"""

import modal

app = modal.App("douyin-auto-publisher")

# Single reusable container image with FFmpeg, Vietnamese fonts, and Playwright
worker_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "fontconfig", "libnss3", "libatk1.0-0", "libgbm1")
    .pip_install_from_requirements("backend/requirements.txt")
    .run_commands("playwright install chromium && playwright install-deps chromium")
    .add_local_dir("backend/services/processor/presets/fonts", "/usr/share/fonts/custom")
    .run_commands("fc-cache -f -v")
    .add_local_python_source("backend")
)

secrets = [modal.Secret.from_name("douyin-publisher-secrets")]


@app.function(image=worker_image, secrets=secrets)
@modal.asgi_app()
def fastapi_app():
    from backend.api.dispatcher import set_job_dispatcher
    from backend.api.main import app as api

    # Route async job stages from FastAPI directly to Modal worker containers
    set_job_dispatcher(lambda job_id, stage: run_video_pipeline_job.spawn(job_id, stage))
    return api


@app.function(image=worker_image, secrets=secrets, cpu=2.0, memory=4096, timeout=600)
def run_video_pipeline_job(job_id: str, stage: str):
    """Execute 'ingest_and_translate' or 'render_final' in a 2-CPU / 4GB container."""
    from backend.services.pipeline import execute_job_stage

    return execute_job_stage(job_id, stage)


@app.function(
    image=worker_image,
    secrets=secrets,
    cpu=2.0,
    memory=4096,
    timeout=600,
    schedule=modal.Period(minutes=5),
)
def run_scheduler_tick():
    """Poll due scheduled_posts every 5 minutes."""
    from backend.services.publisher.scheduler import process_due_posts

    return process_due_posts()
