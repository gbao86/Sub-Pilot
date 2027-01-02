"""Pure Python end-to-end video processing pipeline orchestrator (no Modal imports)."""

from dataclasses import dataclass, field
import json
import logging
from pathlib import Path
import re
import shutil
import tempfile
import time
from typing import Any, Literal, Optional, cast
import unicodedata

from backend.core.database import Database, get_db
from backend.core.storage import R2Storage
from backend.services.downloaders.manager import DownloaderManager
from backend.services.processor.audio import extract_audio
from backend.services.processor.editor import (
    HardsubMode,
    compute_output_dimensions,
    has_active_video_edits,
    probe_video,
    render_final_video,
)
from backend.services.processor.subtitle import (
    compute_ass_play_res,
    generate_ass_subtitles,
    load_style_preset,
    transform_segments_for_video_edits,
)
from backend.services.processor.transcriber import GroqTranscriber
from backend.services.processor.translator import TargetLanguage, TranslatorManager

logger = logging.getLogger(__name__)


@dataclass
class PipelineResult:
    """Outputs produced by a full local/worker pipeline run."""

    raw_video_path: Path
    final_video_path: Path
    ass_path: Optional[Path]
    captions_json_path: Path
    provider_used: str
    source_title: str
    detected_language: Optional[str]
    target_language: TargetLanguage
    hardsub_mode: HardsubMode
    no_speech: bool
    raw_segments: list[dict[str, Any]] = field(default_factory=list)
    translated_segments: list[dict[str, Any]] = field(default_factory=list)
    caption_options: list[str] = field(default_factory=list)
    translator_used: Optional[str] = None
    translator_model_used: Optional[str] = None
    whisper_model_used: Optional[str] = None


def run_local_pipeline(
    source_url: Optional[str],
    output_dir: Path,
    target_language: TargetLanguage = "vi",
    hardsub_mode: HardsubMode = "box_overlay",
    preset_name: str = "default",
    local_video_path: Optional[Path] = None,
    source_title_override: Optional[str] = None,
) -> PipelineResult:
    """Execute Module 1 -> Module 2 pipeline and write final.mp4 + captions.json."""
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    # 1. Download (or use provided local video)
    if local_video_path is not None:
        raw_video_path = Path(local_video_path)
        if not raw_video_path.exists():
            raise FileNotFoundError(f"Local video not found: {raw_video_path}")
        provider_used = "local"
        source_title = source_title_override or raw_video_path.stem
    else:
        if not source_url:
            raise ValueError("Either source_url or local_video_path must be provided")
        downloader = DownloaderManager()
        raw_video_path, video_info = downloader.download_video(
            raw_url=source_url,
            output_path=output_dir / "raw.mp4",
        )
        provider_used = video_info.provider
        source_title = source_title_override or video_info.title

    # 2. Extract lightweight 16kHz mono MP3 audio
    audio_path = extract_audio(raw_video_path, output_audio_path=output_dir / "audio.mp3")

    # 3. Transcribe with Groq Whisper
    transcriber = GroqTranscriber()
    transcript = transcriber.transcribe(audio_path)
    raw_segments = transcript.to_segment_dicts()

    # Load preset tone prompt for target language
    preset = load_style_preset(preset_name)
    tone_cfg = preset.get("tone_prompt")
    tone_prompt = tone_cfg.get(target_language) if isinstance(tone_cfg, dict) else tone_cfg

    # 4. Translate + generate 3 caption options (1 request per video)
    translated_segments: list[dict[str, Any]] = []
    caption_options: list[str] = []
    translator_used: Optional[str] = None
    translator_model_used: Optional[str] = None

    if not transcript.no_speech and raw_segments:
        translator = TranslatorManager()
        translation = translator.translate_and_caption(
            segments=raw_segments,
            source_title=source_title,
            target_language=target_language,
            tone_prompt=tone_prompt,
        )
        translated_segments = translation.segments
        caption_options = translation.caption_options
        translator_used = translation.provider
        translator_model_used = translation.model_used
    else:
        logger.warning("NO_SPEECH video detected; skipping subtitle translation.")

    # 5. Generate .ass subtitles & 6. Render final.mp4
    ass_path: Optional[Path] = None
    final_video_path = output_dir / "final.mp4"

    if translated_segments:
        play_res_x, play_res_y = 1080, 1920
        try:
            info = probe_video(raw_video_path)
            play_res_x, play_res_y = compute_ass_play_res(info.width, info.height)
        except Exception:
            pass
        ass_path = generate_ass_subtitles(
            segments=translated_segments,
            output_ass_path=output_dir / "sub.ass",
            hardsub_mode=hardsub_mode,
            target_language=target_language,
            preset_name=preset_name,
            play_res_x=play_res_x,
            play_res_y=play_res_y,
        )
        render_final_video(
            input_video=raw_video_path,
            ass_path=ass_path,
            output_video=final_video_path,
            hardsub_mode=hardsub_mode,
            font_name=str(preset.get("font_name") or "Be Vietnam Pro"),
        )
    else:
        # No subtitles to burn: copy raw video as final.mp4
        import shutil

        shutil.copy2(raw_video_path, final_video_path)

    # 7. Write captions.json
    captions_json_path = output_dir / "captions.json"
    captions_payload = {
        "source_url": source_url,
        "provider_used": provider_used,
        "whisper_model_used": transcript.model_used,
        "translator_used": translator_used,
        "translator_model_used": translator_model_used,
        "source_title": source_title,
        "detected_language": transcript.language,
        "target_language": target_language,
        "hardsub_mode": hardsub_mode,
        "no_speech": transcript.no_speech,
        "caption_options": caption_options,
        "raw_segments": raw_segments,
        "translated_segments": translated_segments,
    }
    captions_json_path.write_text(
        json.dumps(captions_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    return PipelineResult(
        raw_video_path=raw_video_path,
        final_video_path=final_video_path,
        ass_path=ass_path,
        captions_json_path=captions_json_path,
        provider_used=provider_used,
        source_title=source_title,
        detected_language=transcript.language,
        target_language=target_language,
        hardsub_mode=hardsub_mode,
        no_speech=transcript.no_speech,
        raw_segments=raw_segments,
        translated_segments=translated_segments,
        caption_options=caption_options,
        translator_used=translator_used,
        translator_model_used=translator_model_used,
        whisper_model_used=transcript.model_used,
    )


JobStage = Literal["ingest_and_translate", "render_final"]


def build_media_filename(
    source_title: Optional[str],
    job_id: str,
    target_language: str,
    stage_suffix: str,
) -> str:
    """Build a collision-free, human-readable MP4 filename: `<slug>_<lang>_<short_id>_<suffix>.mp4`."""
    short_id = re.sub(r"[^a-zA-Z0-9]", "", str(job_id))[:8] or "video"
    raw_title = (source_title or "").strip()
    # Convert Vietnamese diacritics to ASCII slug; drop non-ASCII (e.g. CJK) cleanly
    normalized = unicodedata.normalize("NFKD", raw_title).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", normalized).strip("-").lower()[:40]
    if not slug:
        slug = "douyin"
    return f"{slug}_{target_language}_{short_id}_{stage_suffix}.mp4"


def _sanitize_user_error(exc: BaseException, fallback_msg: str) -> str:
    """Prevent internal paths, module names, or infrastructure details from reaching end users."""
    raw = str(exc).strip()
    if not raw:
        return fallback_msg
    low = raw.lower()
    blocked_markers = (
        "/home/",
        "/usr/",
        "\\",
        "backend.",
        "traceback",
        "cannot import",
        "importerror",
        "modulenotfound",
        "github",
        "modal",
        "render",
        "supabase",
        "boto",
        "ffmpeg",
        "http 5",
        "errno",
    )
    if any(marker in low for marker in blocked_markers):
        return fallback_msg
    return raw[:300]


def execute_job_stage(
    job_id: str,
    stage: str,
    db: Optional[Database] = None,
    storage: Optional[R2Storage] = None,
) -> dict[str, Any]:
    """Execute a cloud pipeline stage for a Supabase video_job (pure Python, no Modal imports).

    Stages:
      - "ingest_and_translate": Download -> R2 raw upload -> STT -> Translate & 3 captions
                                -> WAITING_REVIEW (or auto-chain to render_final if auto_approve)
      - "render_final": Download raw from R2 -> Generate .ass -> FFmpeg CRF 18 -> R2 final upload -> READY
    """
    db = db or get_db()
    storage = storage or R2Storage()

    job = db.get_job(job_id)
    if not job:
        raise ValueError(f"Job not found: {job_id}")

    channel = db.get_channel(job["channel_id"]) if job.get("channel_id") else None
    style_preset = (channel or {}).get("style_preset") or {}
    target_language = cast(
        TargetLanguage,
        job.get("target_language") or (channel or {}).get("target_language") or "vi",
    )
    hardsub_mode = cast(HardsubMode, job.get("hardsub_mode") or "box_overlay")

    try:
        if stage == "ingest_and_translate":
            return _stage_ingest_and_translate(
                job=job,
                style_preset=style_preset,
                target_language=target_language,
                db=db,
                storage=storage,
            )
        if stage == "render_final":
            return _stage_render_final(
                job=job,
                style_preset=style_preset,
                target_language=target_language,
                hardsub_mode=hardsub_mode,
                db=db,
                storage=storage,
            )
        if stage == "preview_voiceover":
            return _stage_preview_voiceover(
                job=job,
                style_preset=style_preset,
                target_language=target_language,
                db=db,
                storage=storage,
            )
        raise ValueError(f"Unsupported pipeline stage: {stage!r}")
    except BaseException as exc:
        logger.exception("Job %s stage '%s' failed/cancelled: %s", job_id, stage, exc)
        try:
            if stage == "preview_voiceover":
                safe_msg = _sanitize_user_error(
                    exc,
                    "Không thể tạo bản nghe thử giọng đọc lúc này. Vui lòng thử lại sau ít phút.",
                )
                cur_style = dict(job.get("subtitle_style") or {})
                if cur_style.get("voiceover_preview_request_mode") == "single_cue":
                    cur_style["voiceover_sample_status"] = "FAILED"
                    cur_style["voiceover_sample_error"] = safe_msg
                else:
                    cur_style["voiceover_preview_status"] = "FAILED"
                    cur_style["voiceover_preview_error"] = safe_msg
                db.update_job(job_id, {"subtitle_style": cur_style})
            else:
                safe_msg = _sanitize_user_error(
                    exc,
                    "Hệ thống xử lý gặp sự cố tạm thời. Vui lòng thử lại sau ít phút.",
                )
                db.update_job(job_id, {"status": "FAILED", "error_message": safe_msg})
        except Exception:
            pass
        raise


def _stage_preview_voiceover(
    job: dict[str, Any],
    style_preset: dict[str, Any],
    target_language: TargetLanguage,
    db: Database,
    storage: R2Storage,
) -> dict[str, Any]:
    """Generate either a single-cue audition MP3 or full-track voiceover MP3 for review & reuse."""
    from backend.services.processor.tts import (
        compute_voiceover_cache_hash,
        default_voice_for_language,
        encode_wav_to_mp3,
        synthesize_segments_voiceover,
    )

    job_id = str(job["id"])
    raw_style = job.get("subtitle_style") if isinstance(job.get("subtitle_style"), dict) else {}
    merged_style: dict[str, Any] = {**style_preset, **raw_style}
    video_edits = merged_style.get("video_edits") if isinstance(merged_style.get("video_edits"), dict) else {}
    segments = job.get("vi_segments_json") or []
    render_segments = transform_segments_for_video_edits(segments, video_edits) if segments else []

    request_mode = str(raw_style.get("voiceover_preview_request_mode") or "full")
    voiceover_cfg = merged_style.get("voiceover") if isinstance(merged_style.get("voiceover"), dict) else {}
    vo_voice = str(voiceover_cfg.get("voice") or default_voice_for_language(target_language))
    vo_engine = str(voiceover_cfg.get("engine") or ("vieneu" if vo_voice.startswith("vieneu:") else "edge"))
    vo_rate = int(voiceover_cfg.get("rate_pct", 0 if vo_engine == "vieneu" else -4))
    vo_pitch = int(voiceover_cfg.get("pitch_hz", 0))

    if request_mode == "single_cue":
        sample_text = " ".join(str(raw_style.get("voiceover_sample_text") or "").strip().split())
        if not sample_text and render_segments:
            sample_text = " ".join(str(render_segments[0].get("text") or "").strip().split())
        if not sample_text:
            raise ValueError("Chưa có câu phụ đề nào để nghe thử.")

        with tempfile.TemporaryDirectory(prefix=f"vo_smp_{job_id[:8]}_") as tmp_dir:
            work_dir = Path(tmp_dir)
            wav_path = synthesize_segments_voiceover(
                segments=[{"start": 0.0, "end": 5.0, "text": sample_text}],
                output_wav_path=work_dir / "voiceover_sample.wav",
                voice=vo_voice,
                target_language=target_language,
                rate_pct=vo_rate,
                pitch_hz=vo_pitch,
                engine=vo_engine,
            )
            mp3_path = encode_wav_to_mp3(wav_path, work_dir / "voiceover_sample.mp3")
            r2_key = f"jobs/{job_id}/voiceover_sample.mp3"
            storage.upload_file(mp3_path, r2_key, content_type="audio/mpeg")

        updated_style = dict(raw_style)
        updated_style["voiceover_sample_r2_key"] = r2_key
        updated_style["voiceover_sample_status"] = "READY"
        updated_style["voiceover_sample_error"] = None
        updated_style["voiceover_sample_voice"] = vo_voice
        updated_style["voiceover_sample_ts"] = int(time.time())
        updated = db.update_job(job_id, {"subtitle_style": updated_style})
        return updated or {"id": job_id, "subtitle_style": updated_style}

    if not render_segments:
        raise ValueError("Chưa có dòng phụ đề nào để tạo giọng đọc.")

    cache_hash = compute_voiceover_cache_hash(
        segments=render_segments,
        voice=vo_voice,
        engine=vo_engine,
        rate_pct=vo_rate,
        pitch_hz=vo_pitch,
    )

    with tempfile.TemporaryDirectory(prefix=f"vo_prev_{job_id[:8]}_") as tmp_dir:
        work_dir = Path(tmp_dir)
        wav_path = synthesize_segments_voiceover(
            segments=render_segments,
            output_wav_path=work_dir / "voiceover_preview.wav",
            voice=vo_voice,
            target_language=target_language,
            rate_pct=vo_rate,
            pitch_hz=vo_pitch,
            engine=vo_engine,
        )
        mp3_path = encode_wav_to_mp3(wav_path, work_dir / "voiceover_preview.mp3")
        r2_key = f"jobs/{job_id}/voiceover_preview.mp3"
        storage.upload_file(mp3_path, r2_key, content_type="audio/mpeg")

    updated_style = dict(raw_style)
    updated_style["voiceover_preview_r2_key"] = r2_key
    updated_style["voiceover_preview_hash"] = cache_hash
    updated_style["voiceover_preview_status"] = "READY"
    updated_style["voiceover_preview_error"] = None
    updated_style["voiceover_preview_ts"] = int(time.time())
    updated = db.update_job(job_id, {"subtitle_style": updated_style})
    return updated or {"id": job_id, "subtitle_style": updated_style}


def _stage_ingest_and_translate(
    job: dict[str, Any],
    style_preset: dict[str, Any],
    target_language: TargetLanguage,
    db: Database,
    storage: R2Storage,
) -> dict[str, Any]:
    job_id = str(job["id"])
    existing_r2_key = job.get("raw_video_r2_key")
    existing_raw_segments = job.get("raw_segments_json")

    if existing_r2_key and isinstance(existing_raw_segments, list) and len(existing_raw_segments) > 0:
        logger.info(
            "Job %s already has raw video + %d transcribed segments; resuming directly at TRANSLATING",
            job_id,
            len(existing_raw_segments),
        )
        source_title = str(job.get("source_title") or "")
        raw_segments: list[dict[str, Any]] = existing_raw_segments
        no_speech = False
        db.update_job(job_id, {"status": "TRANSLATING", "error_message": None})
    else:
        with tempfile.TemporaryDirectory(prefix=f"job_{job_id}_") as tmp_dir:
            work_dir = Path(tmp_dir)

            # 1. Download using DB-configured provider priorities
            db.update_job(job_id, {"status": "DOWNLOADING", "error_message": None})
            provider_rows = db.list_providers()
            downloader = (
                DownloaderManager.from_provider_configs(provider_rows)
                if provider_rows
                else DownloaderManager()
            )
            source_platform = "auto"
            if isinstance(job.get("subtitle_style"), dict):
                sp = job["subtitle_style"].get("source_platform")
                if sp in ("auto", "douyin", "tiktok", "youtube", "facebook", "instagram", "x"):
                    source_platform = sp

            raw_path, video_info = downloader.download_video(
                raw_url=job["source_url"],
                output_path=work_dir / "raw.mp4",
                source_platform=source_platform,
            )
            raw_filename = build_media_filename(video_info.title, job_id, target_language, "raw")
            raw_r2_key = f"jobs/{job_id}/{raw_filename}"
            storage.upload_file(raw_path, raw_r2_key, content_type="video/mp4")

            db.update_job(
                job_id,
                {
                    "provider_used": video_info.provider,
                    "source_title": video_info.title,
                    "raw_video_r2_key": raw_r2_key,
                    "status": "TRANSCRIBING",
                },
            )

            # 2. Extract audio & transcribe via Groq Whisper
            audio_path = extract_audio(raw_path, output_audio_path=work_dir / "audio.mp3")
            transcript = GroqTranscriber().transcribe(audio_path)
            raw_segments = transcript.to_segment_dicts()
            source_title = video_info.title
            no_speech = transcript.no_speech

            db.update_job(
                job_id,
                {
                    "raw_segments_json": raw_segments,
                    "status": "TRANSLATING",
                },
            )

    # 3. Translate & generate 3 captions (adaptive <=100 -> 50 split, sticky model/provider)
    translated_segments: list[dict[str, Any]] = []
    caption_options: list[str] = []
    tone_cfg = style_preset.get("tone_prompt")
    tone_prompt = tone_cfg.get(target_language) if isinstance(tone_cfg, dict) else tone_cfg

    if not no_speech and raw_segments:
        translation = TranslatorManager().translate_and_caption(
            segments=raw_segments,
            source_title=source_title,
            target_language=target_language,
            tone_prompt=tone_prompt,
        )
        translated_segments = translation.segments
        caption_options = translation.caption_options

    selected_caption = job.get("selected_caption") or (caption_options[0] if caption_options else source_title)
    updated = db.update_job(
        job_id,
        {
            "vi_segments_json": translated_segments,
            "caption_options_json": caption_options,
            "selected_caption": selected_caption,
            "status": "WAITING_REVIEW",
        },
    )

    if job.get("auto_approve"):
        return execute_job_stage(job_id, "render_final", db=db, storage=storage)

    return updated or {"id": job_id, "status": "WAITING_REVIEW"}


def _stage_render_final(
    job: dict[str, Any],
    style_preset: dict[str, Any],
    target_language: TargetLanguage,
    hardsub_mode: HardsubMode,
    db: Database,
    storage: R2Storage,
) -> dict[str, Any]:
    job_id = str(job["id"])
    raw_r2_key = job.get("raw_video_r2_key")
    if not raw_r2_key:
        raise ValueError(f"Job {job_id} has no raw_video_r2_key to render")

    db.update_job(job_id, {"status": "RENDERING", "error_message": None})

    with tempfile.TemporaryDirectory(prefix=f"render_{job_id}_") as tmp_dir:
        work_dir = Path(tmp_dir)
        raw_path = storage.download_file(raw_r2_key, work_dir / "raw.mp4")
        final_path = work_dir / "final.mp4"
        segments = job.get("vi_segments_json") or []

        merged_style = dict(style_preset or {})
        if isinstance(job.get("subtitle_style"), dict):
            merged_style.update(job["subtitle_style"])

        video_edits = (
            merged_style.get("video_edits")
            if isinstance(merged_style.get("video_edits"), dict)
            else None
        )
        raw_overlays = (
            merged_style.get("text_overlays")
            if isinstance(merged_style.get("text_overlays"), list)
            else []
        )
        active_edits = has_active_video_edits(video_edits)

        if segments or raw_overlays or active_edits:
            raw_w, raw_h = 1080, 1920
            try:
                info = probe_video(raw_path)
                raw_w, raw_h = info.width, info.height
            except Exception:
                pass

            out_w, out_h = compute_output_dimensions(raw_w, raw_h, video_edits)
            play_res_x, play_res_y = compute_ass_play_res(out_w, out_h)

            render_segments = transform_segments_for_video_edits(segments, video_edits) if segments else []

            # Transform timed overlays onto trimmed/speed-adjusted timeline; keep "full video" overlays (end<=0)
            render_overlays: list[dict[str, Any]] = []
            for ov in raw_overlays:
                if not isinstance(ov, dict) or not str(ov.get("text") or "").strip():
                    continue
                ov_end = float(ov.get("end") or 0.0)
                if ov_end <= 0.0:
                    ov_copy = dict(ov)
                    ov_copy["start"] = 0.0
                    ov_copy["end"] = 0.0
                    render_overlays.append(ov_copy)
                else:
                    mapped = transform_segments_for_video_edits([ov], video_edits)
                    if mapped:
                        render_overlays.append(mapped[0])

            ass_path: Optional[Path] = None
            if render_segments or render_overlays:
                ass_style_overrides = dict(merged_style)
                ass_style_overrides["text_overlays"] = render_overlays
                ass_path = generate_ass_subtitles(
                    segments=render_segments,
                    output_ass_path=work_dir / "sub.ass",
                    hardsub_mode=hardsub_mode,
                    target_language=target_language,
                    style_overrides=ass_style_overrides,
                    play_res_x=play_res_x,
                    play_res_y=play_res_y,
                )

            # Optional AI Voiceover / Movie Narration (Edge Neural or VieNeu-TTS Studio)
            vo_path: Optional[Path] = None
            orig_audio_vol = 0.18
            vo_vol = 1.0
            vo_fx: Optional[dict[str, Any]] = None
            voiceover_cfg = merged_style.get("voiceover")
            if render_segments and isinstance(voiceover_cfg, dict) and voiceover_cfg.get("enabled"):
                from backend.services.processor.tts import (
                    compute_voiceover_cache_hash,
                    default_voice_for_language,
                    synthesize_segments_voiceover,
                )

                vo_voice = str(voiceover_cfg.get("voice") or default_voice_for_language(target_language))
                vo_engine = str(
                    voiceover_cfg.get("engine")
                    or ("vieneu" if vo_voice.startswith("vieneu:") else "edge")
                )
                vo_rate = int(voiceover_cfg.get("rate_pct", -4))
                vo_pitch = int(voiceover_cfg.get("pitch_hz", 0))
                orig_audio_vol = max(0.0, min(1.0, float(voiceover_cfg.get("original_volume", 18)) / 100.0))
                vo_vol = max(0.2, min(2.0, float(voiceover_cfg.get("voice_volume", 100)) / 100.0))
                vo_fx = {
                    "voice_fx": str(voiceover_cfg.get("voice_fx") or "none"),
                    "normalize": bool(voiceover_cfg.get("normalize", False)),
                    "denoise": bool(voiceover_cfg.get("denoise", False)),
                    "fade_in": float(voiceover_cfg.get("fade_in") or 0.0),
                    "fade_out": float(voiceover_cfg.get("fade_out") or 0.0),
                    "offset_sec": float(voiceover_cfg.get("offset_sec") or 0.0),
                    "auto_ducking": bool(voiceover_cfg.get("auto_ducking", False)),
                }

                # Reuse identical pre-rendered voiceover preview MP3 from storage if available
                expected_hash = compute_voiceover_cache_hash(
                    segments=render_segments,
                    voice=vo_voice,
                    engine=vo_engine,
                    rate_pct=vo_rate,
                    pitch_hz=vo_pitch,
                )
                cached_key = merged_style.get("voiceover_preview_r2_key")
                cached_hash = merged_style.get("voiceover_preview_hash")
                if cached_key and cached_hash == expected_hash:
                    try:
                        vo_path = storage.download_file(str(cached_key), work_dir / "voiceover_cached.mp3")
                        logger.info("Reusing cached voiceover preview for job %s (hash=%s)", job_id, expected_hash[:8])
                    except Exception as cache_exc:
                        logger.warning("Could not reuse cached voiceover preview: %s", cache_exc)
                        vo_path = None

                if vo_path is None:
                    vo_path = synthesize_segments_voiceover(
                        segments=render_segments,
                        output_wav_path=work_dir / "voiceover.wav",
                        voice=vo_voice,
                        target_language=target_language,
                        rate_pct=vo_rate,
                        pitch_hz=vo_pitch,
                        engine=vo_engine,
                    )

            blur_y_pct = merged_style.get("pos_y_pct")
            blur_visibility = str(merged_style.get("blur_visibility") or "with_subtitle")
            blur_intervals: Optional[list[tuple[float, float]]] = None
            if hardsub_mode == "blur" and blur_visibility == "with_subtitle":
                blur_intervals = [
                    (float(seg.get("start") or 0.0), float(seg.get("end") or 0.0))
                    for seg in render_segments
                    if str(seg.get("text") or "").strip()
                    and float(seg.get("end") or 0.0) > float(seg.get("start") or 0.0)
                ]
            render_final_video(
                input_video=raw_path,
                ass_path=ass_path,
                output_video=final_path,
                hardsub_mode=hardsub_mode,
                blur_y_pct=float(blur_y_pct) if blur_y_pct is not None else None,
                blur_intervals=blur_intervals,
                font_name=str(merged_style.get("font_name") or "Be Vietnam Pro"),
                voiceover_path=vo_path,
                original_audio_volume=orig_audio_vol,
                voiceover_volume=vo_vol,
                voiceover_fx=vo_fx,
                video_edits=video_edits,
            )
        else:
            shutil.copy2(raw_path, final_path)

        final_filename = build_media_filename(
            job.get("source_title") or job.get("selected_caption"),
            job_id,
            target_language,
            "final",
        )
        final_r2_key = f"jobs/{job_id}/{final_filename}"
        storage.upload_file(final_path, final_r2_key, content_type="video/mp4")

    updated = db.update_job(
        job_id,
        {
            "final_video_r2_key": final_r2_key,
            "status": "READY",
        },
    )
    return updated or {"id": job_id, "status": "READY", "final_video_r2_key": final_r2_key}
