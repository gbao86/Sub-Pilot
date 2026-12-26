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


def _is_cjk_char(ch: str) -> bool:
    code = ord(ch)
    return (
        0x4E00 <= code <= 0x9FFF
        or 0x3400 <= code <= 0x4DBF
        or 0x3000 <= code <= 0x30FF
        or 0xFF00 <= code <= 0xFFEF
    )


def _join_word_tokens(tokens: list[str]) -> str:
    """Join Whisper word tokens cleanly for both CJK (no extra spaces) and Latin/Vietnamese."""
    out = ""
    for raw in tokens:
        if not raw:
            continue
        if not out:
            out = raw.lstrip()
            continue
        if raw[0].isspace():
            out += raw
            continue
        prev_ch = out[-1]
        next_ch = raw[0]
        # Avoid inserting spaces inside CJK or before punctuation
        if _is_cjk_char(prev_ch) or _is_cjk_char(next_ch) or next_ch in ",.!?;:，。！？；：、":
            out += raw
        else:
            out += " " + raw
    return " ".join(out.split()) if out and not any(_is_cjk_char(c) for c in out) else out.strip()


def align_segments_with_words(
    raw_segments: list[Any],
    raw_words: list[Any],
    no_speech_threshold: float = 0.85,
    silence_split_gap: float = 0.55,
    max_segment_duration: float = 4.5,
    tail_pad_seconds: float = 0.10,
    audio_duration: Optional[float] = None,
) -> tuple[list[TranscriptSegment], bool]:
    """Snap subtitle start/end strictly to word-level speech timestamps and split across silences.

    Fixes Whisper's segment-level drift (appearing early before speech starts and lingering
    through trailing silence) while staying 100% backward-compatible when word timestamps
    are unavailable.
    """
    valid_segments: list[dict[str, Any]] = []
    high_no_speech_count = 0

    for seg in raw_segments:
        text = str(_get_field(seg, "text", "") or "").strip()
        start = float(_get_field(seg, "start", 0.0) or 0.0)
        end = float(_get_field(seg, "end", start) or start)
        no_speech_prob = float(_get_field(seg, "no_speech_prob", 0.0) or 0.0)
        avg_logprob = float(_get_field(seg, "avg_logprob", 0.0) or 0.0)

        is_hallucinated_silence = no_speech_prob >= no_speech_threshold or (
            no_speech_prob >= 0.6 and avg_logprob < -1.2
        )
        if is_hallucinated_silence:
            high_no_speech_count += 1
            continue

        if not text or end <= start:
            continue

        valid_segments.append({"start": start, "end": end, "text": text})

    if not valid_segments or (raw_segments and high_no_speech_count == len(raw_segments)):
        return [], True

    # Normalize word-level timestamps if provided by Whisper
    words: list[dict[str, Any]] = []
    for w in raw_words or []:
        w_text = str(_get_field(w, "word", "") or _get_field(w, "text", "") or "")
        if not w_text.strip():
            continue
        w_start = float(_get_field(w, "start", 0.0) or 0.0)
        w_end = float(_get_field(w, "end", w_start) or w_start)
        if w_end < w_start:
            w_end = w_start
        words.append({"word": w_text, "start": w_start, "end": w_end})

    # Fallback: no word timestamps available -> return cleaned segment-level cues
    if not words:
        segments = [
            TranscriptSegment(id=idx + 1, start=s["start"], end=s["end"], text=s["text"])
            for idx, s in enumerate(valid_segments)
        ]
        return segments, False

    aligned_raw: list[dict[str, Any]] = []
    word_cursor = 0
    total_words = len(words)

    for seg in valid_segments:
        seg_start = seg["start"]
        seg_end = seg["end"]

        # Advance cursor past words that belong to earlier discarded (no_speech) segments
        while word_cursor < total_words:
            w_mid = (words[word_cursor]["start"] + words[word_cursor]["end"]) / 2.0
            if w_mid < seg_start - 0.15:
                word_cursor += 1
            else:
                break

        # Collect all words falling within this segment's window
        matched: list[dict[str, Any]] = []
        while word_cursor < total_words:
            w = words[word_cursor]
            w_mid = (w["start"] + w["end"]) / 2.0
            if w_mid <= seg_end + 0.15:
                matched.append(w)
                word_cursor += 1
            else:
                break

        if not matched:
            aligned_raw.append({"start": seg_start, "end": seg_end, "text": seg["text"]})
            continue

        # Split matched words into tight speech bursts across silence gaps
        chunks: list[list[dict[str, Any]]] = []
        current_chunk: list[dict[str, Any]] = [matched[0]]

        for prev_w, next_w in zip(matched, matched[1:]):
            gap = next_w["start"] - prev_w["end"]
            chunk_dur = prev_w["end"] - current_chunk[0]["start"]
            ends_sentence = prev_w["word"].strip().endswith(("。", "！", "？", ".", "!", "?"))
            ends_clause = prev_w["word"].strip().endswith(("，", ",", "；", ";"))

            should_split = (
                gap >= silence_split_gap
                or (chunk_dur >= max_segment_duration and (gap >= 0.20 or ends_sentence or ends_clause))
                or (ends_sentence and gap >= 0.25 and chunk_dur >= 1.2)
            )
            if should_split:
                chunks.append(current_chunk)
                current_chunk = [next_w]
            else:
                current_chunk.append(next_w)
        chunks.append(current_chunk)

        for chunk in chunks:
            c_start = chunk[0]["start"]
            c_end = max(c_start + 0.15, chunk[-1]["end"] + tail_pad_seconds)
            if audio_duration is not None and audio_duration > 0:
                c_end = min(c_end, float(audio_duration))
            # If the whole segment stayed as 1 chunk, keep Whisper's cleaner punctuated segment text
            c_text = seg["text"] if len(chunks) == 1 else _join_word_tokens([w["word"] for w in chunk])
            if c_text:
                aligned_raw.append({"start": c_start, "end": c_end, "text": c_text})

    # Enforce strict non-overlapping timestamps between consecutive cues
    final_segments: list[TranscriptSegment] = []
    for idx, item in enumerate(aligned_raw):
        start = max(0.0, float(item["start"]))
        end = float(item["end"])
        if idx + 1 < len(aligned_raw):
            next_start = float(aligned_raw[idx + 1]["start"])
            if end > next_start - 0.02:
                end = max(start + 0.10, next_start - 0.02)
        if end <= start:
            continue
        final_segments.append(
            TranscriptSegment(
                id=len(final_segments) + 1,
                start=start,
                end=end,
                text=item["text"],
            )
        )

    return final_segments, len(final_segments) == 0


class GroqTranscriber:
    """Calls Groq Whisper with word+segment verbose_json timestamps and up to 5 backup models."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        fallback_models: Optional[list[str]] = None,
        no_speech_threshold: float = 0.85,
        silence_split_gap: float = 0.55,
        timeout_seconds: float = 60.0,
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
        self.silence_split_gap = silence_split_gap
        self.timeout_seconds = timeout_seconds

    def _call_whisper_model(self, audio_path: Path, model_name: str, language: Optional[str]) -> Any:
        try:
            from groq import Groq
        except ImportError as exc:
            raise TranscriptionError("groq package is not installed") from exc

        client = Groq(api_key=self.api_key, timeout=self.timeout_seconds)
        logger.info("Calling Groq Whisper (%s) with word-level timestamps on %s...", model_name, audio_path.name)
        with audio_path.open("rb") as audio_file:
            kwargs: dict[str, Any] = {
                "file": (audio_path.name, audio_file.read()),
                "model": model_name,
                "response_format": "verbose_json",
                "timestamp_granularities": ["word", "segment"],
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
        """Transcribe an audio file with word-level speech sync and silence splitting."""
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
        raw_words = _get_field(response, "words", None) or []
        detected_language = _get_field(response, "language", None)
        duration_val = _get_field(response, "duration", None)
        duration = float(duration_val) if duration_val is not None else None

        segments, is_no_speech = align_segments_with_words(
            raw_segments=raw_segments,
            raw_words=raw_words,
            no_speech_threshold=self.no_speech_threshold,
            silence_split_gap=self.silence_split_gap,
            audio_duration=duration,
        )

        if is_no_speech:
            logger.warning("NO_SPEECH detected in %s (segments=%d)", audio_path.name, len(segments))
            segments = []
        else:
            logger.info(
                "Transcribed %s: %d aligned cues (words=%d, raw_segments=%d, model=%s)",
                audio_path.name,
                len(segments),
                len(raw_words),
                len(raw_segments),
                used_model,
            )

        return TranscriptionResult(
            segments=segments,
            language=detected_language,
            duration=duration,
            no_speech=is_no_speech,
            model_used=used_model,
        )
