"""Edge Neural TTS voice catalog & live audio preview endpoints (100% free)."""

from typing import Any, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from backend.core.auth import get_current_user
from backend.services.processor.tts import (
    NARRATION_PRESETS,
    VOICE_FX_PRESETS,
    TTSError,
    default_voice_for_language,
    list_voices,
    synthesize_text_mp3_bytes,
)

router = APIRouter(prefix="/tts", tags=["tts"])


class TTSPreviewRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=500)
    voice: str = Field(..., min_length=3, max_length=100)
    rate_pct: int = Field(default=0, ge=-30, le=50)
    pitch_hz: int = Field(default=0, ge=-20, le=20)


@router.get("/voices")
def get_tts_voices(
    lang: Optional[Literal["vi", "en"]] = Query(default=None),
) -> dict[str, Any]:
    """List curated Vietnamese/English voices (Edge Neural + VieNeu-TTS) and narration/FX presets."""
    return {
        "voices": list_voices(lang),
        "presets": NARRATION_PRESETS,
        "fx_presets": VOICE_FX_PRESETS,
    }


@router.post("/preview")
def preview_tts_voice(
    payload: TTSPreviewRequest,
    _current_user: dict[str, Any] = Depends(get_current_user),
) -> Response:
    """Synthesize a short preview MP3 snippet so users can audition a voice before rendering."""
    try:
        fallback = default_voice_for_language("vi" if payload.voice.startswith("vi-") else "en")
        mp3_bytes = synthesize_text_mp3_bytes(
            text=payload.text,
            voice=payload.voice,
            rate_pct=payload.rate_pct,
            pitch_hz=payload.pitch_hz,
            fallback_voice=fallback,
        )
    except TTSError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    return Response(
        content=mp3_bytes,
        media_type="audio/mpeg",
        headers={"Cache-Control": "no-store"},
    )
