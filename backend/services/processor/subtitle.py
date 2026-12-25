"""Subtitle styling and .ass generation using pysubs2 (Safe Zone 9:16, VI & EN)."""

import json
import logging
from pathlib import Path
import textwrap
from typing import Any, Literal, Optional

import pysubs2

from backend.core.config import get_settings

logger = logging.getLogger(__name__)

HardsubMode = Literal["box_overlay", "blur", "clean"]
TargetLanguage = Literal["vi", "en"]

DEFAULT_MAX_CHARS: dict[str, int] = {
    "vi": 34,
    "en": 40,
}


def load_style_preset(preset_name: str = "default") -> dict[str, Any]:
    """Load named preset from presets/styles.json."""
    styles_path = get_settings().presets_dir / "styles.json"
    if not styles_path.exists():
        return {}
    data = json.loads(styles_path.read_text(encoding="utf-8"))
    return dict(data.get(preset_name) or data.get("default") or {})


def wrap_subtitle_text(
    text: str,
    target_language: TargetLanguage = "vi",
    max_chars: Optional[int] = None,
    max_lines: int = 2,
) -> str:
    """Wrap subtitle text cleanly at word boundaries (max 2 lines, ASS `\\N` newline)."""
    cleaned = " ".join(text.strip().split())
    if not cleaned:
        return ""

    limit = max_chars or DEFAULT_MAX_CHARS.get(target_language, 34)
    if len(cleaned) <= limit:
        return cleaned

    lines = textwrap.wrap(
        cleaned,
        width=limit,
        break_long_words=False,
        break_on_hyphens=False,
    )
    if len(lines) <= max_lines:
        return r"\N".join(lines)

    # If more than max_lines, balance across max_lines without dropping words
    words = cleaned.split()
    mid = max(1, len(words) // 2)
    best_split = mid
    best_diff = 10**9
    for idx in range(1, len(words)):
        left = " ".join(words[:idx])
        right = " ".join(words[idx:])
        diff = abs(len(left) - len(right))
        if diff < best_diff:
            best_diff = diff
            best_split = idx
    return r"\N".join([" ".join(words[:best_split]), " ".join(words[best_split:])])


def generate_ass_subtitles(
    segments: list[dict[str, Any]],
    output_ass_path: Path,
    hardsub_mode: HardsubMode = "box_overlay",
    target_language: TargetLanguage = "vi",
    preset_name: str = "default",
    style_overrides: Optional[dict[str, Any]] = None,
    play_res_x: int = 1080,
    play_res_y: int = 1920,
) -> Path:
    """Generate a 1080x1920 Safe-Zone .ass subtitle file from translated segments.

    Safe Zone defaults:
      - PlayResX=1080, PlayResY=1920
      - Alignment=2 (bottom-center), MarginV=320, MarginL=80, MarginR=80
    Hardsub modes:
      - box_overlay: BorderStyle=3 with 60% opacity black background box
      - blur: BorderStyle=1 crisp outline (paired with FFmpeg boxblur band in editor.py)
      - clean: BorderStyle=1 thick 3px black outline + drop shadow
    """
    output_ass_path = Path(output_ass_path)
    output_ass_path.parent.mkdir(parents=True, exist_ok=True)

    preset = load_style_preset(preset_name)
    if style_overrides:
        preset.update(style_overrides)

    font_name = str(preset.get("font_name", "Be Vietnam Pro"))
    font_size = int(preset.get("font_size", 58))
    bold = bool(preset.get("bold", True))
    margin_v = int(preset.get("margin_v", 320))
    margin_l = int(preset.get("margin_l", 80))
    margin_r = int(preset.get("margin_r", 80))
    alignment = int(preset.get("alignment", 2))
    pos_x_pct = preset.get("pos_x_pct")
    pos_y_pct = preset.get("pos_y_pct")
    box_opacity = int(preset.get("box_opacity", 60))
    box_width_pct = preset.get("box_width_pct")
    box_padding = preset.get("box_padding")

    # Compute dynamic horizontal margins & max_chars when box_width_pct is specified
    if box_width_pct is not None:
        clamped_w = max(35.0, min(96.0, float(box_width_pct)))
        side_margin = round(((100.0 - clamped_w) / 200.0) * play_res_x)
        margin_l = side_margin
        margin_r = side_margin
        usable_px = (clamped_w / 100.0) * play_res_x
        # Average glyph width for Be Vietnam Pro Bold is ~0.52 * font_size
        max_chars = max(14, int(usable_px / max(12.0, font_size * 0.54)))
    else:
        max_chars_cfg = preset.get("max_chars")
        if isinstance(max_chars_cfg, dict):
            max_chars = int(max_chars_cfg.get(target_language, DEFAULT_MAX_CHARS.get(target_language, 34)))
        elif isinstance(max_chars_cfg, int):
            max_chars = max_chars_cfg
        else:
            max_chars = DEFAULT_MAX_CHARS.get(target_language, 34)

    subs = pysubs2.SSAFile()
    subs.info["PlayResX"] = str(play_res_x)
    subs.info["PlayResY"] = str(play_res_y)
    subs.info["WrapStyle"] = "2"
    subs.info["ScaledBorderAndShadow"] = "yes"

    # Configure style per hardsub_mode
    style = pysubs2.SSAStyle(
        fontname=font_name,
        fontsize=font_size,
        bold=bold,
        primarycolor=pysubs2.Color(255, 255, 255, 0),  # Opaque white
        secondarycolor=pysubs2.Color(255, 255, 255, 0),
        alignment=pysubs2.Alignment(alignment),
        marginv=margin_v,
        marginl=margin_l,
        marginr=margin_r,
    )

    if hardsub_mode == "box_overlay":
        # BorderStyle=3 (opaque box); ASS alpha 0=opaque, 255=transparent
        clamped_opacity = max(10, min(100, box_opacity))
        ass_alpha = round((100 - clamped_opacity) / 100 * 255)
        padding_px = float(box_padding) if box_padding is not None else 8.0
        style.borderstyle = 3
        style.outlinecolor = pysubs2.Color(0, 0, 0, ass_alpha)
        style.backcolor = pysubs2.Color(0, 0, 0, ass_alpha)
        style.outline = max(2.0, min(24.0, padding_px))
        style.shadow = 0.0
    elif hardsub_mode == "blur":
        # Crisp outline over FFmpeg-blurred lower band
        style.borderstyle = 1
        style.outlinecolor = pysubs2.Color(0, 0, 0, 0)
        style.backcolor = pysubs2.Color(0, 0, 0, 128)
        style.outline = 2.5
        style.shadow = 1.5
    else:  # clean
        # BorderStyle=1 thick 3px black outline + drop shadow
        style.borderstyle = 1
        style.outlinecolor = pysubs2.Color(0, 0, 0, 0)
        style.backcolor = pysubs2.Color(0, 0, 0, 128)
        style.outline = 3.0
        style.shadow = 2.0

    subs.styles["Default"] = style

    pos_tag = ""
    if pos_x_pct is not None and pos_y_pct is not None:
        px = round(max(0.0, min(100.0, float(pos_x_pct))) / 100.0 * play_res_x)
        py = round(max(0.0, min(100.0, float(pos_y_pct))) / 100.0 * play_res_y)
        pos_tag = f"{{\\an5\\pos({px},{py})}}"

    for seg in segments:
        text = str(seg.get("text") or "").strip()
        if not text:
            continue
        start_ms = max(0, round(float(seg["start"]) * 1000))
        end_ms = max(start_ms + 100, round(float(seg["end"]) * 1000))
        wrapped = wrap_subtitle_text(text, target_language=target_language, max_chars=max_chars)
        subs.events.append(
            pysubs2.SSAEvent(
                start=start_ms,
                end=end_ms,
                text=f"{pos_tag}{wrapped}",
                style="Default",
            )
        )

    subs.save(str(output_ass_path), encoding="utf-8")
    logger.info(
        "Generated ASS subtitle (%d cues, mode=%s, lang=%s): %s",
        len(subs.events),
        hardsub_mode,
        target_language,
        output_ass_path.name,
    )
    return output_ass_path
