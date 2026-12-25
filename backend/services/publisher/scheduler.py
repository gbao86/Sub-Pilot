"""Scheduled post poller (stub ready for Milestone 4 platform publishers)."""

import logging

logger = logging.getLogger(__name__)


def process_due_posts() -> int:
    """Poll due PENDING scheduled_posts and dispatch to platform publishers.

    Full Facebook Reels & TikTok Dual-Mode publisher execution is implemented in Milestone 4.
    """
    logger.info("Scheduler tick invoked (Milestone 4 publishers not yet enabled).")
    return 0
