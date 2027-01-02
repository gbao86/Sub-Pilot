"""Free, unlimited AI Voiceover / Movie Narration using Microsoft Edge Neural TTS (edge-tts)."""

import asyncio
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import logging
from pathlib import Path
import subprocess
import tempfile
from typing import Any, Optional
import wave

from backend.core.config import get_settings

logger = logging.getLogger(__name__)

SAMPLE_RATE = 24000
BYTES_PER_SAMPLE = 2  # s16le mono

# Voices whose Edge-TTS endpoint rejects non-zero SSML <prosody pitch> (close code 1006)
_NO_PITCH_VOICES: set[str] = {"vi-VN-NamMinhNeural"}


class TTSError(RuntimeError):
    """Raised when Edge-TTS synthesis or voiceover assembly fails."""


VOICE_CATALOG: list[dict[str, Any]] = [
    # Vietnamese native voices
    {
        "id": "vi-VN-NamMinhNeural",
        "name": "Nam Minh (VI)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi"],
        "style_vi": "Nam trầm ấm · Chuẩn thuyết minh phim",
        "style_en": "Deep warm male · Classic narrator",
        "is_multilingual": False,
    },
    {
        "id": "vi-VN-HoaiMyNeural",
        "name": "Hoài My (VI)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi"],
        "style_vi": "Nữ truyền cảm · Kể chuyện tự nhiên",
        "style_en": "Expressive female · Natural storytelling",
        "is_multilingual": False,
    },
    # Multilingual neural voices (read both VI and EN smoothly)
    {
        "id": "en-US-AndrewMultilingualNeural",
        "name": "Andrew (Multilingual)",
        "gender": "male",
        "locale": "en-US",
        "languages": ["vi", "en"],
        "style_vi": "Nam điện ảnh · Tự nhiên, giàu cảm xúc",
        "style_en": "Warm cinematic male · Expressive",
        "is_multilingual": True,
    },
    {
        "id": "en-US-BrianMultilingualNeural",
        "name": "Brian (Multilingual)",
        "gender": "male",
        "locale": "en-US",
        "languages": ["vi", "en"],
        "style_vi": "Nam đĩnh đạc · Hợp review / phân tích",
        "style_en": "Calm confident male · Review style",
        "is_multilingual": True,
    },
    {
        "id": "en-US-AvaMultilingualNeural",
        "name": "Ava (Multilingual)",
        "gender": "female",
        "locale": "en-US",
        "languages": ["vi", "en"],
        "style_vi": "Nữ mượt mà · Tự nhiên, thân thiện",
        "style_en": "Smooth friendly female · Natural",
        "is_multilingual": True,
    },
    {
        "id": "en-US-EmmaMultilingualNeural",
        "name": "Emma (Multilingual)",
        "gender": "female",
        "locale": "en-US",
        "languages": ["vi", "en"],
        "style_vi": "Nữ trong trẻo · Trẻ trung, năng động",
        "style_en": "Bright clear female · Energetic",
        "is_multilingual": True,
    },
    {
        "id": "fr-FR-RemyMultilingualNeural",
        "name": "Remy (Multilingual)",
        "gender": "male",
        "locale": "fr-FR",
        "languages": ["vi", "en"],
        "style_vi": "Nam sâu lắng · Đọc truyện, phim tài liệu",
        "style_en": "Rich deep male · Documentary vibe",
        "is_multilingual": True,
    },
    {
        "id": "fr-FR-VivienneMultilingualNeural",
        "name": "Vivienne (Multilingual)",
        "gender": "female",
        "locale": "fr-FR",
        "languages": ["vi", "en"],
        "style_vi": "Nữ sang trọng · Nhẹ nhàng, lôi cuốn",
        "style_en": "Elegant soft female · Engaging",
        "is_multilingual": True,
    },
    {
        "id": "de-DE-FlorianMultilingualNeural",
        "name": "Florian (Multilingual)",
        "gender": "male",
        "locale": "de-DE",
        "languages": ["vi", "en"],
        "style_vi": "Nam dứt khoát · Kịch tính, rõ ràng",
        "style_en": "Crisp dramatic male · Clear pacing",
        "is_multilingual": True,
    },
    {
        "id": "de-DE-SeraphinaMultilingualNeural",
        "name": "Seraphina (Multilingual)",
        "gender": "female",
        "locale": "de-DE",
        "languages": ["vi", "en"],
        "style_vi": "Nữ dịu dàng · Kể chuyện tình cảm",
        "style_en": "Gentle expressive female · Storytelling",
        "is_multilingual": True,
    },
    # English native voices
    {
        "id": "en-US-ChristopherNeural",
        "name": "Christopher (US)",
        "gender": "male",
        "locale": "en-US",
        "languages": ["en"],
        "style_vi": "Nam trầm US · Thuyết minh phim hành động",
        "style_en": "Deep US male · Movie trailer / recap",
        "is_multilingual": False,
    },
    {
        "id": "en-US-GuyNeural",
        "name": "Guy (US)",
        "gender": "male",
        "locale": "en-US",
        "languages": ["en"],
        "style_vi": "Nam sôi nổi US · Review / TikTok",
        "style_en": "Dynamic US male · Recap / TikTok",
        "is_multilingual": False,
    },
    {
        "id": "en-US-SteffanNeural",
        "name": "Steffan (US)",
        "gender": "male",
        "locale": "en-US",
        "languages": ["en"],
        "style_vi": "Nam hiện đại US · Kể chuyện nhanh",
        "style_en": "Modern US male · Crisp narration",
        "is_multilingual": False,
    },
    {
        "id": "en-US-AriaNeural",
        "name": "Aria (US)",
        "gender": "female",
        "locale": "en-US",
        "languages": ["en"],
        "style_vi": "Nữ biểu cảm US · Rất hợp video ngắn",
        "style_en": "Expressive US female · Short-form",
        "is_multilingual": False,
    },
    {
        "id": "en-GB-RyanNeural",
        "name": "Ryan (UK)",
        "gender": "male",
        "locale": "en-GB",
        "languages": ["en"],
        "style_vi": "Nam Anh-Anh · Chất phim điện ảnh",
        "style_en": "British male · Cinematic narration",
        "is_multilingual": False,
    },
    {
        "id": "en-GB-SoniaNeural",
        "name": "Sonia (UK)",
        "gender": "female",
        "locale": "en-GB",
        "languages": ["en"],
        "style_vi": "Nữ Anh-Anh · Thanh lịch, rõ chữ",
        "style_en": "British female · Refined storytelling",
        "is_multilingual": False,
    },
]

for _v in VOICE_CATALOG:
    _v.setdefault("engine", "edge")

VIENEU_VOICE_CATALOG: list[dict[str, Any]] = [
    {
        "id": "vieneu:Binh",
        "name": "Bình (Nam Bắc · Studio)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Tự nhiên, giàu cảm xúc",
        "style_en": "Northern male · Expressive studio voice",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Tuyen",
        "name": "Tuyên (Nam Bắc · Thuyết minh)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam trầm ấm · Chuẩn review & kể chuyện",
        "style_en": "Warm male · Storytelling & narration",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Vinh",
        "name": "Vĩnh (Nam Nam · Ấm áp)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Nam · Gần gũi, truyền cảm",
        "style_en": "Southern male · Warm & conversational",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Ngoc",
        "name": "Ngọc (Nữ Bắc · Sắc nét)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Bắc · Trong trẻo, rõ chữ",
        "style_en": "Northern female · Crisp & natural",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Doan",
        "name": "Đoan (Nữ Nam · Dịu dàng)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Nam · Nhẹ nhàng, hợp kể chuyện",
        "style_en": "Southern female · Soft & expressive",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Ly",
        "name": "Ly (Nữ Bắc · Năng động)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ trẻ trung · Hợp video ngắn & vlog",
        "style_en": "Young female · Short-form & vlog",
        "is_multilingual": False,
    },
]

VOICE_FX_PRESETS: list[dict[str, str]] = [
    {"id": "none", "label_vi": "Tự nhiên", "label_en": "Clean"},
    {"id": "studio_warm", "label_vi": "Phòng thu ấm", "label_en": "Studio Warm"},
    {"id": "broadcast", "label_vi": "Thuyết minh phim", "label_en": "Broadcast"},
    {"id": "deep_narrator", "label_vi": "Trầm quyền lực", "label_en": "Deep Narrator"},
    {"id": "echo_hall", "label_vi": "Vang điện ảnh", "label_en": "Cinema Hall"},
    {"id": "telephone", "label_vi": "Điện thoại", "label_en": "Telephone"},
    {"id": "chipmunk", "label_vi": "Vui nhộn", "label_en": "Playful"},
]

_VIENEU_SINGLETON: Any = None
_VIENEU_LOAD_FAILED = False

NARRATION_PRESETS: list[dict[str, Any]] = [
    {
        "id": "movie_narrator",
        "label_vi": "Thuyết minh phim",
        "label_en": "Movie Narrator",
        "rate_pct": -4,
        "pitch_hz": 0,
    },
    {
        "id": "storytelling",
        "label_vi": "Kể chuyện",
        "label_en": "Storytelling",
        "rate_pct": 4,
        "pitch_hz": 0,
    },
    {
        "id": "energetic",
        "label_vi": "Sôi nổi",
        "label_en": "Energetic",
        "rate_pct": 12,
        "pitch_hz": 2,
    },
    {
        "id": "calm",
        "label_vi": "Chậm rãi",
        "label_en": "Calm & Deep",
        "rate_pct": -8,
        "pitch_hz": -4,
    },
    {
        "id": "natural",
        "label_vi": "Tự nhiên",
        "label_en": "Natural",
        "rate_pct": 0,
        "pitch_hz": 0,
    },
]


def default_voice_for_language(lang: str) -> str:
    """Return the default Edge-TTS voice id for the target language."""
    return "vi-VN-NamMinhNeural" if lang == "vi" else "en-US-AndrewMultilingualNeural"


def _gender_fallback_edge_voice(voice_id: str, target_language: str = "vi") -> str:
    low = (voice_id or "").lower()
    female_ids = ("ngoc", "doan", "ly")
    if any(name in low for name in female_ids):
        return "vi-VN-HoaiMyNeural" if target_language == "vi" else "en-US-AriaNeural"
    return default_voice_for_language(target_language)


def list_voices(
    lang: Optional[str] = None,
    engine: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Return curated voices across Edge Neural and VieNeu-TTS Studio."""
    all_voices: list[dict[str, Any]] = list(VOICE_CATALOG) + list(VIENEU_VOICE_CATALOG)
    if engine in ("edge", "vieneu"):
        all_voices = [v for v in all_voices if v.get("engine", "edge") == engine]
    if lang not in ("vi", "en"):
        return all_voices
    filtered = [v for v in all_voices if lang in v["languages"]]
    return sorted(
        filtered,
        key=lambda v: (0 if v.get("engine", "edge") == "edge" else 1, 1 if v.get("is_multilingual") else 0),
    )


def compute_voiceover_cache_hash(
    segments: list[dict[str, Any]],
    voice: str,
    engine: str = "edge",
    rate_pct: int = 0,
    pitch_hz: int = 0,
) -> str:
    """Return a deterministic SHA-1 hash for a synthesized voiceover track config."""
    compact_segs = [
        [
            round(max(0.0, float(s.get("start") or 0.0)), 2),
            round(max(0.0, float(s.get("end") or 0.0)), 2),
            " ".join(str(s.get("text") or "").strip().split()),
        ]
        for s in segments
        if str(s.get("text") or "").strip()
    ]
    payload = {
        "engine": (engine or "edge").strip().lower(),
        "voice": (voice or "").strip(),
        "rate_pct": int(rate_pct),
        "pitch_hz": int(pitch_hz),
        "segments": compact_segs,
    }
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha1(raw).hexdigest()


def encode_wav_to_mp3(
    wav_path: Path,
    mp3_path: Path,
    ffmpeg_path: Optional[str] = None,
) -> Path:
    """Compress a WAV voiceover track to a lightweight 128kbps MP3 for browser preview & storage."""
    ffmpeg_bin = ffmpeg_path or get_settings().ffmpeg_path
    mp3_path = Path(mp3_path)
    mp3_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg_bin,
        "-y",
        "-v",
        "error",
        "-i",
        str(wav_path),
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        str(mp3_path),
    ]
    try:
        subprocess.run(cmd, capture_output=True, check=True)
    except FileNotFoundError as exc:
        raise TTSError(f"FFmpeg binary '{ffmpeg_bin}' not found.") from exc
    except subprocess.CalledProcessError as exc:
        stderr = (exc.stderr or b"").decode("utf-8", errors="ignore").strip()
        raise TTSError(f"Failed to encode preview MP3: {stderr}") from exc
    return mp3_path


def _get_vieneu_instance() -> Any:
    """Lazily load the CPU-only VieNeu-TTS model once per worker process."""
    global _VIENEU_SINGLETON, _VIENEU_LOAD_FAILED
    if _VIENEU_SINGLETON is not None:
        return _VIENEU_SINGLETON
    if _VIENEU_LOAD_FAILED:
        return None
    try:
        from vieneu import Vieneu  # type: ignore[import-not-found]

        logger.info("Loading VieNeu-TTS CPU engine...")
        _VIENEU_SINGLETON = Vieneu()
        logger.info("VieNeu-TTS CPU engine ready.")
        return _VIENEU_SINGLETON
    except Exception as exc:
        _VIENEU_LOAD_FAILED = True
        logger.warning("VieNeu-TTS unavailable on this runtime; falling back to Edge-TTS: %s", exc)
        return None


def _resolve_vieneu_preset_voice(tts: Any, voice_id: str) -> Any:
    """Fuzzy-match our `vieneu:<name>` ID against installed VieNeu preset voices (v2 & v3 Turbo)."""
    raw_name = voice_id.split(":", 1)[1].strip().lower() if ":" in voice_id else voice_id.strip().lower()
    if not raw_name:
        return None
    try:
        presets = tts.list_preset_voices() or []
    except Exception:
        presets = []

    best_vid: Optional[str] = None
    for entry in presets:
        if isinstance(entry, (tuple, list)) and len(entry) >= 2:
            desc, vid = str(entry[0]), str(entry[1])
        else:
            desc, vid = str(entry), str(entry)
        low_vid = vid.lower()
        low_desc = desc.lower()
        if raw_name == low_vid:
            best_vid = vid
            break
        if raw_name in low_vid or raw_name in low_desc:
            best_vid = vid
            break

    if best_vid is not None:
        try:
            return tts.get_preset_voice(best_vid)
        except Exception as exc:
            logger.warning("Failed to load VieNeu preset '%s': %s", best_vid, exc)
    try:
        return tts.get_preset_voice(raw_name)
    except Exception:
        return None


def _synthesize_vieneu_segment_wav(
    tts: Any,
    text: str,
    preset_voice: Any,
    out_wav: Path,
) -> bool:
    """Synthesize a single cue with VieNeu-TTS into a WAV file."""
    try:
        kwargs: dict[str, Any] = {"text": text}
        if preset_voice is not None:
            kwargs["voice"] = preset_voice
        audio = tts.infer(**kwargs)
        tts.save(audio, str(out_wav))
        return out_wav.exists() and out_wav.stat().st_size > 44
    except Exception as exc:
        logger.warning("VieNeu-TTS segment failed (%s); will fallback to Edge-TTS", exc)
        return False


def format_edge_rate(rate_pct: int) -> str:
    """Format clamped speaking rate percentage for edge-tts (e.g. '+10%', '-6%')."""
    clamped = max(-30, min(50, int(rate_pct)))
    return f"+{clamped}%" if clamped >= 0 else f"{clamped}%"


def format_edge_pitch(pitch_hz: int) -> str:
    """Format clamped pitch shift in Hz for edge-tts (e.g. '-6Hz', '+4Hz')."""
    clamped = max(-20, min(20, int(pitch_hz)))
    return f"+{clamped}Hz" if clamped >= 0 else f"{clamped}Hz"


def _run_coro_sync(coro: Any) -> Any:
    """Run an async coroutine safely whether or not an event loop is already active."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


async def _synthesize_edge_async(
    text: str,
    voice: str,
    rate_str: str,
    pitch_str: str,
) -> bytes:
    try:
        import edge_tts
    except ImportError as exc:
        raise TTSError("edge-tts package is not installed. Run: pip install edge-tts") from exc

    communicate = edge_tts.Communicate(
        text=text,
        voice=voice,
        rate=rate_str,
        pitch=pitch_str,
    )
    chunks: list[bytes] = []
    async for chunk in communicate.stream():
        if chunk.get("type") == "audio" and chunk.get("data"):
            chunks.append(chunk["data"])
    return b"".join(chunks)


async def _synthesize_with_retry_async(
    text: str,
    voice: str,
    rate_pct: int,
    pitch_hz: int,
    fallback_voice: Optional[str] = None,
) -> bytes:
    rate_str = format_edge_rate(rate_pct)
    requested_pitch = format_edge_pitch(pitch_hz)
    candidates = [voice]
    if fallback_voice and fallback_voice != voice:
        candidates.append(fallback_voice)

    last_err: Optional[Exception] = None
    for cand in candidates:
        pitch_attempts = (
            [requested_pitch, "+0Hz"]
            if pitch_hz != 0 and cand not in _NO_PITCH_VOICES
            else ["+0Hz"]
        )
        non_zero_pitch_failed = False

        for pitch_str in pitch_attempts:
            for attempt in range(2):
                try:
                    audio = await _synthesize_edge_async(text, cand, rate_str, pitch_str)
                    if audio:
                        if non_zero_pitch_failed and pitch_str == "+0Hz":
                            _NO_PITCH_VOICES.add(cand)
                            logger.info(
                                "Cached voice=%s as no-pitch-shift after +0Hz fallback succeeded",
                                cand,
                            )
                        return audio
                    last_err = TTSError(f"Empty audio returned by edge-tts ({cand})")
                except TTSError:
                    raise
                except Exception as exc:
                    last_err = exc
                    logger.warning(
                        "edge-tts attempt %d failed for voice=%s pitch=%s: %s",
                        attempt + 1,
                        cand,
                        pitch_str,
                        exc,
                    )
                await asyncio.sleep(0.35 * (attempt + 1))

            if pitch_str != "+0Hz":
                non_zero_pitch_failed = True

    raise TTSError(f"edge-tts synthesis failed: {last_err}")


def synthesize_text_mp3_bytes(
    text: str,
    voice: str,
    rate_pct: int = 0,
    pitch_hz: int = 0,
    fallback_voice: Optional[str] = None,
) -> bytes:
    """Synthesize a single text snippet into MP3 bytes using Edge Neural TTS."""
    cleaned = " ".join((text or "").strip().split())
    if not cleaned:
        raise TTSError("Text for synthesis cannot be empty")
    return _run_coro_sync(
        _synthesize_with_retry_async(
            text=cleaned,
            voice=voice,
            rate_pct=rate_pct,
            pitch_hz=pitch_hz,
            fallback_voice=fallback_voice,
        )
    )


def _decode_audio_to_pcm(
    audio_path: Path,
    ffmpeg_bin: str,
    atempo: float = 1.0,
    rate_pct: int = 0,
    pitch_hz: int = 0,
) -> bytes:
    """Decode MP3/WAV to 24kHz mono s16le PCM with optional speed/pitch adjustments."""
    filters: list[str] = []
    if pitch_hz != 0:
        # Map pitch_hz (-15..+15) to gentle pitch ratio (0.85..1.15)
        pitch_ratio = max(0.80, min(1.25, 1.0 + (pitch_hz * 0.01)))
        filters.append(f"asetrate={SAMPLE_RATE}*{pitch_ratio:.4f}")
        filters.append(f"aresample={SAMPLE_RATE}")
        filters.append(f"atempo={max(0.5, min(2.0, 1.0 / pitch_ratio)):.4f}")

    total_tempo = max(0.5, min(2.0, (1.0 + (rate_pct / 100.0)) * atempo))
    if abs(total_tempo - 1.0) > 0.02:
        filters.append(f"atempo={total_tempo:.3f}")

    cmd = [ffmpeg_bin, "-v", "error", "-i", str(audio_path)]
    if filters:
        cmd.extend(["-af", ",".join(filters)])
    cmd.extend(["-f", "s16le", "-ac", "1", "-ar", str(SAMPLE_RATE), "pipe:1"])
    try:
        res = subprocess.run(cmd, capture_output=True, check=True)
    except FileNotFoundError as exc:
        raise TTSError(f"FFmpeg binary '{ffmpeg_bin}' not found.") from exc
    except subprocess.CalledProcessError as exc:
        stderr = (exc.stderr or b"").decode("utf-8", errors="ignore").strip()
        raise TTSError(f"FFmpeg PCM decode failed for {audio_path.name}: {stderr}") from exc
    return res.stdout


def synthesize_segments_voiceover(
    segments: list[dict[str, Any]],
    output_wav_path: Path,
    voice: str,
    target_language: str = "vi",
    rate_pct: int = 0,
    pitch_hz: int = 0,
    engine: str = "edge",
    ffmpeg_path: Optional[str] = None,
    max_concurrency: int = 5,
) -> Path:
    """Generate a single non-overlapping 24kHz mono WAV voiceover aligned to subtitle timestamps."""
    output_wav_path = Path(output_wav_path)
    output_wav_path.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = ffmpeg_path or get_settings().ffmpeg_path
    resolved_engine = "vieneu" if (engine == "vieneu" or str(voice).startswith("vieneu:")) else "edge"
    fallback_voice = (
        _gender_fallback_edge_voice(voice, target_language)
        if resolved_engine == "vieneu"
        else default_voice_for_language(target_language)
    )

    valid_segs: list[dict[str, Any]] = []
    for seg in segments:
        txt = " ".join(str(seg.get("text") or "").strip().split())
        if not txt:
            continue
        start = max(0.0, float(seg.get("start") or 0.0))
        end = max(start + 0.2, float(seg.get("end") or (start + 1.0)))
        valid_segs.append({"start": start, "end": end, "text": txt})

    valid_segs.sort(key=lambda s: s["start"])
    if not valid_segs:
        raise TTSError("No subtitle segments with text available for voiceover")

    with tempfile.TemporaryDirectory(prefix="tts_vo_") as tmp_dir:
        work_dir = Path(tmp_dir)
        seg_audio_paths: list[tuple[Path, bool]] = []  # (path, is_vieneu_raw)

        vieneu_tts = _get_vieneu_instance() if resolved_engine == "vieneu" else None
        if resolved_engine == "vieneu" and vieneu_tts is not None:
            preset_voice = _resolve_vieneu_preset_voice(vieneu_tts, voice)
            for idx, seg in enumerate(valid_segs):
                wav_out = work_dir / f"seg_{idx:04d}.wav"
                ok = _synthesize_vieneu_segment_wav(vieneu_tts, seg["text"], preset_voice, wav_out)
                if ok:
                    seg_audio_paths.append((wav_out, True))
                else:
                    mp3_bytes = _run_coro_sync(
                        _synthesize_with_retry_async(
                            text=seg["text"],
                            voice=fallback_voice,
                            rate_pct=rate_pct,
                            pitch_hz=pitch_hz,
                            fallback_voice=default_voice_for_language(target_language),
                        )
                    )
                    mp3_out = work_dir / f"seg_{idx:04d}.mp3"
                    mp3_out.write_bytes(mp3_bytes)
                    seg_audio_paths.append((mp3_out, False))
        else:
            edge_voice = fallback_voice if resolved_engine == "vieneu" else voice

            async def _batch_synthesize() -> list[Path]:
                sem = asyncio.Semaphore(max(1, min(8, max_concurrency)))

                async def _one(idx: int, txt: str) -> Path:
                    async with sem:
                        mp3_bytes = await _synthesize_with_retry_async(
                            text=txt,
                            voice=edge_voice,
                            rate_pct=rate_pct,
                            pitch_hz=pitch_hz,
                            fallback_voice=default_voice_for_language(target_language),
                        )
                        out_mp3 = work_dir / f"seg_{idx:04d}.mp3"
                        out_mp3.write_bytes(mp3_bytes)
                        return out_mp3

                tasks = [_one(i, s["text"]) for i, s in enumerate(valid_segs)]
                return await asyncio.gather(*tasks)

            mp3_paths: list[Path] = _run_coro_sync(_batch_synthesize())
            seg_audio_paths = [(p, False) for p in mp3_paths]

        timeline = bytearray()
        cursor_sample = 0

        for idx, (seg, (audio_path, is_vieneu_raw)) in enumerate(zip(valid_segs, seg_audio_paths)):
            seg_rate = rate_pct if is_vieneu_raw else 0
            seg_pitch = pitch_hz if is_vieneu_raw else 0
            pcm = _decode_audio_to_pcm(
                audio_path,
                ffmpeg_bin=ffmpeg_bin,
                atempo=1.0,
                rate_pct=seg_rate,
                pitch_hz=seg_pitch,
            )
            if not pcm:
                continue
            dur = len(pcm) / (SAMPLE_RATE * BYTES_PER_SAMPLE)

            if idx + 1 < len(valid_segs):
                available_sec = max(0.35, valid_segs[idx + 1]["start"] - seg["start"] - 0.04)
            else:
                available_sec = max(dur, (seg["end"] - seg["start"]) + 1.5)

            if dur > available_sec:
                atempo = min(1.35, dur / available_sec)
                if atempo > 1.02:
                    pcm = _decode_audio_to_pcm(
                        audio_path,
                        ffmpeg_bin=ffmpeg_bin,
                        atempo=atempo,
                        rate_pct=seg_rate,
                        pitch_hz=seg_pitch,
                    )

            # Ensure even byte alignment for s16le
            if len(pcm) % BYTES_PER_SAMPLE != 0:
                pcm = pcm[: -(len(pcm) % BYTES_PER_SAMPLE)]

            place_sample = max(round(seg["start"] * SAMPLE_RATE), cursor_sample)
            if place_sample > cursor_sample:
                gap_bytes = (place_sample - cursor_sample) * BYTES_PER_SAMPLE
                timeline.extend(b"\x00" * gap_bytes)
                cursor_sample = place_sample

            timeline.extend(pcm)
            cursor_sample += len(pcm) // BYTES_PER_SAMPLE

        if not timeline:
            raise TTSError("Voiceover assembly produced empty audio")

        with wave.open(str(output_wav_path), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(BYTES_PER_SAMPLE)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(timeline)

    logger.info(
        "Voiceover WAV generated: %s (%.1fs, %d segments, engine=%s, voice=%s)",
        output_wav_path.name,
        cursor_sample / SAMPLE_RATE,
        len(valid_segs),
        resolved_engine,
        voice,
    )
    return output_wav_path
