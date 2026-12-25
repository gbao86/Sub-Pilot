"""[FUTURE MIGRATION] Standalone VPS/Docker entrypoint running FastAPI + 5-minute scheduler."""

import logging
import threading
import time

import uvicorn

from backend.services.publisher.scheduler import process_due_posts

logger = logging.getLogger(__name__)


def _scheduler_loop(interval_seconds: int = 300) -> None:
    while True:
        try:
            process_due_posts()
        except Exception as exc:
            logger.exception("Scheduler tick error: %s", exc)
        time.sleep(interval_seconds)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    scheduler_thread = threading.Thread(target=_scheduler_loop, args=(300,), daemon=True)
    scheduler_thread.start()
    uvicorn.run("backend.api.main:app", host="0.0.0.0", port=8000)


if __name__ == "__main__":
    main()
