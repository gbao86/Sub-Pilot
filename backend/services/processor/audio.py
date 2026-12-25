"""FFmpeg audio extraction for lightweight Groq Whisper upload."""

import logging
from pathlib import Path
import subprocess
from typing import Optional

from backend.core.config import get_settings

logger = logging.getLogger(__name__)


class AudioExtractionError(RuntimeError):
    """Raised when FFmpeg fails to extract audio from a video file."""


def extract_audio(
    video_path: Path,
    output_audio_path: Optional[Path] = None,
    ffmpeg_path: Optional[str] = None,
) -> Path:
    """Extract 16kHz mono 32kbps MP3 audio from video (<1MB for fast Groq STT).

    Command:
        ffmpeg -y -i input.mp4 -vn -ac 1 -ar 16000 -b:a 32k audio.mp3
    """
    video_path = Path(video_path)
    if not video_path.exists():
        raise FileNotFoundError(f"Input video does not exist: {video_path}")

    if output_audio_path is None:
        output_audio_path = video_path.with_suffix(".mp3")
    else:
        output_audio_path = Path(output_audio_path)

    output_audio_path.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = ffmpeg_path or get_settings().ffmpeg_path

    cmd = [
        ffmpeg_bin,
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-b:a",
        "32k",
        str(output_audio_path),
    ]

    logger.info("Extracting audio: %s -> %s", video_path.name, output_audio_path.name)
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=False)
    except FileNotFoundError as exc:
        raise AudioExtractionError(
            f"FFmpeg binary '{ffmpeg_bin}' not found. Install FFmpeg or set FFMPEG_PATH."
        ) from exc

    if result.returncode != 0 or not output_audio_path.exists() or output_audio_path.stat().st_size == 0:
        raise AudioExtractionError(
            f"FFmpeg audio extraction failed (code={result.returncode}): {result.stderr.strip()}"
        )

    logger.info(
        "Audio extracted successfully: %s (%.1f KB)",
        output_audio_path.name,
        output_audio_path.stat().st_size / 1024,
    )
    return output_audio_path
