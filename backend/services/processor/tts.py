"""Free, unlimited AI Voiceover / Movie Narration using Microsoft Edge Neural TTS (edge-tts)."""

import asyncio
from concurrent.futures import ThreadPoolExecutor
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


def list_voices(lang: Optional[str] = None) -> list[dict[str, Any]]:
    """Return curated voices; when filtered by language, place native voices before multilingual."""
    if lang not in ("vi", "en"):
        return list(VOICE_CATALOG)
    filtered = [v for v in VOICE_CATALOG if lang in v["languages"]]
    return sorted(filtered, key=lambda v: (1 if v["is_multilingual"] else 0))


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


def _decode_mp3_to_pcm(
    mp3_path: Path,
    ffmpeg_bin: str,
    atempo: float = 1.0,
) -> bytes:
    cmd = [ffmpeg_bin, "-v", "error", "-i", str(mp3_path)]
    if atempo > 1.02:
        cmd.extend(["-af", f"atempo={atempo:.3f}"])
    cmd.extend(["-f", "s16le", "-ac", "1", "-ar", str(SAMPLE_RATE), "pipe:1"])
    try:
        res = subprocess.run(cmd, capture_output=True, check=True)
    except FileNotFoundError as exc:
        raise TTSError(f"FFmpeg binary '{ffmpeg_bin}' not found.") from exc
    except subprocess.CalledProcessError as exc:
        stderr = (exc.stderr or b"").decode("utf-8", errors="ignore").strip()
        raise TTSError(f"FFmpeg PCM decode failed for {mp3_path.name}: {stderr}") from exc
    return res.stdout


def synthesize_segments_voiceover(
    segments: list[dict[str, Any]],
    output_wav_path: Path,
    voice: str,
    target_language: str = "vi",
    rate_pct: int = 0,
    pitch_hz: int = 0,
    ffmpeg_path: Optional[str] = None,
    max_concurrency: int = 5,
) -> Path:
    """Generate a single non-overlapping 24kHz mono WAV voiceover aligned to subtitle timestamps."""
    output_wav_path = Path(output_wav_path)
    output_wav_path.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg_bin = ffmpeg_path or get_settings().ffmpeg_path
    fallback_voice = default_voice_for_language(target_language)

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

        async def _batch_synthesize() -> list[Path]:
            sem = asyncio.Semaphore(max(1, min(8, max_concurrency)))

            async def _one(idx: int, txt: str) -> Path:
                async with sem:
                    mp3_bytes = await _synthesize_with_retry_async(
                        text=txt,
                        voice=voice,
                        rate_pct=rate_pct,
                        pitch_hz=pitch_hz,
                        fallback_voice=fallback_voice,
                    )
                    out_mp3 = work_dir / f"seg_{idx:04d}.mp3"
                    out_mp3.write_bytes(mp3_bytes)
                    return out_mp3

            tasks = [_one(i, s["text"]) for i, s in enumerate(valid_segs)]
            return await asyncio.gather(*tasks)

        mp3_paths: list[Path] = _run_coro_sync(_batch_synthesize())

        timeline = bytearray()
        cursor_sample = 0

        for idx, (seg, mp3_path) in enumerate(zip(valid_segs, mp3_paths)):
            pcm = _decode_mp3_to_pcm(mp3_path, ffmpeg_bin=ffmpeg_bin, atempo=1.0)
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
                    pcm = _decode_mp3_to_pcm(mp3_path, ffmpeg_bin=ffmpeg_bin, atempo=atempo)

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
        "Voiceover WAV generated: %s (%.1fs, %d segments, voice=%s)",
        output_wav_path.name,
        cursor_sample / SAMPLE_RATE,
        len(valid_segs),
        voice,
    )
    return output_wav_path
