"""AI translation & caption generation with Zero Timestamp Drift and up to 5 backup models per key."""

from abc import ABC, abstractmethod
import concurrent.futures
from dataclasses import dataclass
import json
import logging
import re
import threading
import time
from typing import Any, Literal, Optional

import httpx
from pydantic import BaseModel, Field
from tenacity import retry, retry_if_exception, stop_after_attempt, wait_exponential

from backend.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

TargetLanguage = Literal["vi", "en"]
MAX_FALLBACK_MODELS = 5
DEFAULT_MAX_SEGMENTS_PER_CHUNK = 100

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


class _ChunkTranslationOnlySchema(BaseModel):
    translations: list[_TranslatedLineSchema] = Field(
        description="1-to-1 translated subtitle segments preserving exact input IDs"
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
    include_captions: bool = True,
    previous_context: Optional[list[str]] = None,
) -> str:
    """Build the single-request prompt for subtitle translation (and optional 3 captions)."""
    lang_label = LANGUAGE_LABELS.get(target_language, LANGUAGE_LABELS["vi"])
    default_tone = (
        "Dịch tự nhiên, ngắn gọn, bắt tai theo phong cách video ngắn TikTok/Reels Việt Nam."
        if target_language == "vi"
        else "Translate naturally, concisely, and punchily for short-form TikTok/Reels audiences."
    )
    tone = tone_prompt or default_tone

    context_block = ""
    if previous_context:
        joined_ctx = "\n".join(f"- {line}" for line in previous_context[-3:])
        context_block = (
            f"Previous translated lines (for pronoun/character consistency only, DO NOT include in output):\n"
            f"{joined_ctx}\n\n"
        )

    if include_captions:
        caption_rule = (
            f"4. Generate exactly 3 `caption_options` in {lang_label}: engaging, hook-driven, non-spoiler captions, each ending with 3-5 relevant hashtags.\n"
            f"5. Return ONLY valid JSON matching the schema: "
            f'{{"translations": [{{"id": 1, "text": "..."}}], "caption_options": ["...", "...", "..."]}}.'
        )
    else:
        caption_rule = (
            f"4. Return ONLY valid JSON matching the schema: "
            f'{{"translations": [{{"id": 1, "text": "..."}}]}}.'
        )

    return (
        f"You are an expert short-form video localizer and social media copywriter.\n"
        f"Target output language: {lang_label} (code: '{target_language}').\n"
        f"Style / Tone instructions: {tone}\n\n"
        f"Original video title/context: {source_title or '(none)'}\n\n"
        f"{context_block}"
        f"Input subtitle segments (JSON array of {{id, text}}):\n"
        f"{json.dumps(minimal_segments, ensure_ascii=False)}\n\n"
        f"STRICT RULES:\n"
        f"1. Translate EVERY segment into natural {lang_label}.\n"
        f"2. Return the EXACT same number of items in `translations` with the EXACT same integer `id`s (1-to-1 mapping, do not merge or split IDs).\n"
        f"3. Keep each subtitle concise and easy to read on a mobile screen.\n"
        f"{caption_rule}"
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
        include_captions: bool = True,
        previous_context: Optional[list[str]] = None,
    ) -> TranslationResult:
        """Translate segments (1-to-1) and optionally generate 3 captions in a single LLM request."""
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
        timeout_seconds: float = 35.0,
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
        include_captions: bool = True,
        previous_context: Optional[list[str]] = None,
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
            include_captions=include_captions,
            previous_context=previous_context,
        )

        errors: list[str] = []
        models_to_try = list(self.model_chain)
        for idx, model_name in enumerate(models_to_try):
            try:
                t0 = time.monotonic()
                with GeminiTranslator._global_lock:
                    if idx == 0:
                        self._pace_request()
                    if include_captions:
                        parsed = self._call_gemini_with_retry(prompt, model_name)
                        captions = list(parsed.caption_options)
                    else:
                        parsed_chunk = self._call_gemini_chunk_with_retry(prompt, model_name)
                        parsed = parsed_chunk
                        captions = []

                remapped = remap_translations_1to1(
                    segments,
                    [item.model_dump() for item in parsed.translations],
                )
                # Sticky healthy model: promote winning model to front for subsequent batches
                if self.model_chain and self.model_chain[0] != model_name and model_name in self.model_chain:
                    self.model_chain.remove(model_name)
                    self.model_chain.insert(0, model_name)
                    self.model = model_name
                logger.info(
                    "[gemini] Translated %d segments in %.2fs (model=%s, captions=%s)",
                    len(remapped),
                    time.monotonic() - t0,
                    model_name,
                    include_captions,
                )
                return TranslationResult(
                    segments=remapped,
                    caption_options=captions,
                    provider=self.name,
                    target_language=target_language,
                    model_used=model_name,
                )
            except Exception as exc:
                logger.warning(
                    "[gemini] Model '%s' failed (%d/%d): %s",
                    model_name,
                    idx + 1,
                    len(models_to_try),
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
        return self._invoke_gemini_schema(prompt, model_name, _TranslationPayloadSchema)

    @retry(
        retry=retry_if_exception(_is_retryable_rate_limit),
        wait=wait_exponential(multiplier=1, min=2, max=6),
        stop=stop_after_attempt(2),
        reraise=True,
    )
    def _call_gemini_chunk_with_retry(self, prompt: str, model_name: str) -> _ChunkTranslationOnlySchema:
        return self._invoke_gemini_schema(prompt, model_name, _ChunkTranslationOnlySchema)

    def _invoke_gemini_schema(self, prompt: str, model_name: str, schema_cls: Any) -> Any:
        try:
            from google import genai
            from google.genai import types
        except ImportError as exc:
            raise TranslationError("google-genai package is not installed") from exc

        http_opts = types.HttpOptions(timeout=int(self.timeout_seconds * 1000))
        client = genai.Client(api_key=self.api_key, http_options=http_opts)
        logger.info("Calling Gemini (%s) for translation (timeout=%.0fs)...", model_name, self.timeout_seconds)

        def _do_request() -> Any:
            return client.models.generate_content(
                model=model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=schema_cls,
                    temperature=0.4,
                ),
            )

        executor = concurrent.futures.ThreadPoolExecutor(max_workers=1)
        future = executor.submit(_do_request)
        try:
            response = future.result(timeout=self.timeout_seconds)
        except concurrent.futures.TimeoutError as exc:
            executor.shutdown(wait=False, cancel_futures=True)
            raise TranslationError(
                f"Gemini ({model_name}) timed out after {self.timeout_seconds:.0f}s"
            ) from exc
        else:
            executor.shutdown(wait=False)

        raw_text = response.text
        if not raw_text:
            raise TranslationError(f"Gemini ({model_name}) returned empty response text")
        return schema_cls.model_validate_json(raw_text)


class GroqLLMTranslator(BaseTranslator):
    """Fallback translator using Groq LLM with JSON mode and up to 5 backup models."""

    name = "groq_llm"

    def __init__(
        self,
        api_key: Optional[str] = None,
        model: Optional[str] = None,
        fallback_models: Optional[list[str]] = None,
        timeout_seconds: float = 35.0,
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

    def _call_groq_model(
        self,
        prompt: str,
        model_name: str,
        include_captions: bool = True,
    ) -> _TranslationPayloadSchema | _ChunkTranslationOnlySchema:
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
        schema_cls = _TranslationPayloadSchema if include_captions else _ChunkTranslationOnlySchema
        return schema_cls.model_validate_json(raw_text)

    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
        include_captions: bool = True,
        previous_context: Optional[list[str]] = None,
    ) -> TranslationResult:
        if not self.api_key:
            raise TranslationError("GROQ_API_KEY is not configured for Groq LLM fallback")

        minimal_segments = [{"id": int(s["id"]), "text": str(s["text"])} for s in segments]
        prompt = build_translation_prompt(
            minimal_segments=minimal_segments,
            source_title=source_title,
            target_language=target_language,
            tone_prompt=tone_prompt,
            include_captions=include_captions,
            previous_context=previous_context,
        )

        errors: list[str] = []
        models_to_try = list(self.model_chain)
        for idx, model_name in enumerate(models_to_try):
            try:
                parsed = (
                    self._call_groq_model(prompt, model_name)
                    if include_captions
                    else self._call_groq_model(prompt, model_name, include_captions=False)
                )
                remapped = remap_translations_1to1(
                    segments,
                    [item.model_dump() for item in parsed.translations],
                )
                if self.model_chain and self.model_chain[0] != model_name and model_name in self.model_chain:
                    self.model_chain.remove(model_name)
                    self.model_chain.insert(0, model_name)
                    self.model = model_name
                captions = list(parsed.caption_options) if isinstance(parsed, _TranslationPayloadSchema) else []
                return TranslationResult(
                    segments=remapped,
                    caption_options=captions,
                    provider=self.name,
                    target_language=target_language,
                    model_used=model_name,
                )
            except Exception as exc:
                logger.warning(
                    "[groq_llm] Model '%s' failed (%d/%d): %s",
                    model_name,
                    idx + 1,
                    len(models_to_try),
                    exc,
                )
                errors.append(f"{model_name}: {exc}")

        raise TranslationError(f"All Groq LLM models failed: {'; '.join(errors)}")


def _extract_json_object(raw_text: str) -> str:
    """Strip markdown code fences or leading/trailing prose around a JSON object."""
    text = (raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
        text = text.strip()
    if not text.startswith("{"):
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end > start:
            text = text[start : end + 1]
    return text


class OpenAICompatibleTranslator(BaseTranslator):
    """Generic OpenAI-compatible HTTP translator for OpenRouter, NVIDIA NIM, and GitHub Models."""

    def __init__(
        self,
        name: str,
        base_url: str,
        api_key: Optional[str],
        model_chain: list[str],
        extra_headers: Optional[dict[str, str]] = None,
        timeout_seconds: float = 35.0,
    ) -> None:
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.api_key = (api_key or "").strip()
        self.model_chain = model_chain
        self.extra_headers = extra_headers or {}
        self.timeout_seconds = timeout_seconds

    def _call_model(
        self,
        prompt: str,
        model_name: str,
        include_captions: bool = True,
    ) -> _TranslationPayloadSchema | _ChunkTranslationOnlySchema:
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            **self.extra_headers,
        }
        payload: dict[str, Any] = {
            "model": model_name,
            "messages": [
                {
                    "role": "system",
                    "content": "You output strictly valid JSON matching the requested schema. No markdown fences or extra commentary.",
                },
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.3,
        }
        url = f"{self.base_url}/chat/completions"
        logger.info("[%s] Calling %s...", self.name, model_name)
        with httpx.Client(timeout=self.timeout_seconds) as client:
            resp = client.post(url, headers=headers, json=payload)
            if resp.status_code >= 400:
                raise TranslationError(f"HTTP {resp.status_code}: {resp.text[:300]}")
            data = resp.json()

        choices = data.get("choices") or []
        if not choices:
            raise TranslationError(f"{self.name} ({model_name}) returned empty choices")
        raw_text = str((choices[0].get("message") or {}).get("content") or "")
        cleaned = _extract_json_object(raw_text)
        schema_cls = _TranslationPayloadSchema if include_captions else _ChunkTranslationOnlySchema
        return schema_cls.model_validate_json(cleaned)

    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
        include_captions: bool = True,
        previous_context: Optional[list[str]] = None,
    ) -> TranslationResult:
        if not self.api_key:
            raise TranslationError(f"{self.name} API key is not configured")

        minimal_segments = [{"id": int(s["id"]), "text": str(s["text"])} for s in segments]
        prompt = build_translation_prompt(
            minimal_segments=minimal_segments,
            source_title=source_title,
            target_language=target_language,
            tone_prompt=tone_prompt,
            include_captions=include_captions,
            previous_context=previous_context,
        )

        errors: list[str] = []
        models_to_try = list(self.model_chain)
        for idx, model_name in enumerate(models_to_try):
            try:
                t0 = time.monotonic()
                parsed = self._call_model(prompt, model_name, include_captions=include_captions)
                remapped = remap_translations_1to1(
                    segments,
                    [item.model_dump() for item in parsed.translations],
                )
                if self.model_chain and self.model_chain[0] != model_name and model_name in self.model_chain:
                    self.model_chain.remove(model_name)
                    self.model_chain.insert(0, model_name)
                captions = list(parsed.caption_options) if isinstance(parsed, _TranslationPayloadSchema) else []
                logger.info(
                    "[%s] Translated %d segments in %.2fs (model=%s)",
                    self.name,
                    len(remapped),
                    time.monotonic() - t0,
                    model_name,
                )
                return TranslationResult(
                    segments=remapped,
                    caption_options=captions,
                    provider=self.name,
                    target_language=target_language,
                    model_used=model_name,
                )
            except Exception as exc:
                logger.warning(
                    "[%s] Model '%s' failed (%d/%d): %s",
                    self.name,
                    model_name,
                    idx + 1,
                    len(models_to_try),
                    exc,
                )
                errors.append(f"{model_name}: {exc}")

        raise TranslationError(f"All {self.name} models failed: {'; '.join(errors)}")


def build_default_translators() -> list[BaseTranslator]:
    """Build ordered translation fallback chain: Gemini -> Groq LLM -> OpenRouter -> others."""
    settings = get_settings()
    chain: list[BaseTranslator] = [GeminiTranslator(), GroqLLMTranslator()]

    if settings.openrouter_api_key:
        chain.append(
            OpenAICompatibleTranslator(
                name="openrouter",
                base_url="https://openrouter.ai/api/v1",
                api_key=settings.openrouter_api_key,
                model_chain=settings.openrouter_model_chain,
                extra_headers={
                    "HTTP-Referer": "https://sub-pilot-delta.vercel.app",
                    "X-Title": "Sub-Pilot",
                },
            )
        )
    if settings.github_models_token:
        chain.append(
            OpenAICompatibleTranslator(
                name="github_models",
                base_url="https://models.github.ai/inference",
                api_key=settings.github_models_token,
                model_chain=settings.github_model_chain,
            )
        )
    if settings.nvidia_api_key:
        chain.append(
            OpenAICompatibleTranslator(
                name="nvidia_nim",
                base_url="https://integrate.api.nvidia.com/v1",
                api_key=settings.nvidia_api_key,
                model_chain=settings.nvidia_model_chain,
            )
        )

    return chain


class TranslatorManager:
    """Runs primary translator (Gemini + up to 5 backups) then OpenRouter/NVIDIA/GitHub/Groq fallbacks.

    Automatically chunks long videos (> max_segments_per_chunk, default 100) into <=100-segment
    batches so both short clips (1-shot) and 20-60 min videos succeed without 504/413 errors.
    """

    def __init__(
        self,
        translators: Optional[list[BaseTranslator]] = None,
        max_segments_per_chunk: int = DEFAULT_MAX_SEGMENTS_PER_CHUNK,
    ) -> None:
        self.translators = translators or build_default_translators()
        self.max_segments_per_chunk = max(10, max_segments_per_chunk)

    def _translate_single_batch(
        self,
        batch: list[dict[str, Any]],
        source_title: str,
        target_language: TargetLanguage,
        tone_prompt: Optional[str],
        include_captions: bool,
        previous_context: Optional[list[str]],
    ) -> TranslationResult:
        errors: list[str] = []
        translators_to_try = list(self.translators)
        for translator in translators_to_try:
            try:
                # Pass extra chunking kwargs only when translator supports them (keeps custom stubs compatible)
                try:
                    res = translator.translate_and_caption(
                        segments=batch,
                        source_title=source_title,
                        target_language=target_language,
                        tone_prompt=tone_prompt,
                        include_captions=include_captions,
                        previous_context=previous_context,
                    )
                except TypeError:
                    res = translator.translate_and_caption(
                        segments=batch,
                        source_title=source_title,
                        target_language=target_language,
                        tone_prompt=tone_prompt,
                    )
                # Sticky healthy provider: promote winner to front so next chunks skip failing providers
                if self.translators and self.translators[0] is not translator and translator in self.translators:
                    self.translators.remove(translator)
                    self.translators.insert(0, translator)
                return res
            except Exception as exc:
                logger.warning("Translator '%s' failed: %s", translator.name, exc)
                errors.append(f"{translator.name}: {exc}")

        raise TranslationError(f"All translators failed: {'; '.join(errors)}")

    def _translate_batch_adaptive(
        self,
        batch: list[dict[str, Any]],
        source_title: str,
        target_language: TargetLanguage,
        tone_prompt: Optional[str],
        include_captions: bool,
        previous_context: Optional[list[str]],
    ) -> TranslationResult:
        try:
            return self._translate_single_batch(
                batch=batch,
                source_title=source_title,
                target_language=target_language,
                tone_prompt=tone_prompt,
                include_captions=include_captions,
                previous_context=previous_context,
            )
        except TranslationError:
            if len(batch) <= 40:
                raise
            mid = len(batch) // 2
            logger.warning(
                "Batch of %d segments failed across providers; adaptively splitting into %d + %d",
                len(batch),
                mid,
                len(batch) - mid,
            )
            left_res = self._translate_batch_adaptive(
                batch=batch[:mid],
                source_title=source_title,
                target_language=target_language,
                tone_prompt=tone_prompt,
                include_captions=include_captions,
                previous_context=previous_context,
            )
            right_ctx = [seg["text"] for seg in left_res.segments[-3:]] if left_res.segments else previous_context
            right_res = self._translate_batch_adaptive(
                batch=batch[mid:],
                source_title=source_title,
                target_language=target_language,
                tone_prompt=tone_prompt,
                include_captions=False,
                previous_context=right_ctx,
            )
            return TranslationResult(
                segments=left_res.segments + right_res.segments,
                caption_options=left_res.caption_options,
                provider=right_res.provider,
                target_language=target_language,
                model_used=right_res.model_used,
            )

    def translate_and_caption(
        self,
        segments: list[dict[str, Any]],
        source_title: str = "",
        target_language: TargetLanguage = "vi",
        tone_prompt: Optional[str] = None,
    ) -> TranslationResult:
        if len(segments) <= self.max_segments_per_chunk:
            return self._translate_batch_adaptive(
                batch=segments,
                source_title=source_title,
                target_language=target_language,
                tone_prompt=tone_prompt,
                include_captions=True,
                previous_context=None,
            )

        total_chunks = (len(segments) + self.max_segments_per_chunk - 1) // self.max_segments_per_chunk
        logger.info(
            "Long video detected (%d segments): auto-chunking into %d batches (<=%d segments/batch)",
            len(segments),
            total_chunks,
            self.max_segments_per_chunk,
        )

        all_translated: list[dict[str, Any]] = []
        caption_options: list[str] = []
        last_provider = ""
        last_model = ""

        for chunk_idx in range(total_chunks):
            start_i = chunk_idx * self.max_segments_per_chunk
            batch = segments[start_i : start_i + self.max_segments_per_chunk]
            prev_ctx = [seg["text"] for seg in all_translated[-3:]] if all_translated else None

            res = self._translate_batch_adaptive(
                batch=batch,
                source_title=source_title,
                target_language=target_language,
                tone_prompt=tone_prompt,
                include_captions=(chunk_idx == 0),
                previous_context=prev_ctx,
            )
            all_translated.extend(res.segments)
            if chunk_idx == 0 and res.caption_options:
                caption_options = res.caption_options
            last_provider = res.provider
            last_model = res.model_used

        return TranslationResult(
            segments=all_translated,
            caption_options=caption_options,
            provider=last_provider,
            target_language=target_language,
            model_used=last_model,
        )
