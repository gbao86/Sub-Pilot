"""High-quality FFmpeg subtitle burning & hardsub overlay renderer (CRF 18, BT.709)."""

from dataclasses import dataclass
import json
import logging
from pathlib import Path
import subprocess
from typing import Literal, Optional

from backend.core.config import get_settings

logger = logging.getLogger(__name__)

HardsubMode = Literal["box_overlay", "blur", "clean"]


class RenderError(RuntimeError):
    """Raised when FFmpeg fails to render the final video."""


@dataclass
class VideoProbeInfo:
    """Technical metadata inspected via ffprobe."""

    width: int
    height: int
    fps: float
    audio_codec: Optional[str]


def probe_video(video_path: Path, ffprobe_path: Optional[str] = None) -> VideoProbeInfo:
    """Inspect video dimensions, frame rate, and audio codec via ffprobe."""
    ffprobe_bin = ffprobe_path or get_settings().ffprobe_path
    cmd = [
        ffprobe_bin,
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height,r_frame_rate",
        "-of",
        "json",
        str(video_path),
    ]
    try:
        res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    except FileNotFoundError as exc:
        raise RenderError(
            f"ffprobe binary '{ffprobe_bin}' not found. Install FFmpeg or set FFPROBE_PATH."
        ) from exc
    except subprocess.CalledProcessError as exc:
        raise RenderError(f"ffprobe failed: {exc.stderr.strip()}") from exc

    data = json.loads(res.stdout or "{}")
    streams = data.get("streams") or []

    width = 0
    height = 0
    fps = 30.0
    audio_codec: Optional[str] = None

    for stream in streams:
        ctype = stream.get("codec_type")
        if ctype == "video" and width == 0:
            width = int(stream.get("width") or 0)
            height = int(stream.get("height") or 0)
            rate = str(stream.get("r_frame_rate") or "30/1")
            if "/" in rate:
                num, den = rate.split("/", 1)
                if float(den) > 0:
                    fps = float(num) / float(den)
            else:
                fps = float(rate)
        elif ctype == "audio" and audio_codec is None:
            audio_codec = str(stream.get("codec_name") or "").lower()

    return VideoProbeInfo(width=width, height=height, fps=fps, audio_codec=audio_codec)


def escape_ffmpeg_filter_path(path: Path) -> str:
    """Escape a filesystem path for FFmpeg libass filter arguments (Windows & POSIX safe)."""
    posix = path.resolve().as_posix()
    # Escape drive colon (e.g., D:/... -> D\:/...) and special filter chars
    escaped = posix.replace("\\", "/").replace(":", r"\:").replace("'", r"\'")
    return escaped


def build_ffmpeg_render_command(
    input_video: Path,
    ass_path: Path,
    output_video: Path,
    hardsub_mode: HardsubMode = "box_overlay",
    probe: Optional[VideoProbeInfo] = None,
    fonts_dir: Optional[Path] = None,
    ffmpeg_path: Optional[str] = None,
    blur_y_pct: Optional[float] = None,
    voiceover_path: Optional[Path] = None,
    original_audio_volume: float = 0.18,
    voiceover_volume: float = 1.0,
) -> list[str]:
    """Construct the exact high-retention FFmpeg command (CRF 18, BT.709, preserve FPS & AAC)."""
    ffmpeg_bin = ffmpeg_path or get_settings().ffmpeg_path
    escaped_ass = escape_ffmpeg_filter_path(ass_path)

    ass_filter = f"ass='{escaped_ass}'"
    if fonts_dir and fonts_dir.exists():
        resolved_fonts_dir: Optional[Path] = None
        if any(fonts_dir.glob("*.ttf")) or any(fonts_dir.glob("*.otf")):
            resolved_fonts_dir = fonts_dir
        else:
            for ext in ("*.ttf", "*.otf"):
                first = next(iter(sorted(fonts_dir.rglob(ext))), None)
                if first is not None:
                    resolved_fonts_dir = first.parent
                    break
        if resolved_fonts_dir is not None:
            escaped_fonts = escape_ffmpeg_filter_path(resolved_fonts_dir)
            ass_filter = f"ass='{escaped_ass}':fontsdir='{escaped_fonts}'"

    cmd: list[str] = [ffmpeg_bin, "-y", "-i", str(input_video)]
    use_shortest = False

    if voiceover_path is not None:
        cmd.extend(["-i", str(voiceover_path)])
        if hardsub_mode == "blur":
            center_ratio = max(0.07, min(0.93, (blur_y_pct if blur_y_pct is not None else 81.0) / 100.0))
            band_top = max(0.0, min(0.86, center_ratio - 0.07))
            video_graph = (
                f"[0:v]split[base][blursrc];"
                f"[blursrc]crop=iw:ih*0.14:0:ih*{band_top:.4f},boxblur=16:2[blurred];"
                f"[base][blurred]overlay=0:H*{band_top:.4f},{ass_filter}[vout]"
            )
        else:
            video_graph = f"[0:v]{ass_filter}[vout]"

        orig_vol = max(0.0, min(1.0, float(original_audio_volume)))
        vo_vol = max(0.2, min(2.0, float(voiceover_volume)))
        has_orig_audio = probe is None or bool(probe.audio_codec)
        if orig_vol <= 0.01 or not has_orig_audio:
            audio_graph = f"[1:a]volume={vo_vol:.2f},apad[aout]"
            use_shortest = True
        else:
            audio_graph = (
                f"[0:a]volume={orig_vol:.2f}[orig_a];"
                f"[1:a]volume={vo_vol:.2f},apad[vo_a];"
                f"[orig_a][vo_a]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]"
            )
        cmd.extend(["-filter_complex", f"{video_graph};{audio_graph}", "-map", "[vout]", "-map", "[aout]"])
    elif hardsub_mode == "blur":
        # Blur subtitle band centered on blur_y_pct (default 81% from top) before burning .ass
        center_ratio = max(0.07, min(0.93, (blur_y_pct if blur_y_pct is not None else 81.0) / 100.0))
        band_top = max(0.0, min(0.86, center_ratio - 0.07))
        filter_complex = (
            f"[0:v]split[base][blursrc];"
            f"[blursrc]crop=iw:ih*0.14:0:ih*{band_top:.4f},boxblur=16:2[blurred];"
            f"[base][blurred]overlay=0:H*{band_top:.4f},{ass_filter}[vout]"
        )
        cmd.extend(["-filter_complex", filter_complex, "-map", "[vout]", "-map", "0:a?"])
    else:
        cmd.extend(["-vf", ass_filter])

    # High-retention H.264 encoding settings (DO NOT force -r 30; preserve native FPS)
    cmd.extend(
        [
            "-c:v",
            "libx264",
            "-profile:v",
            "high",
            "-level",
            "4.2",
            "-crf",
            "18",
            "-preset",
            "medium",
            "-maxrate",
            "12M",
            "-bufsize",
            "24M",
            "-pix_fmt",
            "yuv420p",
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            "-colorspace",
            "bt709",
        ]
    )

    # Copy audio only when untouched and already AAC; otherwise encode AAC 192k
    if voiceover_path is None and (probe is None or probe.audio_codec == "aac"):
        cmd.extend(["-c:a", "copy"])
    else:
        cmd.extend(["-c:a", "aac", "-b:a", "192k"])

    if use_shortest:
        cmd.append("-shortest")

    cmd.extend(["-movflags", "+faststart", str(output_video)])
    return cmd


def render_final_video(
    input_video: Path,
    ass_path: Path,
    output_video: Path,
    hardsub_mode: HardsubMode = "box_overlay",
    ffmpeg_path: Optional[str] = None,
    ffprobe_path: Optional[str] = None,
    blur_y_pct: Optional[float] = None,
    font_name: Optional[str] = None,
    voiceover_path: Optional[Path] = None,
    original_audio_volume: float = 0.18,
    voiceover_volume: float = 1.0,
) -> Path:
    """Burn .ass subtitles into input_video using high-retention FFmpeg settings."""
    input_video = Path(input_video)
    ass_path = Path(ass_path)
    output_video = Path(output_video)

    if not input_video.exists():
        raise FileNotFoundError(f"Input video not found: {input_video}")
    if not ass_path.exists():
        raise FileNotFoundError(f"Subtitle file not found: {ass_path}")

    output_video.parent.mkdir(parents=True, exist_ok=True)
    probe = probe_video(input_video, ffprobe_path=ffprobe_path)
    logger.info(
        "Source video probed: %dx%d @ %.2ffps, audio=%s",
        probe.width,
        probe.height,
        probe.fps,
        probe.audio_codec,
    )

    from backend.services.processor.subtitle import resolve_font_dir_for_family

    base_fonts_dir = get_settings().fonts_dir
    fonts_dir = (
        resolve_font_dir_for_family(font_name, base_fonts_dir)
        if font_name
        else base_fonts_dir
    )
    cmd = build_ffmpeg_render_command(
        input_video=input_video,
        ass_path=ass_path,
        output_video=output_video,
        hardsub_mode=hardsub_mode,
        probe=probe,
        fonts_dir=fonts_dir,
        ffmpeg_path=ffmpeg_path,
        blur_y_pct=blur_y_pct,
        voiceover_path=voiceover_path,
        original_audio_volume=original_audio_volume,
        voiceover_volume=voiceover_volume,
    )

    logger.info("Rendering final video (%s mode): %s", hardsub_mode, output_video.name)
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=False)
    except FileNotFoundError as exc:
        raise RenderError(
            f"FFmpeg binary '{cmd[0]}' not found. Install FFmpeg or set FFMPEG_PATH."
        ) from exc

    if result.returncode != 0 or not output_video.exists() or output_video.stat().st_size == 0:
        raise RenderError(
            f"FFmpeg render failed (code={result.returncode}): {result.stderr[-1000:]}"
        )

    logger.info(
        "Render complete: %s (%.2f MB)",
        output_video.name,
        output_video.stat().st_size / (1024 * 1024),
    )
    return output_video
