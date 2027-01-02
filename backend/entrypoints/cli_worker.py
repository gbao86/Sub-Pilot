"""CLI worker entrypoint for GitHub Actions, local runs, or external cron/container runners.

Usage:
    python -m backend.entrypoints.cli_worker job --job-id <uuid> --stage ingest_and_translate
    python -m backend.entrypoints.cli_worker job --job-id <uuid> --stage render_final
    python -m backend.entrypoints.cli_worker scheduler
"""

import argparse
import logging
import sys
from typing import Optional

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Sub-Pilot CLI worker")
    subparsers = parser.add_subparsers(dest="command", required=True)

    job_parser = subparsers.add_parser("job", help="Run a single video pipeline stage")
    job_parser.add_argument("--job-id", required=True, help="Supabase job UUID")
    job_parser.add_argument(
        "--stage",
        required=True,
        choices=("ingest_and_translate", "render_final", "preview_voiceover"),
        help="Pipeline stage to execute",
    )

    subparsers.add_parser("scheduler", help="Process all due scheduled posts")
    return parser


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    if args.command == "job":
        from backend.services.pipeline import execute_job_stage

        logger.info("Starting job %s stage '%s'", args.job_id, args.stage)
        execute_job_stage(args.job_id, args.stage)
        logger.info("Completed job %s stage '%s'", args.job_id, args.stage)
        return 0

    if args.command == "scheduler":
        from backend.services.publisher.scheduler import process_due_posts

        logger.info("Starting scheduled publisher tick")
        result = process_due_posts()
        logger.info("Completed scheduled publisher tick: %s", result)
        return 0

    parser.error(f"Unknown command: {args.command}")
    return 2


if __name__ == "__main__":
    sys.exit(main())
