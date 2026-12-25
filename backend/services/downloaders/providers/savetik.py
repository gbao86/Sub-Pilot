"""Fallback 2 Douyin/TikTok downloader provider: SaveTik AJAX endpoint."""

import logging
from typing import Optional

from bs4 import BeautifulSoup
import httpx

from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo

logger = logging.getLogger(__name__)

SAVETIK_API_URL = "https://savetik.co/api/ajaxSearch"


class SavetikDownloader(BaseDownloader):
    """Extracts watermark-free Douyin/TikTok video via SaveTik AJAX API."""

    name = "savetik"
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
            "Referer": "https://savetik.co/",
            "Origin": "https://savetik.co",
            "X-Requested-With": "XMLHttpRequest",
            "Accept": "application/json, text/javascript, */*; q=0.01",
        }

        try:
            with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
                resp = client.post(
                    SAVETIK_API_URL,
                    data={"q": url, "lang": "en"},
                    headers=headers,
                )
                resp.raise_for_status()
                payload = resp.json()
        except Exception as exc:
            raise DownloaderError(f"SaveTik request failed: {exc}") from exc

        html = payload.get("data")
        if payload.get("status") != "ok" or not isinstance(html, str):
            raise DownloaderError(f"SaveTik returned invalid response: {payload.get('mess') or payload.get('status')}")

        soup = BeautifulSoup(html, "html.parser")
        title_el = soup.select_one("h3, .tik-left .content h3, .title")
        title = title_el.get_text(" ", strip=True) if title_el else ""

        hd_links: list[str] = []
        mp4_links: list[str] = []
        audio_url: Optional[str] = None

        for a_tag in soup.find_all("a", href=True):
            href = str(a_tag["href"]).strip()
            if not href.startswith("http"):
                continue
            label = a_tag.get_text(" ", strip=True).lower()
            if "mp3" in label or "audio" in label:
                if not audio_url:
                    audio_url = href
            elif "hd" in label:
                hd_links.append(href)
            elif "mp4" in label or "download" in label:
                mp4_links.append(href)

        video_url = (hd_links or mp4_links or [None])[0]
        if not video_url:
            raise DownloaderError("SaveTik HTML did not contain a downloadable MP4 link")

        return VideoInfo(
            video_url=video_url,
            audio_url=audio_url,
            title=title,
            provider=self.name,
        )
