"""Abstract base class and data models for Douyin video downloaders."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
import logging
import threading
import time
from typing import Optional

logger = logging.getLogger(__name__)


class DownloaderError(RuntimeError):
    """Raised when a downloader provider fails to extract or download a video."""


@dataclass
class VideoInfo:
    """Normalized metadata returned by any downloader provider."""

    video_url: str  # Direct HD MP4 URL (no watermark)
    audio_url: Optional[str] = None  # Direct MP3 URL if available
    title: str = ""  # Original Chinese caption (context for Gemini)
    provider: str = ""  # Provider name
    cover_url: Optional[str] = None
    duration: Optional[float] = None
    width: Optional[int] = None
    height: Optional[int] = None


class BaseDownloader(ABC):
    """Adapter interface for all pluggable Douyin downloader providers."""

    name: str = "base"
    cooldown_seconds: float = 0.0

    def __init__(self, cooldown_seconds: Optional[float] = None) -> None:
        if cooldown_seconds is not None:
            self.cooldown_seconds = float(cooldown_seconds)
        self._lock = threading.Lock()
        self._last_request_ts: float = 0.0

    def _enforce_cooldown(self) -> None:
        """Sleep if needed to respect provider rate limits."""
        if self.cooldown_seconds <= 0:
            return
        with self._lock:
            now = time.monotonic()
            elapsed = now - self._last_request_ts
            if self._last_request_ts > 0 and elapsed < self.cooldown_seconds:
                wait_for = self.cooldown_seconds - elapsed
                logger.info("[%s] Cooldown active: waiting %.2fs", self.name, wait_for)
                time.sleep(wait_for)
            self._last_request_ts = time.monotonic()

    @abstractmethod
    def extract(self, url: str) -> VideoInfo:
        """Extract watermark-free HD video info from a sanitized Douyin URL."""
        raise NotImplementedError
