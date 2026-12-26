"""Universal video downloader provider via yt-dlp (YouTube, Facebook, Instagram, X, TikTok, Douyin)."""

import logging
from pathlib import Path
from typing import Any, Optional

from backend.core.config import get_settings
from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo

logger = logging.getLogger(__name__)


class YtDlpDownloader(BaseDownloader):
    """Downloads HD watermark-free MP4 videos from YouTube, Facebook, Instagram, X, TikTok, Douyin, etc.

    Supports both metadata extraction (`extract`) and native DASH/HLS download + FFmpeg merge (`download_to`).
    """

    name = "ytdlp"
    cooldown_seconds = 1.0

    def __init__(self, cooldown_seconds: Optional[float] = None, timeout: float = 60.0) -> None:
        super().__init__(cooldown_seconds=cooldown_seconds)
        self.timeout = timeout

    def _base_ydl_opts(self) -> dict[str, Any]:
        ffmpeg_path = get_settings().ffmpeg_path
        opts: dict[str, Any] = {
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "socket_timeout": int(self.timeout),
            "format": "bestvideo[ext=mp4][height<=1920]+bestaudio[ext=m4a]/best[ext=mp4]/best",
            "merge_output_format": "mp4",
            "http_headers": {
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) "
                    "Chrome/124.0.0.0 Safari/537.36"
                )
            },
        }
        if ffmpeg_path and ffmpeg_path != "ffmpeg":
            opts["ffmpeg_location"] = str(Path(ffmpeg_path).parent)
        return opts

    def extract(self, url: str) -> VideoInfo:
        """Extract direct MP4 stream metadata without downloading."""
        self._enforce_cooldown()
        try:
            import yt_dlp
        except ImportError as exc:
            raise DownloaderError("yt-dlp is not installed") from exc

        opts = self._base_ydl_opts()
        opts["skip_download"] = True

        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=False)
        except Exception as exc:
            raise DownloaderError(f"yt-dlp metadata extraction failed: {exc}") from exc

        if not isinstance(info, dict):
            raise DownloaderError("yt-dlp returned empty metadata")

        direct_url = info.get("url")
        if not direct_url:
            formats = info.get("formats") or []
            mp4_formats = [f for f in formats if f.get("ext") == "mp4" and f.get("url")]
            if mp4_formats:
                direct_url = mp4_formats[-1]["url"]
            elif formats and formats[-1].get("url"):
                direct_url = formats[-1]["url"]

        if not isinstance(direct_url, str) or not direct_url.startswith("http"):
            raise DownloaderError("yt-dlp did not expose a direct video URL (use download_to)")

        return VideoInfo(
            video_url=direct_url,
            title=str(info.get("title") or info.get("description") or "").strip()[:300],
            provider=self.name,
            cover_url=info.get("thumbnail"),
            duration=float(info["duration"]) if info.get("duration") is not None else None,
            width=int(info["width"]) if info.get("width") else None,
            height=int(info["height"]) if info.get("height") else None,
        )

    def download_to(self, url: str, output_path: Path) -> VideoInfo:
        """Download and merge best HD MP4 directly to `output_path` (handles YouTube DASH & X HLS)."""
        self._enforce_cooldown()
        try:
            import yt_dlp
        except ImportError as exc:
            raise DownloaderError("yt-dlp is not installed") from exc

        output_path = Path(output_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        out_template = str(output_path.with_suffix("")) + ".%(ext)s"

        opts = self._base_ydl_opts()
        opts["outtmpl"] = out_template

        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                info = ydl.extract_info(url, download=True)
        except Exception as exc:
            raise DownloaderError(f"yt-dlp download failed: {exc}") from exc

        # Locate resulting file (usually .mp4 after merge_output_format)
        final_file: Optional[Path] = None
        if output_path.exists() and output_path.stat().st_size > 0:
            final_file = output_path
        else:
            candidates = sorted(
                output_path.parent.glob(f"{output_path.stem}.*"),
                key=lambda p: p.stat().st_size,
                reverse=True,
            )
            for cand in candidates:
                if cand.is_file() and cand.stat().st_size > 0:
                    final_file = cand
                    break

        if not final_file:
            raise DownloaderError("yt-dlp finished but output media file was not found")

        if final_file != output_path:
            final_file.replace(output_path)

        info_dict = info if isinstance(info, dict) else {}
        return VideoInfo(
            video_url=str(info_dict.get("webpage_url") or url),
            title=str(info_dict.get("title") or info_dict.get("description") or "").strip()[:300],
            provider=self.name,
            cover_url=info_dict.get("thumbnail"),
            duration=float(info_dict["duration"]) if info_dict.get("duration") is not None else None,
            width=int(info_dict["width"]) if info_dict.get("width") else None,
            height=int(info_dict["height"]) if info_dict.get("height") else None,
        )
