"""Groq Whisper speech-to-text transcription with NO_SPEECH detection & model fallback."""

from dataclasses import dataclass, field
import logging
from pathlib import Path
from typing import Any, Optional

from backend.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

MAX_FALLBACK_MODELS = 5


class TranscriptionError(RuntimeError):
    """Raised when Groq Whisper transcription fails across all configured models."""


@dataclass
class TranscriptSegment:
    """Single timestamped speech segment."""

    id: int
    start: float
    end: float
    text: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "start": round(float(self.start), 3),
            "end": round(float(self.end), 3),
            "text": self.text,
        }


@dataclass
class TranscriptionResult:
    """Normalized output of Groq Whisper transcription."""

    segments: list[TranscriptSegment] = field(default_factory=list)
    language: Optional[str] = None
    duration: Optional[float] = None
    no_speech: bool = False
    model_used: Optional[str] = None

    def to_segment_dicts(self) -> list[dict[str, Any]]:
        return [seg.to_dict() for seg in self.segments]


def _get_field(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(key, default)
    return getattr(obj, key, default)


class GroqTranscriber:
    """Calls Groq Whisper with verbose_json timestamps and up to 5 backup models."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        fallback_models: Optional[list[str]] = None,
        no_speech_threshold: float = 0.85,
    ) -> None:
        settings = get_settings()
        self.api_key = api_key or settings.groq_api_key
        if model is None and fallback_models is None:
            self.model_chain = settings.groq_whisper_model_chain
        else:
            primary = model or settings.groq_whisper_model
            fb_csv = ",".join(fallback_models) if fallback_models is not None else settings.groq_whisper_fallback_models
            self.model_chain = Settings.build_model_chain(primary, fb_csv, max_fallbacks=MAX_FALLBACK_MODELS)
        self.model = self.model_chain[0] if self.model_chain else settings.groq_whisper_model
        self.no_speech_threshold = no_speech_threshold

    def _call_whisper_model(self, audio_path: Path, model_name: str, language: Optional[str]) -> Any:
        try:
            from groq import Groq
        except ImportError as exc:
            raise TranscriptionError("groq package is not installed") from exc

        client = Groq(api_key=self.api_key)
        logger.info("Calling Groq Whisper (%s) on %s...", model_name, audio_path.name)
        with audio_path.open("rb") as audio_file:
            kwargs: dict[str, Any] = {
                "file": (audio_path.name, audio_file.read()),
                "model": model_name,
                "response_format": "verbose_json",
                "temperature": 0.0,
            }
            if language:
                kwargs["language"] = language
            return client.audio.transcriptions.create(**kwargs)

    def transcribe(
        self,
        audio_path: Path,
        language: Optional[str] = None,
    ) -> TranscriptionResult:
        """Transcribe an audio file, falling back through up to 5 backup models on error."""
        audio_path = Path(audio_path)
        if not audio_path.exists():
            raise FileNotFoundError(f"Audio file not found: {audio_path}")
        if not self.api_key:
            raise TranscriptionError("GROQ_API_KEY is not configured")

        response: Any = None
        used_model: Optional[str] = None
        errors: list[str] = []

        for idx, model_name in enumerate(self.model_chain):
            try:
                response = self._call_whisper_model(audio_path, model_name, language)
                used_model = model_name
                break
            except Exception as exc:
                logger.warning(
                    "[groq_whisper] Model '%s' failed (%d/%d): %s",
                    model_name,
                    idx + 1,
                    len(self.model_chain),
                    exc,
                )
                errors.append(f"{model_name}: {exc}")

        if response is None:
            raise TranscriptionError(f"All Groq Whisper models failed: {'; '.join(errors)}")

        raw_segments = _get_field(response, "segments", None) or []
        detected_language = _get_field(response, "language", None)
        duration = _get_field(response, "duration", None)

        segments: list[TranscriptSegment] = []
        high_no_speech_count = 0

        for seg in raw_segments:
            text = str(_get_field(seg, "text", "") or "").strip()
            start = float(_get_field(seg, "start", 0.0) or 0.0)
            end = float(_get_field(seg, "end", start) or start)
            no_speech_prob = float(_get_field(seg, "no_speech_prob", 0.0) or 0.0)

            if no_speech_prob >= self.no_speech_threshold:
                high_no_speech_count += 1
                if not text:
                    continue

            if not text or end <= start:
                continue

            segments.append(
                TranscriptSegment(
                    id=len(segments) + 1,
                    start=start,
                    end=end,
                    text=text,
                )
            )

        is_no_speech = len(segments) == 0 or (
            len(raw_segments) > 0 and high_no_speech_count == len(raw_segments)
        )

        if is_no_speech:
            logger.warning("NO_SPEECH detected in %s (segments=%d)", audio_path.name, len(segments))
            segments = []

        return TranscriptionResult(
            segments=segments,
            language=detected_language,
            duration=float(duration) if duration is not None else None,
            no_speech=is_no_speech,
            model_used=used_model,
        )
