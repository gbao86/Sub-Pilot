"""High-quality FFmpeg subtitle burning & hardsub overlay renderer (CRF 18, BT.709)."""

from dataclasses import dataclass
import json
import logging
from pathlib import Path
import subprocess
from typing import Any, Literal, Optional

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
    duration: Optional[float] = None


def probe_video(video_path: Path, ffprobe_path: Optional[str] = None) -> VideoProbeInfo:
    """Inspect video dimensions, frame rate, audio codec, and duration via ffprobe."""
    ffprobe_bin = ffprobe_path or get_settings().ffprobe_path
    cmd = [
        ffprobe_bin,
        "-v",
        "error",
        "-show_entries",
        "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate",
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

    return VideoProbeInfo(
        width=width,
        height=height,
        fps=fps,
        audio_codec=audio_codec,
        duration=float((data.get("format") or {}).get("duration") or 0.0) or None,
    )


def escape_ffmpeg_filter_path(path: Path) -> str:
    """Escape a filesystem path for FFmpeg libass filter arguments (Windows & POSIX safe)."""
    posix = path.resolve().as_posix()
    # Escape drive colon (e.g., D:/... -> D\:/...) and special filter chars
    escaped = posix.replace("\\", "/").replace(":", r"\:").replace("'", r"\'")
    return escaped


def has_active_video_edits(video_edits: Optional[dict[str, Any]]) -> bool:
    """Return True when any non-default CapCut video edit is configured."""
    if not isinstance(video_edits, dict):
        return False
    trim_start = float(video_edits.get("trim_start") or 0.0)
    trim_end = video_edits.get("trim_end")
    speed = float(video_edits.get("speed") or 1.0)
    flip_h = bool(video_edits.get("flip_h", False))
    rotate = int(video_edits.get("rotate") or 0)
    zoom = float(video_edits.get("zoom") or 1.0)
    brightness = float(video_edits.get("brightness") or 0.0)
    contrast = float(video_edits.get("contrast") if video_edits.get("contrast") is not None else 1.0)
    saturation = float(video_edits.get("saturation") if video_edits.get("saturation") is not None else 1.0)
    output_aspect = str(video_edits.get("output_aspect") or "original")
    video_volume = float(video_edits.get("video_volume") if video_edits.get("video_volume") is not None else 100.0)

    return (
        trim_start > 0.01
        or (trim_end is not None and float(trim_end) > 0.0)
        or abs(speed - 1.0) > 0.005
        or flip_h
        or rotate in (90, 180, 270)
        or zoom > 1.005
        or abs(brightness) > 0.005
        or abs(contrast - 1.0) > 0.005
        or abs(saturation - 1.0) > 0.005
        or output_aspect in ("9:16", "16:9", "1:1")
        or abs(video_volume - 100.0) > 0.5
    )


def compute_output_dimensions(
    width: int,
    height: int,
    video_edits: Optional[dict[str, Any]] = None,
) -> tuple[int, int]:
    """Compute final rendered video dimensions accounting for rotation and output aspect ratio."""
    edits = video_edits if isinstance(video_edits, dict) else {}
    output_aspect = str(edits.get("output_aspect") or "original")
    if output_aspect == "9:16":
        return (1080, 1920)
    if output_aspect == "16:9":
        return (1920, 1080)
    if output_aspect == "1:1":
        return (1080, 1080)
    rotate = int(edits.get("rotate") or 0)
    if rotate in (90, 270):
        return (height, width)
    return (width, height)


def build_blur_enable_expression(
    intervals: list[tuple[float, float]],
    merge_gap: float = 0.08,
    max_terms: int = 180,
) -> Optional[str]:
    """Build an FFmpeg overlay `enable` expression covering active subtitle intervals."""
    valid = sorted(
        (max(0.0, float(s)), float(e))
        for s, e in intervals
        if float(e) > max(0.0, float(s))
    )
    if not valid:
        return None

    def _merge(gap: float) -> list[tuple[float, float]]:
        merged: list[tuple[float, float]] = [valid[0]]
        for s, e in valid[1:]:
            prev_s, prev_e = merged[-1]
            if s <= prev_e + gap:
                merged[-1] = (prev_s, max(prev_e, e))
            else:
                merged.append((s, e))
        return merged

    merged = _merge(merge_gap)
    for wider_gap in (0.2, 0.5, 1.0, 2.0, 5.0):
        if len(merged) <= max_terms:
            break
        merged = _merge(wider_gap)

    return "+".join(f"between(t,{s:.3f},{e:.3f})" for s, e in merged)


def build_voiceover_filter_chain(
    voiceover_volume: float = 1.0,
    voice_fx: str = "none",
    normalize: bool = False,
    denoise: bool = False,
    fade_in: float = 0.0,
    fade_out: float = 0.0,
    offset_sec: float = 0.0,
    audio_duration_sec: Optional[float] = None,
) -> str:
    """Build FFmpeg audio filter chain for pro voiceover mastering (FX, EQ, denoise, fade, sync offset)."""
    parts: list[str] = ["asetpts=PTS-STARTPTS"]
    if denoise:
        parts.extend(["highpass=f=85", "lowpass=f=11000"])

    fx = (voice_fx or "none").strip().lower()
    if fx == "studio_warm":
        parts.extend([
            "bass=g=4:f=140",
            "treble=g=2:f=4000",
            "acompressor=threshold=-18dB:ratio=3:attack=10:release=120",
        ])
    elif fx == "broadcast":
        parts.extend([
            "highpass=f=90",
            "equalizer=f=2800:width_type=o:width=1.2:g=4",
            "acompressor=threshold=-20dB:ratio=4:attack=8:release=100",
        ])
    elif fx == "deep_narrator":
        parts.extend([
            "aresample=48000",
            "asetrate=48000*0.92",
            "aresample=48000",
            "atempo=1.087",
            "bass=g=4:f=130",
        ])
    elif fx == "echo_hall":
        parts.append("aecho=0.8:0.82:55|110:0.28|0.15")
    elif fx == "telephone":
        parts.extend([
            "highpass=f=300",
            "lowpass=f=3200",
            "acompressor=threshold=-16dB:ratio=4",
        ])
    elif fx == "chipmunk":
        parts.extend([
            "aresample=48000",
            "asetrate=48000*1.18",
            "aresample=48000",
            "atempo=0.847",
        ])

    if normalize:
        parts.append("dynaudnorm=f=150:g=15")

    fi = max(0.0, min(5.0, float(fade_in or 0.0)))
    if fi > 0.01:
        parts.append(f"afade=t=in:st=0:d={fi:.2f}")

    fo = max(0.0, min(5.0, float(fade_out or 0.0)))
    if fo > 0.01 and audio_duration_sec is not None and audio_duration_sec > fo:
        fade_start = max(0.0, float(audio_duration_sec) - fo)
        parts.append(f"afade=t=out:st={fade_start:.2f}:d={fo:.2f}")

    off = max(-5.0, min(5.0, float(offset_sec or 0.0)))
    if off > 0.01:
        delay_ms = round(off * 1000)
        parts.append(f"adelay={delay_ms}|{delay_ms}")
    elif off < -0.01:
        parts.extend([f"atrim=start={abs(off):.3f}", "asetpts=PTS-STARTPTS"])

    vo_vol = max(0.2, min(2.0, float(voiceover_volume)))
    parts.extend([f"volume={vo_vol:.2f}", "apad"])
    return ",".join(parts)


def build_ffmpeg_render_command(
    input_video: Path,
    ass_path: Optional[Path],
    output_video: Path,
    hardsub_mode: HardsubMode = "box_overlay",
    probe: Optional[VideoProbeInfo] = None,
    fonts_dir: Optional[Path] = None,
    ffmpeg_path: Optional[str] = None,
    blur_y_pct: Optional[float] = None,
    blur_intervals: Optional[list[tuple[float, float]]] = None,
    voiceover_path: Optional[Path] = None,
    original_audio_volume: float = 0.18,
    voiceover_volume: float = 1.0,
    voiceover_fx: Optional[dict[str, Any]] = None,
    video_edits: Optional[dict[str, Any]] = None,
) -> list[str]:
    """Construct the exact high-retention FFmpeg command (CRF 18, BT.709, preserve FPS & AAC)."""
    ffmpeg_bin = ffmpeg_path or get_settings().ffmpeg_path

    ass_filter: Optional[str] = None
    if ass_path is not None:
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
    edits = video_edits if isinstance(video_edits, dict) else {}
    edits_active = has_active_video_edits(edits)

    # Backward-compatible fast path when no video edits, voiceover, or blur mode are requested
    if not edits_active and voiceover_path is None and hardsub_mode != "blur" and ass_filter is not None:
        cmd.extend(["-vf", ass_filter])
        audio_map_needed = False
        audio_reencode = not (probe is None or probe.audio_codec == "aac")
    else:
        if voiceover_path is not None:
            cmd.extend(["-i", str(voiceover_path)])

        trim_start = max(0.0, float(edits.get("trim_start") or 0.0))
        raw_trim_end = edits.get("trim_end")
        trim_end: Optional[float] = None
        if raw_trim_end is not None:
            try:
                te_val = float(raw_trim_end)
                if te_val > trim_start:
                    trim_end = te_val
            except (TypeError, ValueError):
                trim_end = None
        speed = max(0.5, min(2.0, float(edits.get("speed") or 1.0)))
        flip_h = bool(edits.get("flip_h", False))
        rotate = int(edits.get("rotate") or 0)
        zoom = max(1.0, min(1.6, float(edits.get("zoom") or 1.0)))
        brightness = max(-0.5, min(0.5, float(edits.get("brightness") or 0.0)))
        contrast = max(0.5, min(1.8, float(edits.get("contrast") if edits.get("contrast") is not None else 1.0)))
        saturation = max(0.0, min(2.0, float(edits.get("saturation") if edits.get("saturation") is not None else 1.0)))
        output_aspect = str(edits.get("output_aspect") or "original")
        aspect_fit = str(edits.get("aspect_fit") or "blur_bg")
        video_volume = max(0.0, min(200.0, float(edits.get("video_volume") if edits.get("video_volume") is not None else 100.0)))

        v_filters: list[str] = []
        trimmed = trim_start > 0.01 or trim_end is not None
        if trimmed:
            trim_expr = f"trim=start={trim_start:.3f}"
            if trim_end is not None:
                trim_expr += f":end={trim_end:.3f}"
            v_filters.append(trim_expr)
            v_filters.append(f"setpts=(PTS-STARTPTS)/{speed:.4f}")
        elif abs(speed - 1.0) > 0.005:
            v_filters.append(f"setpts=(PTS-STARTPTS)/{speed:.4f}")

        if flip_h:
            v_filters.append("hflip")
        if rotate == 90:
            v_filters.append("transpose=1")
        elif rotate == 180:
            v_filters.extend(["hflip", "vflip"])
        elif rotate == 270:
            v_filters.append("transpose=2")

        if zoom > 1.005:
            if probe is not None and probe.width > 0 and probe.height > 0:
                eff_w = probe.height if rotate in (90, 270) else probe.width
                eff_h = probe.width if rotate in (90, 270) else probe.height
                eff_w = max(2, (eff_w // 2) * 2)
                eff_h = max(2, (eff_h // 2) * 2)
                v_filters.append(
                    f"crop=trunc(iw/{zoom:.4f}/2)*2:trunc(ih/{zoom:.4f}/2)*2,scale={eff_w}:{eff_h}"
                )
            else:
                v_filters.append(
                    f"scale=trunc(iw*{zoom:.4f}/2)*2:trunc(ih*{zoom:.4f}/2)*2,"
                    f"crop=trunc(iw/{zoom:.4f}/2)*2:trunc(ih/{zoom:.4f}/2)*2"
                )

        if abs(brightness) > 0.005 or abs(contrast - 1.0) > 0.005 or abs(saturation - 1.0) > 0.005:
            v_filters.append(f"eq=brightness={brightness:.3f}:contrast={contrast:.3f}:saturation={saturation:.3f}")

        graph_parts: list[str] = []
        v_cur = "[0:v]"
        if v_filters:
            graph_parts.append(f"{v_cur}{','.join(v_filters)}[v_pre]")
            v_cur = "[v_pre]"

        # Output aspect ratio framing (9:16, 16:9, 1:1)
        if output_aspect in ("9:16", "16:9", "1:1"):
            tw, th = compute_output_dimensions(1080, 1920, {"output_aspect": output_aspect})
            if aspect_fit == "crop":
                graph_parts.append(
                    f"{v_cur}scale={tw}:{th}:force_original_aspect_ratio=increase,crop={tw}:{th},setsar=1[v_framed]"
                )
            elif aspect_fit == "black":
                graph_parts.append(
                    f"{v_cur}scale={tw}:{th}:force_original_aspect_ratio=decrease,"
                    f"pad={tw}:{th}:(ow-iw)/2:(oh-ih)/2:black,setsar=1[v_framed]"
                )
            else:  # blur_bg (default CapCut blurred canvas fill)
                graph_parts.append(
                    f"{v_cur}split[ar_bg][ar_fg];"
                    f"[ar_bg]scale={tw}:{th}:force_original_aspect_ratio=increase,crop={tw}:{th},"
                    f"boxblur=24:4,eq=brightness=-0.08[ar_bg_b];"
                    f"[ar_fg]scale={tw}:{th}:force_original_aspect_ratio=decrease[ar_fg_f];"
                    f"[ar_bg_b][ar_fg_f]overlay=(W-w)/2:(H-h)/2,setsar=1[v_framed]"
                )
            v_cur = "[v_framed]"

        # Hardsub blur band + ASS burn
        if hardsub_mode == "blur" and ass_filter is not None:
            enable_expr = (
                build_blur_enable_expression(blur_intervals)
                if blur_intervals is not None
                else None
            )
            if blur_intervals is not None and enable_expr is None:
                graph_parts.append(f"{v_cur}{ass_filter}[vout]")
            else:
                center_ratio = max(0.07, min(0.93, (blur_y_pct if blur_y_pct is not None else 81.0) / 100.0))
                band_top = max(0.0, min(0.86, center_ratio - 0.07))
                enable_opt = f":enable='{enable_expr}'" if enable_expr else ""
                graph_parts.append(
                    f"{v_cur}split[base][blursrc];"
                    f"[blursrc]crop=iw:ih*0.14:0:ih*{band_top:.4f},boxblur=16:2[blurred];"
                    f"[base][blurred]overlay=0:H*{band_top:.4f}{enable_opt},{ass_filter}[vout]"
                )
        elif ass_filter is not None:
            graph_parts.append(f"{v_cur}{ass_filter}[vout]")
        else:
            graph_parts.append(f"{v_cur}null[vout]")

        # Audio chain
        has_orig_audio = probe is None or bool(probe.audio_codec)
        a_filters: list[str] = []
        if trimmed:
            atrim_expr = f"atrim=start={trim_start:.3f}"
            if trim_end is not None:
                atrim_expr += f":end={trim_end:.3f}"
            a_filters.append(atrim_expr)
            a_filters.append("asetpts=PTS-STARTPTS")
        if abs(speed - 1.0) > 0.005:
            a_filters.append(f"atempo={speed:.4f}")

        audio_map_needed = False
        audio_reencode = False
        if voiceover_path is not None:
            orig_vol = max(0.0, min(1.0, float(original_audio_volume)))
            vo_vol = max(0.2, min(2.0, float(voiceover_volume)))
            fx_cfg = voiceover_fx if isinstance(voiceover_fx, dict) else None
            effective_dur: Optional[float] = None
            if trim_end is not None:
                effective_dur = max(0.0, (trim_end - trim_start) / speed)
            elif probe is not None and probe.duration:
                effective_dur = max(0.0, (probe.duration - trim_start) / speed)

            vo_chain = (
                build_voiceover_filter_chain(
                    voiceover_volume=vo_vol,
                    voice_fx=str(fx_cfg.get("voice_fx") or "none"),
                    normalize=bool(fx_cfg.get("normalize", False)),
                    denoise=bool(fx_cfg.get("denoise", False)),
                    fade_in=float(fx_cfg.get("fade_in") or 0.0),
                    fade_out=float(fx_cfg.get("fade_out") or 0.0),
                    offset_sec=float(fx_cfg.get("offset_sec") or 0.0),
                    audio_duration_sec=effective_dur,
                )
                if fx_cfg is not None
                else f"volume={vo_vol:.2f},apad"
            )
            use_sidechain = bool(fx_cfg and fx_cfg.get("auto_ducking"))

            if orig_vol <= 0.01 or not has_orig_audio:
                graph_parts.append(f"[1:a]{vo_chain}[aout]")
                use_shortest = True
            elif use_sidechain:
                orig_chain = ",".join(a_filters + [f"volume={min(1.0, max(orig_vol, 0.35)):.2f}"])
                graph_parts.append(
                    f"[0:a]{orig_chain}[orig_a];"
                    f"[1:a]{vo_chain}[vo_fx];"
                    f"[vo_fx]asplit=2[vo_mix][vo_sc];"
                    f"[orig_a][vo_sc]sidechaincompress=threshold=0.04:ratio=6:attack=30:release=350[orig_ducked];"
                    f"[orig_ducked][vo_mix]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]"
                )
            else:
                orig_chain = ",".join(a_filters + [f"volume={orig_vol:.2f}"])
                graph_parts.append(
                    f"[0:a]{orig_chain}[orig_a];"
                    f"[1:a]{vo_chain}[vo_a];"
                    f"[orig_a][vo_a]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[aout]"
                )
            audio_map_needed = True
            audio_reencode = True
            audio_map_spec = "[aout]"
        elif a_filters or abs(video_volume - 100.0) > 0.5:
            if has_orig_audio:
                if abs(video_volume - 100.0) > 0.5:
                    a_filters.append(f"volume={video_volume / 100.0:.2f}")
                graph_parts.append(f"[0:a]{','.join(a_filters)}[aout]")
                audio_map_needed = True
                audio_reencode = True
                audio_map_spec = "[aout]"
            else:
                audio_map_needed = False
                audio_reencode = False
                audio_map_spec = ""
        else:
            audio_map_needed = True
            audio_reencode = not (probe is None or probe.audio_codec == "aac")
            audio_map_spec = "0:a?"

        cmd.extend(["-filter_complex", ";".join(graph_parts), "-map", "[vout]"])
        if audio_map_needed and audio_map_spec:
            cmd.extend(["-map", audio_map_spec])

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
    if not edits_active and voiceover_path is None and hardsub_mode != "blur" and ass_filter is not None:
        if not audio_reencode:
            cmd.extend(["-c:a", "copy"])
        else:
            cmd.extend(["-c:a", "aac", "-b:a", "192k"])
    elif audio_map_needed:
        if audio_reencode:
            cmd.extend(["-c:a", "aac", "-b:a", "192k"])
        else:
            cmd.extend(["-c:a", "copy"])

    if use_shortest:
        cmd.append("-shortest")

    cmd.extend(["-movflags", "+faststart", str(output_video)])
    return cmd


def render_final_video(
    input_video: Path,
    ass_path: Optional[Path],
    output_video: Path,
    hardsub_mode: HardsubMode = "box_overlay",
    ffmpeg_path: Optional[str] = None,
    ffprobe_path: Optional[str] = None,
    blur_y_pct: Optional[float] = None,
    blur_intervals: Optional[list[tuple[float, float]]] = None,
    font_name: Optional[str] = None,
    voiceover_path: Optional[Path] = None,
    original_audio_volume: float = 0.18,
    voiceover_volume: float = 1.0,
    voiceover_fx: Optional[dict[str, Any]] = None,
    video_edits: Optional[dict[str, Any]] = None,
) -> Path:
    """Burn .ass subtitles and apply CapCut video edits into input_video using high-retention FFmpeg."""
    input_video = Path(input_video)
    output_video = Path(output_video)

    if not input_video.exists():
        raise FileNotFoundError(f"Input video not found: {input_video}")
    if ass_path is not None:
        ass_path = Path(ass_path)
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
        blur_intervals=blur_intervals,
        voiceover_path=voiceover_path,
        original_audio_volume=original_audio_volume,
        voiceover_volume=voiceover_volume,
        voiceover_fx=voiceover_fx,
        video_edits=video_edits,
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
