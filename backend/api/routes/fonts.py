"""Dynamic font discovery and serving from backend/services/processor/presets/fonts/."""

from pathlib import Path
import re
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from backend.core.config import get_settings

router = APIRouter(prefix="/fonts", tags=["fonts"])


def _prettify_family(folder_or_stem: str) -> str:
    """Turn 'Be_Vietnam_Pro' or 'Montserrat-Bold' into 'Be Vietnam Pro' / 'Montserrat'."""
    cleaned = folder_or_stem.replace("_", " ").strip()
    cleaned = re.split(r"[-]", cleaned, maxsplit=1)[0].strip()
    # Insert space before capital letters if camelCase (e.g. BeVietnamPro -> Be Vietnam Pro)
    if " " not in cleaned:
        cleaned = re.sub(r"(?<!^)(?=[A-Z])", " ", cleaned)
    return cleaned.strip()


def _pick_preview_file(files: list[Path]) -> Path:
    """Prefer Bold -> SemiBold -> Medium -> Regular -> first file for subtitle preview."""
    priorities = ("bold", "semibold", "medium", "regular")
    for keyword in priorities:
        for fp in files:
            low = fp.stem.lower()
            if keyword in low and "italic" not in low and "extra" not in low:
                return fp
    return files[0]


@router.get("")
def list_fonts() -> list[dict[str, Any]]:
    """Scan presets/fonts/ recursively and return available font families."""
    fonts_root = get_settings().fonts_dir.resolve()
    if not fonts_root.exists():
        return []

    grouped: dict[str, list[Path]] = {}
    for ext in ("*.ttf", "*.otf"):
        for fp in sorted(fonts_root.rglob(ext)):
            rel = fp.relative_to(fonts_root)
            # Use top-level subfolder name if present (e.g. Be_Vietnam_Pro, Montserrat), else file stem
            raw_family = rel.parts[0] if len(rel.parts) > 1 else fp.stem
            family = _prettify_family(raw_family)
            grouped.setdefault(family, []).append(fp)

    result: list[dict[str, Any]] = []
    for family, files in sorted(grouped.items(), key=lambda item: item[0].lower()):
        preview_fp = _pick_preview_file(files)
        preview_rel = preview_fp.relative_to(fonts_root).as_posix()
        result.append(
            {
                "family": family,
                "preview_url": f"/api/fonts/file/{preview_rel}",
                "file_count": len(files),
            }
        )
    return result


@router.get("/file/{font_path:path}")
def serve_font_file(font_path: str) -> FileResponse:
    """Serve a .ttf/.otf font file from presets/fonts/ for live browser preview."""
    fonts_root = get_settings().fonts_dir.resolve()
    target = (fonts_root / font_path).resolve()
    if (
        not str(target).startswith(str(fonts_root))
        or not target.is_file()
        or target.suffix.lower() not in (".ttf", ".otf")
    ):
        raise HTTPException(status_code=404, detail="Font file not found")

    media_type = "font/otf" if target.suffix.lower() == ".otf" else "font/ttf"
    return FileResponse(
        target,
        media_type=media_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )
