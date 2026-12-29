"""Subtitle styling and .ass generation using pysubs2 (Safe Zone 9:16, VI & EN)."""

import json
import logging
from pathlib import Path
import re
import struct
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


def compute_ass_play_res(width: int, height: int) -> tuple[int, int]:
    """Compute ASS PlayResX/PlayResY matching the actual video aspect ratio."""
    if width <= 0 or height <= 0:
        return (1080, 1920)
    if width > height:
        play_res_y = 1080
        play_res_x = max(1080, round(play_res_y * width / height))
        return (play_res_x, play_res_y)
    play_res_y = 1920
    play_res_x = max(540, round(play_res_y * width / height))
    return (play_res_x, play_res_y)


def _normalize_font_key(name: str) -> str:
    return re.sub(r"[\s_\-]+", "", name or "").lower()


def _find_font_file(font_name: str, fonts_dir: Optional[Path] = None) -> Optional[Path]:
    """Locate the best matching .ttf/.otf file for a font family inside fonts_dir."""
    root = (fonts_dir or get_settings().fonts_dir)
    if not root or not root.exists():
        return None
    target_key = _normalize_font_key(font_name)
    if not target_key:
        return None

    all_files: list[Path] = []
    for ext in ("*.ttf", "*.otf"):
        all_files.extend(sorted(root.rglob(ext)))
    if not all_files:
        return None

    matches: list[Path] = []
    for fp in all_files:
        try:
            rel_parts = fp.relative_to(root).parts
        except ValueError:
            rel_parts = ()
        folder_keys = [_normalize_font_key(part) for part in rel_parts[:-1]]
        stem_key = _normalize_font_key(fp.stem)
        if (
            any(fk == target_key or fk.startswith(target_key) for fk in folder_keys)
            or stem_key == target_key
            or stem_key.startswith(target_key)
        ):
            matches.append(fp)

    if not matches:
        return None

    # Prefer Bold (non-italic, non-extra/semi), then SemiBold, Medium, Regular
    for kw in ("bold", "semibold", "medium", "regular"):
        for fp in matches:
            low = fp.stem.lower()
            if kw in low and "italic" not in low:
                if kw == "bold" and ("extra" in low or "semi" in low):
                    continue
                return fp
    return matches[0]


def resolve_font_dir_for_family(font_name: str, fonts_dir: Optional[Path] = None) -> Optional[Path]:
    """Return a leaf directory directly containing the font's .ttf/.otf file (libass fontsdir is non-recursive)."""
    root = fonts_dir or get_settings().fonts_dir
    matched = _find_font_file(font_name, root)
    if matched is not None:
        return matched.parent
    if root and root.exists():
        if any(root.glob("*.ttf")) or any(root.glob("*.otf")):
            return root
        for ext in ("*.ttf", "*.otf"):
            first = next(iter(sorted(root.rglob(ext))), None)
            if first is not None:
                return first.parent
        return root
    return None


def get_libass_font_scale_ratio(font_name: str, fonts_dir: Optional[Path] = None) -> float:
    """Compute (usWinAscent + usWinDescent) / unitsPerEm so ASS Fontsize matches CSS EM sizing.

    libass (like VSFilter/GDI) sizes fonts by OS/2 WinAscent+WinDescent rather than unitsPerEm,
    which otherwise shrinks fonts such as Be Vietnam Pro (1.526x) and Montserrat (1.562x).
    """
    font_file = _find_font_file(font_name, fonts_dir)
    if font_file is None:
        return 1.0
    try:
        data = font_file.read_bytes()
        if len(data) < 12 or data[:4] == b"ttcf":
            return 1.0
        num_tables = struct.unpack_from(">H", data, 4)[0]
        tables: dict[str, tuple[int, int]] = {}
        for i in range(num_tables):
            off = 12 + i * 16
            if off + 16 > len(data):
                break
            tag = data[off : off + 4].decode("ascii", errors="ignore")
            t_off, t_len = struct.unpack_from(">II", data, off + 8)
            tables[tag] = (t_off, t_len)

        head_info = tables.get("head")
        if not head_info or head_info[0] + 20 > len(data):
            return 1.0
        units_per_em = struct.unpack_from(">H", data, head_info[0] + 18)[0]
        if units_per_em <= 0:
            return 1.0

        ratio: Optional[float] = None
        os2_info = tables.get("OS/2")
        if os2_info and os2_info[1] >= 78 and os2_info[0] + 78 <= len(data):
            win_asc, win_desc = struct.unpack_from(">HH", data, os2_info[0] + 74)
            if win_asc + win_desc > 0:
                ratio = (win_asc + win_desc) / units_per_em

        if ratio is None:
            hhea_info = tables.get("hhea")
            if hhea_info and hhea_info[1] >= 10 and hhea_info[0] + 10 <= len(data):
                asc, desc = struct.unpack_from(">hh", data, hhea_info[0] + 4)
                if asc - desc > 0:
                    ratio = (asc - desc) / units_per_em

        if ratio is None:
            return 1.0
        return max(1.0, min(2.0, ratio))
    except Exception:
        return 1.0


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
    """Wrap subtitle text cleanly at word boundaries (ASS `\\N` newline).

    If the user explicitly inserted manual line breaks (`\\n`), preserve them verbatim
    (including 3+ lines). Only soft-wrap an individual manual line if it would overflow
    past the video frame width.
    """
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    stripped = normalized.strip()
    if not stripped:
        return ""

    limit = max_chars or DEFAULT_MAX_CHARS.get(target_language, 34)

    if "\n" in stripped:
        raw_lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in stripped.split("\n")]
        # Trim leading/trailing empty lines while preserving intentional interior blank lines
        while raw_lines and not raw_lines[0]:
            raw_lines.pop(0)
        while raw_lines and not raw_lines[-1]:
            raw_lines.pop()

        overflow_limit = max(limit + 6, round(limit * 1.15))
        final_lines: list[str] = []
        for ln in raw_lines:
            if not ln:
                final_lines.append("")
                continue
            if len(ln) <= overflow_limit:
                final_lines.append(ln)
            else:
                wrapped_part = textwrap.wrap(
                    ln,
                    width=limit,
                    break_long_words=False,
                    break_on_hyphens=False,
                )
                final_lines.extend(wrapped_part if wrapped_part else [ln])
        return r"\N".join(final_lines)

    cleaned = " ".join(stripped.split())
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

    # Compensate libass/VSFilter OS/2 WinAscent+WinDescent scaling so ASS matches CSS EM fontSize
    scale_ratio = get_libass_font_scale_ratio(font_name)
    ass_font_size = max(12, round(font_size * scale_ratio))

    # Configure style per hardsub_mode
    style = pysubs2.SSAStyle(
        fontname=font_name,
        fontsize=ass_font_size,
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
