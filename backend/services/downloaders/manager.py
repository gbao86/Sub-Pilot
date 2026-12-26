"""Downloader manager: URL sanitizer, provider priority chain, and quality gate."""

import json
import logging
from pathlib import Path
import re
import subprocess
from typing import Iterable, Literal, Optional
from urllib.parse import urlparse

import httpx

from backend.core.config import get_settings
from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo
from backend.services.downloaders.providers.savetik import SavetikDownloader
from backend.services.downloaders.providers.tikwm import TikwmDownloader
from backend.services.downloaders.providers.ytdlp import YtDlpDownloader
from backend.services.downloaders.providers.zsangtao import ZsangtaoDownloader

logger = logging.getLogger(__name__)

SourcePlatform = Literal["auto", "douyin", "tiktok", "youtube", "facebook", "instagram", "x"]
DOUYIN_TIKTOK_PLATFORMS = {"douyin", "tiktok"}
YTDLP_FIRST_PLATFORMS = {"youtube", "facebook", "instagram", "x"}

URL_REGEX = re.compile(r"https?://[^\s]+")
TRAILING_PUNCTUATION = "\"')]}.,!?;:。，！？》】"


def detect_source_platform(url: str) -> SourcePlatform:
    """Detect source platform from a sanitized URL's hostname."""
    host = (urlparse(url).hostname or "").lower()
    if any(d in host for d in ("douyin.com", "iesdouyin.com")):
        return "douyin"
    if "tiktok.com" in host:
        return "tiktok"
    if any(d in host for d in ("youtube.com", "youtu.be")):
        return "youtube"
    if any(d in host for d in ("facebook.com", "fb.watch", "fb.com")):
        return "facebook"
    if any(d in host for d in ("instagram.com", "instagr.am")):
        return "instagram"
    if any(d in host for d in ("x.com", "twitter.com", "t.co")):
        return "x"
    return "auto"


def sanitize_url(raw_text: str) -> str:
    """Extract the first clean HTTP(S) URL from raw Douyin share text."""
    if not raw_text or not raw_text.strip():
        raise ValueError("Input URL text is empty")

    match = URL_REGEX.search(raw_text)
    if not match:
        raise ValueError(f"No valid http(s) URL found in input: {raw_text!r}")

    cleaned = match.group(0).rstrip(TRAILING_PUNCTUATION)
    if not cleaned:
        raise ValueError(f"Sanitized URL is empty from input: {raw_text!r}")
    return cleaned


def probe_video_resolution(video_path: Path, ffprobe_path: Optional[str] = None) -> tuple[int, int]:
    """Return (width, height) of the primary video stream using ffprobe."""
    ffprobe = ffprobe_path or get_settings().ffprobe_path
    cmd = [
        ffprobe,
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height",
        "-of",
        "json",
        str(video_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, check=True)
    data = json.loads(result.stdout or "{}")
    streams = data.get("streams") or []
    if not streams:
        raise DownloaderError(f"No video stream found in {video_path}")
    width = int(streams[0].get("width") or 0)
    height = int(streams[0].get("height") or 0)
    return width, height


class DownloaderManager:
    """Manages ordered downloader providers with automatic fallback and quality gate."""

    def __init__(self, providers: Optional[Iterable[BaseDownloader]] = None) -> None:
        if providers is None:
            self.providers: list[BaseDownloader] = [
                ZsangtaoDownloader(),
                TikwmDownloader(),
                SavetikDownloader(),
                YtDlpDownloader(),
            ]
        else:
            self.providers = list(providers)

    @classmethod
    def from_provider_configs(cls, configs: list[dict]) -> "DownloaderManager":
        """Build manager from DB-style provider rows: [{name, priority, is_active, cooldown_seconds}]."""
        registry: dict[str, type[BaseDownloader]] = {
            "zsangtao": ZsangtaoDownloader,
            "tikwm": TikwmDownloader,
            "savetik": SavetikDownloader,
            "ytdlp": YtDlpDownloader,
        }
        active_configs = sorted(
            (c for c in configs if c.get("is_active", True) and c.get("name") in registry),
            key=lambda c: int(c.get("priority", 99)),
        )
        instances = [
            registry[c["name"]](cooldown_seconds=c.get("cooldown_seconds"))
            for c in active_configs
        ]
        # Always keep YtDlpDownloader available for YouTube/Facebook/Instagram/X & final fallback
        if not any(isinstance(p, YtDlpDownloader) for p in instances):
            instances.append(YtDlpDownloader())
        return cls(providers=instances)

    def _select_providers_for_platform(
        self, clean_url: str, source_platform: SourcePlatform = "auto"
    ) -> list[BaseDownloader]:
        """Route providers based on explicit or auto-detected source platform."""
        resolved = detect_source_platform(clean_url) if source_platform == "auto" else source_platform
        if resolved in YTDLP_FIRST_PLATFORMS:
            ytdlp_providers = [p for p in self.providers if isinstance(p, YtDlpDownloader)]
            if ytdlp_providers:
                return ytdlp_providers
            return [YtDlpDownloader()]
        return list(self.providers)

    def extract(self, raw_url: str, source_platform: SourcePlatform = "auto") -> VideoInfo:
        """Sanitize URL and extract VideoInfo using the first succeeding provider."""
        clean_url = sanitize_url(raw_url)
        errors: list[str] = []

        for provider in self._select_providers_for_platform(clean_url, source_platform):
            try:
                logger.info("Extracting video with provider '%s' for URL: %s", provider.name, clean_url)
                info = provider.extract(clean_url)
                info.provider = provider.name
                return info
            except Exception as exc:
                logger.warning("Provider '%s' failed: %s", provider.name, exc)
                errors.append(f"{provider.name}: {exc}")

        raise DownloaderError(f"All downloader providers failed for {clean_url}: {'; '.join(errors)}")

    def download_video(
        self,
        raw_url: str,
        output_path: Path,
        min_height: int = 720,
        timeout: float = 120.0,
        source_platform: SourcePlatform = "auto",
    ) -> tuple[Path, VideoInfo]:
        """Download watermark-free video with platform-aware provider routing & quality gate."""
        clean_url = sanitize_url(raw_url)
        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)

        errors: list[str] = []
        best_fallback: Optional[tuple[Path, VideoInfo, int]] = None
        selected_providers = self._select_providers_for_platform(clean_url, source_platform)

        for provider in selected_providers:
            try:
                logger.info(
                    "Trying provider '%s' (platform=%s) for download...",
                    provider.name,
                    source_platform,
                )
                candidate_path = output_path.with_name(f"{output_path.stem}.{provider.name}{output_path.suffix}")

                if isinstance(provider, YtDlpDownloader):
                    info = provider.download_to(clean_url, candidate_path)
                    info.provider = provider.name
                else:
                    info = provider.extract(clean_url)
                    info.provider = provider.name
                    self._stream_to_file(info.video_url, candidate_path, timeout=timeout)

                # Quality Gate via ffprobe (non-fatal if ffprobe is unavailable locally)
                try:
                    width, height = probe_video_resolution(candidate_path)
                    info.width = width
                    info.height = height
                    logger.info(
                        "Downloaded via '%s': %dx%d (%s)",
                        provider.name,
                        width,
                        height,
                        candidate_path.name,
                    )
                    if max(width, height) >= min_height:
                        candidate_path.replace(output_path)
                        if best_fallback and best_fallback[0].exists() and best_fallback[0] != output_path:
                            best_fallback[0].unlink(missing_ok=True)
                        return output_path, info

                    logger.warning(
                        "Quality gate warning: provider '%s' returned %dx%d (< %dp). Trying next fallback...",
                        provider.name,
                        width,
                        height,
                        min_height,
                    )
                    if best_fallback is None or height > best_fallback[2]:
                        if best_fallback and best_fallback[0].exists():
                            best_fallback[0].unlink(missing_ok=True)
                        best_fallback = (candidate_path, info, height)
                    else:
                        candidate_path.unlink(missing_ok=True)
                except FileNotFoundError:
                    logger.warning("ffprobe not found in PATH; skipping quality gate check.")
                    candidate_path.replace(output_path)
                    return output_path, info
            except Exception as exc:
                logger.warning("Provider '%s' download failed: %s", provider.name, exc)
                errors.append(f"{provider.name}: {exc}")
                continue

        if best_fallback is not None:
            fallback_path, fallback_info, height = best_fallback
            logger.warning(
                "No provider met >=%dp gate; using best available (%dp from '%s').",
                min_height,
                height,
                fallback_info.provider,
            )
            fallback_path.replace(output_path)
            return output_path, fallback_info

        raise DownloaderError(f"All providers failed to download {clean_url}: {'; '.join(errors)}")

    @staticmethod
    def _stream_to_file(media_url: str, dest: Path, timeout: float = 120.0) -> None:
        referer = "https://zsangtao.com/douyin/" if "zsangtao.com" in media_url else "https://www.douyin.com/"
        headers = {
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            "Referer": referer,
        }
        with httpx.Client(timeout=timeout, follow_redirects=True) as client:
            with client.stream("GET", media_url, headers=headers) as resp:
                resp.raise_for_status()
                ctype = (resp.headers.get("content-type") or "").lower()
                if "text/html" in ctype or "application/json" in ctype:
                    raise DownloaderError(f"Expected MP4 media stream, got {ctype} from {media_url}")
                with dest.open("wb") as fp:
                    for chunk in resp.iter_bytes(chunk_size=65536):
                        if chunk:
                            fp.write(chunk)

        if dest.stat().st_size == 0:
            dest.unlink(missing_ok=True)
            raise DownloaderError(f"Downloaded file is empty from {media_url}")
