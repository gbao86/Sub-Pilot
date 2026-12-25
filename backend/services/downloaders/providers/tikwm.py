"""Fallback 1 Douyin/TikTok downloader provider: TikWM JSON API."""

import logging
from typing import Optional

import httpx

from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo

logger = logging.getLogger(__name__)

TIKWM_API_URL = "https://www.tikwm.com/api/"


class TikwmDownloader(BaseDownloader):
    """Extracts watermark-free HD Douyin/TikTok video via TikWM JSON API."""

    name = "tikwm"
    cooldown_seconds = 20.0

    def __init__(self, cooldown_seconds: Optional[float] = None, timeout: float = 25.0) -> None:
        super().__init__(cooldown_seconds=cooldown_seconds)
        self.timeout = timeout

    def extract(self, url: str) -> VideoInfo:
        self._enforce_cooldown()

        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            "Accept": "application/json",
            "Referer": "https://www.tikwm.com/",
        }

        try:
            with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
                resp = client.post(
                    TIKWM_API_URL,
                    data={"url": url, "hd": 1},
                    headers=headers,
                )
                resp.raise_for_status()
                payload = resp.json()
        except Exception as exc:
            raise DownloaderError(f"TikWM request failed: {exc}") from exc

        if payload.get("code") != 0 or not isinstance(payload.get("data"), dict):
            msg = payload.get("msg") or "Unknown TikWM API error"
            raise DownloaderError(f"TikWM API returned error: {msg}")

        data = payload["data"]
        video_url = data.get("hdplay") or data.get("play")
        if not video_url:
            raise DownloaderError("TikWM response missing hdplay/play URL")

        # TikWM sometimes returns relative paths starting with "/"
        if isinstance(video_url, str) and video_url.startswith("/"):
            video_url = f"https://www.tikwm.com{video_url}"

        audio_url = data.get("music")
        if isinstance(audio_url, str) and audio_url.startswith("/"):
            audio_url = f"https://www.tikwm.com{audio_url}"

        cover_url = data.get("cover") or data.get("origin_cover")
        if isinstance(cover_url, str) and cover_url.startswith("/"):
            cover_url = f"https://www.tikwm.com{cover_url}"

        return VideoInfo(
            video_url=video_url,
            audio_url=audio_url,
            title=str(data.get("title") or "").strip(),
            provider=self.name,
            cover_url=cover_url,
            duration=float(data["duration"]) if data.get("duration") is not None else None,
        )
