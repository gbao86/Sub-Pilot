"""Abstract base class and models for multi-platform video publishers (NO Modal imports)."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal, Optional

PublishOutcomeStatus = Literal["PUBLISHED", "DRAFTED"]


class PublishError(RuntimeError):
    """Raised when a platform publisher fails to publish or upload a video."""

    def __init__(self, message: str, screenshot_path: Optional[Path] = None) -> None:
        super().__init__(message)
        self.screenshot_path = screenshot_path


@dataclass
class PublishContext:
    """Normalized execution context passed to every BasePublisher."""

    post_id: str
    job_id: str
    channel_id: str
    channel_name: str
    publish_mode: str
    caption: str
    video_url: str  # Presigned S3/B2/R2 URL for API-based publishers
    credentials: dict[str, Any] | list[Any]  # Decrypted OAuth tokens or cookies
    local_video_path: Optional[Path] = None  # Downloaded final.mp4 for Playwright mode
    proxy_url: Optional[str] = None
    work_dir: Optional[Path] = None


@dataclass
class PublishResult:
    """Normalized result returned by a BasePublisher."""

    status: PublishOutcomeStatus
    platform_post_id: Optional[str] = None
    message: str = ""
    updated_credentials: Optional[dict[str, Any] | list[Any]] = None
    extra: dict[str, Any] = field(default_factory=dict)


class BasePublisher(ABC):
    """Adapter interface for all multi-platform publishers."""

    mode: str = "base"

    @abstractmethod
    def publish(self, ctx: PublishContext) -> PublishResult:
        """Publish or draft a video to the target platform."""
        raise NotImplementedError
