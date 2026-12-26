"""AI translation & caption generation with Zero Timestamp Drift and up to 5 backup models per key."""

from abc import ABC, abstractmethod
from dataclasses import dataclass
import json
import logging
import threading
import time
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from backend.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

TargetLanguage = Literal["vi", "en"]
MAX_FALLBACK_MODELS = 5

LANGUAGE_LABELS: dict[str, str] = {
    "vi": "Vietnamese (Tiếng Việt)",
    "en": "English",
}


class TranslationError(RuntimeError):
    """Raised when translation or caption generation fails."""


class _TranslatedLineSchema(BaseModel):
    id: int = Field(description="Exact segment id matching the input segment")
    text: str = Field(description="Translated subtitle text for this segment")


class _TranslationPayloadSchema(BaseModel):
    translations: list[_TranslatedLineSchema] = Field(
        description="1-to-1 translated subtitle segments preserving exact input IDs"
    )
    caption_options: list[str] = Field(
        min_length=3,
        max_length=3,
        description="3 engaging, non-spoiler social media captions with relevant hashtags",
    )


@dataclass
class TranslationResult:
    """Combined translated segments (with original timestamps preserved) + 3 caption options."""

    segments: list[dict[str, Any]]  # [{id, start, end, text}]
    caption_options: list[str]
    provider: str
    target_language: TargetLanguage
    model_used: str = ""


def _is_retryable_rate_limit(exc: BaseException) -> bool:
    msg = str(exc).lower()
    return "429" in msg or "rate limit" in msg or "resource_exhausted" in msg or "temporarily unavailable" in msg


def build_translation_prompt(
    minimal_segments: list[dict[str, Any]],
    source_title: str,
    target_language: TargetLanguage = "vi",
    tone_prompt: Optional[str] = None,
) -> str:
    """Build the single-request prompt for both subtitle translation and 3 captions."""
    lang_label = LANGUAGE_LABELS.get(target_language, LANGUAGE_LABELS["vi"])
    default_tone = (
        "Dịch tự nhiên, ngắn gọn, bắt tai theo phong cách video ngắn TikTok/Reels Việt Nam."
        if target_language == "vi"
        else "Translate naturally, concisely, and punchily for short-form TikTok/Reels audiences."
    )
    tone = tone_prompt or default_tone

    return (
        f"You are an expert short-form video localizer and social media copywriter.\n"
        f"Target output language: {lang_label} (code: '{target_language}').\n"
        f"Style / Tone instructions: {tone}\n\n"
        f"Original video title/context: {source_title or '(none)'}\n\n"
        f"Input subtitle segments (JSON array of {{id, text}}):\n"
        f"{json.dumps(minimal_segments, ensure_ascii=False)}\n\n"
        f"STRICT RULES:\n"
        f"1. Translate EVERY segment into natural {lang_label}.\n"
        f"2. Return the EXACT same number of items in `translations` with the EXACT same integer `id`s (1-to-1 mapping, do not merge or split IDs).\n"
        f"3. Keep each subtitle concise and easy to read on a 9:16 mobile screen.\n"
        f"4. Generate exactly 3 `caption_options` in {lang_label}: engaging, hook-driven, non-spoiler captions, each ending with 3-5 relevant hashtags.\n"
        f"5. Return ONLY valid JSON matching the schema: "
        f'{{"translations": [{{"id": 1, "text": "..."}}], "caption_options": ["...", "...", "..."]}}.'
    )


def remap_translations_1to1(
    original_segments: list[dict[str, Any]],
    translated_items: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Re-map translated texts back onto original start/end timestamps with zero drift."""
    translated_by_id: dict[int, str] = {}
    for item in translated_items:
        seg_id = int(item["id"])
        translated_by_id[seg_id] = str(item["text"]).strip()

    remapped: list[dict[str, Any]] = []
    for seg in original_segments:
        seg_id = int(seg["id"])
        if seg_id not in translated_by_id:
            raise TranslationError(
                f"1-to-1 ID mismatch: missing translated text for segment id={seg_id}"
            )
        remapped.append(
            {
                "id": seg_id,
                "start": float(seg["start"]),
                "end": float(seg["end"]),
                "text": translated_by_id[seg_id],
            }
        )
    return remapped


class BaseTranslator(ABC):
    """Adapter interface for AI translation & captioning providers."""

    name: str = "base"

    @abstractmethod
    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
    ) -> TranslationResult:
        """Translate segments (1-to-1) and generate 3 captions in a single LLM request."""
        raise NotImplementedError


class GeminiTranslator(BaseTranslator):
    """Primary translator using Google Gemini Structured JSON Output.

    Supports up to 5 backup Gemini models on the same GEMINI_API_KEY,
    enforcing sequential execution (concurrency=1) with pacing for Free Tier RPM.
    """

    name = "gemini"
    _global_lock = threading.Lock()
    _last_call_ts: float = 0.0

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        fallback_models: Optional[list[str]] = None,
        pacing_seconds: float = 2.0,
        timeout_seconds: float = 45.0,
    ) -> None:
        settings = get_settings()
        self.api_key = api_key or settings.gemini_api_key
        if model is None and fallback_models is None:
            self.model_chain = settings.gemini_model_chain
        else:
            primary = model or settings.gemini_model
            fb_csv = ",".join(fallback_models) if fallback_models is not None else settings.gemini_fallback_models
            self.model_chain = Settings.build_model_chain(primary, fb_csv, max_fallbacks=MAX_FALLBACK_MODELS)
        self.model = self.model_chain[0] if self.model_chain else settings.gemini_model
        self.pacing_seconds = pacing_seconds
        self.timeout_seconds = timeout_seconds

    def _pace_request(self) -> None:
        if self.pacing_seconds <= 0:
            return
        now = time.monotonic()
        elapsed = now - GeminiTranslator._last_call_ts
        if GeminiTranslator._last_call_ts > 0 and elapsed < self.pacing_seconds:
            wait_for = self.pacing_seconds - elapsed
            logger.info("[gemini] Pacing active: sleeping %.2fs", wait_for)
            time.sleep(wait_for)
        GeminiTranslator._last_call_ts = time.monotonic()

    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
    ) -> TranslationResult:
        if not self.api_key:
            raise TranslationError("GEMINI_API_KEY is not configured")

        # Keep timestamps strictly in Python memory; pass only {id, text}
        minimal_segments = [{"id": int(s["id"]), "text": str(s["text"])} for s in segments]
        prompt = build_translation_prompt(
            minimal_segments=minimal_segments,
            source_title=source_title,
            target_language=target_language,
            tone_prompt=tone_prompt,
        )

        errors: list[str] = []
        for idx, model_name in enumerate(self.model_chain):
            try:
                t0 = time.monotonic()
                with GeminiTranslator._global_lock:
                    if idx == 0:
                        self._pace_request()
                    parsed = self._call_gemini_with_retry(prompt, model_name)

                remapped = remap_translations_1to1(
                    segments,
                    [item.model_dump() for item in parsed.translations],
                )
                logger.info(
                    "[gemini] Translated %d segments in %.2fs (model=%s)",
                    len(remapped),
                    time.monotonic() - t0,
                    model_name,
                )
                return TranslationResult(
                    segments=remapped,
                    caption_options=list(parsed.caption_options),
                    provider=self.name,
                    target_language=target_language,
                    model_used=model_name,
                )
            except Exception as exc:
                logger.warning(
                    "[gemini] Model '%s' failed (%d/%d): %s",
                    model_name,
                    idx + 1,
                    len(self.model_chain),
                    exc,
                )
                errors.append(f"{model_name}: {exc}")

        raise TranslationError(f"All Gemini models failed: {'; '.join(errors)}")

    @retry(
        retry=retry_if_exception(_is_retryable_rate_limit),
        wait=wait_exponential(multiplier=1, min=2, max=6),
        stop=stop_after_attempt(2),
        reraise=True,
    )
    def _call_gemini_with_retry(self, prompt: str, model_name: str) -> _TranslationPayloadSchema:
        try:
            from google import genai
            from google.genai import types
        except ImportError as exc:
            raise TranslationError("google-genai package is not installed") from exc

        http_opts = types.HttpOptions(timeout=int(self.timeout_seconds * 1000))
        client = genai.Client(api_key=self.api_key, http_options=http_opts)
        logger.info("Calling Gemini (%s) for 1-shot translation & captions...", model_name)
        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_TranslationPayloadSchema,
                temperature=0.4,
            ),
        )
        raw_text = response.text
        if not raw_text:
            raise TranslationError(f"Gemini ({model_name}) returned empty response text")
        return _TranslationPayloadSchema.model_validate_json(raw_text)


class GroqLLMTranslator(BaseTranslator):
    """Fallback translator using Groq LLM with JSON mode and up to 5 backup models."""

    name = "groq_llm"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        fallback_models: Optional[list[str]] = None,
        timeout_seconds: float = 45.0,
    ) -> None:
        settings = get_settings()
        self.api_key = api_key or settings.groq_api_key
        if model is None and fallback_models is None:
            self.model_chain = settings.groq_llm_model_chain
        else:
            primary = model or settings.groq_llm_model
            fb_csv = ",".join(fallback_models) if fallback_models is not None else settings.groq_llm_fallback_models
            self.model_chain = Settings.build_model_chain(primary, fb_csv, max_fallbacks=MAX_FALLBACK_MODELS)
        self.model = self.model_chain[0] if self.model_chain else settings.groq_llm_model
        self.timeout_seconds = timeout_seconds

    def _call_groq_model(self, prompt: str, model_name: str) -> _TranslationPayloadSchema:
        try:
            from groq import Groq
        except ImportError as exc:
            raise TranslationError("groq package is not installed") from exc

        client = Groq(api_key=self.api_key, timeout=self.timeout_seconds)
        logger.info("Calling Groq LLM fallback (%s)...", model_name)
        response = client.chat.completions.create(
            model=model_name,
            messages=[
                {
                    "role": "system",
                    "content": "You output strictly valid JSON matching the requested schema.",
                },
                {"role": "user", "content": prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.4,
        )
        raw_text = response.choices[0].message.content or ""
        return _TranslationPayloadSchema.model_validate_json(raw_text)

    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
    ) -> TranslationResult:
        if not self.api_key:
            raise TranslationError("GROQ_API_KEY is not configured for Groq LLM fallback")

        minimal_segments = [{"id": int(s["id"]), "text": str(s["text"])} for s in segments]
        prompt = build_translation_prompt(
            minimal_segments=minimal_segments,
            source_title=source_title,
            target_language=target_language,
            tone_prompt=tone_prompt,
        )

        errors: list[str] = []
        for idx, model_name in enumerate(self.model_chain):
            try:
                parsed = self._call_groq_model(prompt, model_name)
                remapped = remap_translations_1to1(
                    segments,
                    [item.model_dump() for item in parsed.translations],
                )
                return TranslationResult(
                    segments=remapped,
                    caption_options=list(parsed.caption_options),
                    provider=self.name,
                    target_language=target_language,
                    model_used=model_name,
                )
            except Exception as exc:
                logger.warning(
                    "[groq_llm] Model '%s' failed (%d/%d): %s",
                    model_name,
                    idx + 1,
                    len(self.model_chain),
                    exc,
                )
                errors.append(f"{model_name}: {exc}")

        raise TranslationError(f"All Groq LLM models failed: {'; '.join(errors)}")


class TranslatorManager:
    """Runs primary translator (Gemini + up to 5 backups) then Groq LLM (+ up to 5 backups)."""

    def __init__(self, translators: Optional[list[BaseTranslator]] = None) -> None:
        self.translators = translators or [GeminiTranslator(), GroqLLMTranslator()]

    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
    ) -> TranslationResult:
        errors: list[str] = []
        for translator in self.translators:
            try:
                return translator.translate_and_caption(
                    segments=segments,
                    source_title=source_title,
                    target_language=target_language,
                    tone_prompt=tone_prompt,
                )
            except Exception as exc:
                logger.warning("Translator '%s' failed: %s", translator.name, exc)
                errors.append(f"{translator.name}: {exc}")

        raise TranslationError(f"All translators failed: {'; '.join(errors)}")
