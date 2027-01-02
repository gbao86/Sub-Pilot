"""Free, unlimited AI Voiceover / Movie Narration using Microsoft Edge Neural TTS (edge-tts)."""

import array
import asyncio
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import logging
from pathlib import Path
import re
import subprocess
import tempfile
from typing import Any, Optional
import unicodedata
import wave

from backend.core.config import get_settings

logger = logging.getLogger(__name__)

SAMPLE_RATE = 24000
VIENEU_SAMPLE_RATE = 48000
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

_VIENEU_LEGACY_ALIASES: dict[str, str] = {
    "doan": "Thục Đoan",
    "ngoc": "Ngọc Huyền",
    "ly": "Trúc Ly",
    "binh": "Thanh Bình",
    "tuyen": "Phạm Tuyên",
    "vinh": "Xuân Vĩnh",
}


def _normalize_vi_key(text: str) -> str:
    """Normalize Vietnamese text to lowercase ASCII alphanumerics for fuzzy voice matching."""
    cleaned = (text or "").replace("đ", "d").replace("Đ", "d")
    decomposed = unicodedata.normalize("NFKD", cleaned)
    ascii_only = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", " ", ascii_only.lower()).strip()


VIENEU_VOICE_CATALOG: list[dict[str, Any]] = [
    # Female voices first & clearly labeled
    {
        "id": "vieneu:Trúc Ly",
        "name": "Trúc Ly (Nữ Bắc · Tự nhiên ⭐)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ trẻ trung, tự nhiên · Hợp review & video ngắn",
        "style_en": "Young natural Northern female · Great for shorts & reviews",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Ngọc Huyền",
        "name": "Ngọc Huyền (Nữ Bắc · Dịu dàng ⭐)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Bắc · Tự nhiên, truyền cảm",
        "style_en": "Natural expressive Northern female",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Thục Đoan",
        "name": "Thục Đoan (Nữ Nam · Kể chuyện)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Nam · Dịu dàng, hợp kể chuyện",
        "style_en": "Soft Southern female · Storytelling",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Mỹ Duyên",
        "name": "Mỹ Duyên (Nữ Nam · Đọc truyện)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Nam · Ngọt ngào, đọc truyện",
        "style_en": "Warm Southern female · Audiobook & story",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Đoan Trang",
        "name": "Đoan Trang (Nữ Bắc · Tự nhiên)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Bắc · Rõ chữ, mượt mà",
        "style_en": "Clear smooth Northern female",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Quỳnh Anh",
        "name": "Quỳnh Anh (Nữ Bắc · Đọc truyện)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Bắc · Nhẹ nhàng, tình cảm",
        "style_en": "Gentle Northern female · Emotional narration",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Mai Anh",
        "name": "Mai Anh (Nữ Bắc · Tin tức ⭐)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Bắc · Sắc nét, chuyên nghiệp",
        "style_en": "Crisp professional Northern female · News",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Thùy Dung",
        "name": "Thùy Dung (Nữ Nam · Tin tức ⭐)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Nam · Rõ ràng, dứt khoát",
        "style_en": "Clear Southern female · News & recap",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Ngọc Linh",
        "name": "Ngọc Linh (Nữ Bắc · Kể chuyện)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Bắc · Ấm áp, kể chuyện",
        "style_en": "Warm Northern female · Storytelling",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Ngọc Trân",
        "name": "Ngọc Trân (Nữ Trung · Tự nhiên ⭐)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Trung · Gần gũi, tự nhiên",
        "style_en": "Natural Central Vietnamese female",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Kim Thanh",
        "name": "Kim Thanh (Nữ Nam · Đọc truyện)",
        "gender": "female",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nữ miền Nam · Truyền cảm",
        "style_en": "Expressive Southern female · Storytelling",
        "is_multilingual": False,
    },
    # Male voices
    {
        "id": "vieneu:Adam bựa",
        "name": "Adam Bựa (Nam Bắc · Review giải trí ⭐)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Sôi nổi, hợp review phim giải trí",
        "style_en": "Energetic Northern male · Entertaining movie recap",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Thiện Minh",
        "name": "Thiện Minh (Nam Bắc · Kể chuyện ⭐)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Truyền cảm, kể chuyện",
        "style_en": "Expressive Northern male · Storytelling",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Thiền Tâm Đức",
        "name": "Thiền Tâm Đức (Nam Bắc · Trầm ấm ⭐)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Trầm sâu, hợp phim & triết lý",
        "style_en": "Deep calm Northern male · Cinema & philosophy",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Thái Sơn",
        "name": "Thái Sơn (Nam Nam · Kể chuyện)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Nam · Gần gũi, hợp review",
        "style_en": "Warm Southern male · Storytelling & review",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Thanh Bình",
        "name": "Thanh Bình (Nam Bắc · Kể chuyện)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Rõ chữ, kể chuyện",
        "style_en": "Clear Northern male · Storytelling",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Phạm Tuyên",
        "name": "Phạm Tuyên (Nam Bắc · Tự nhiên)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Tự nhiên, mạch lạc",
        "style_en": "Natural articulate Northern male",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Quang Sơn",
        "name": "Quang Sơn (Nam Trung · Tự nhiên ⭐)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Trung · Ấm áp, tự nhiên",
        "style_en": "Warm natural Central Vietnamese male",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Đức Trí",
        "name": "Đức Trí (Nam Nam · Đọc truyện)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Nam · Mượt mà, đọc truyện",
        "style_en": "Smooth Southern male · Audiobook & story",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Hải Đăng",
        "name": "Hải Đăng (Nam Bắc · Tự nhiên ⭐)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Điềm đạm, chuẩn xác",
        "style_en": "Calm accurate Northern male",
        "is_multilingual": False,
    },
    {
        "id": "vieneu:Minh Đức",
        "name": "Minh Đức (Nam Bắc · Tin tức)",
        "gender": "male",
        "locale": "vi-VN",
        "languages": ["vi", "en"],
        "engine": "vieneu",
        "style_vi": "Nam miền Bắc · Dứt khoát, tin tức",
        "style_en": "Crisp Northern male · News style",
        "is_multilingual": False,
    },
]


def voice_sample_slug(voice_id: str) -> str:
    """Return URL-safe slug for a VieNeu voice sample MP3 (e.g. 'vieneu:Trúc Ly' -> 'truc-ly')."""
    raw = voice_id.split(":", 1)[1].strip() if ":" in (voice_id or "") else (voice_id or "").strip()
    return _normalize_vi_key(raw).replace(" ", "-")


for _vv in VIENEU_VOICE_CATALOG:
    _vv["sample_url"] = f"/voice-samples/{voice_sample_slug(_vv['id'])}.mp3"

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


_FEMALE_NAME_TOKENS: tuple[str, ...] = (
    "mai anh",
    "quynh anh",
    "thuy dung",
    "kim thanh",
    "ngoc",
    "doan",
    "ly",
    "duyen",
    "trang",
    "linh",
    "tran",
    "huyen",
)


def _expected_gender_for_voice(voice_id: str) -> Optional[str]:
    """Infer 'female' or 'male' for a voice ID via catalog, legacy aliases, or name tokens."""
    raw = voice_id.split(":", 1)[1].strip() if ":" in (voice_id or "") else (voice_id or "").strip()
    norm = _normalize_vi_key(raw)
    if not norm:
        return None
    if norm in _VIENEU_LEGACY_ALIASES:
        norm = _normalize_vi_key(_VIENEU_LEGACY_ALIASES[norm])
    for v in VIENEU_VOICE_CATALOG:
        vid_raw = v["id"].split(":", 1)[1] if ":" in v["id"] else v["id"]
        if _normalize_vi_key(vid_raw) == norm or _normalize_vi_key(v["id"]) == _normalize_vi_key(voice_id):
            return v.get("gender")
    for v in VOICE_CATALOG:
        if _normalize_vi_key(v["id"]) == _normalize_vi_key(voice_id):
            return v.get("gender")
    tokens = norm.split()
    for tok in _FEMALE_NAME_TOKENS:
        if " " in tok:
            if tok in norm:
                return "female"
        elif tok in tokens:
            return "female"
    return None


def _gender_fallback_edge_voice(voice_id: str, target_language: str = "vi") -> str:
    if _expected_gender_for_voice(voice_id) == "female":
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
        "192k",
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


def _desc_matches_gender(norm_desc: str, expected_gender: str) -> bool:
    tokens = norm_desc.split()
    if expected_gender == "female":
        return "nu" in tokens
    if expected_gender == "male":
        return "nam" in tokens
    return False


def _resolve_vieneu_preset_voice(tts: Any, voice_id: str) -> Any:
    """Accent-insensitive, gender-safe match of `vieneu:<name>` against VieNeu presets."""
    raw = voice_id.split(":", 1)[1].strip() if ":" in (voice_id or "") else (voice_id or "").strip()
    norm = _normalize_vi_key(raw)
    if not norm:
        return None

    expected_gender = _expected_gender_for_voice(voice_id)
    if norm in _VIENEU_LEGACY_ALIASES:
        target_raw = _VIENEU_LEGACY_ALIASES[norm]
        target_norm = _normalize_vi_key(target_raw)
    else:
        target_raw = raw
        target_norm = norm

    try:
        presets = tts.list_preset_voices() or []
    except Exception:
        presets = []

    normalized_entries: list[tuple[str, str, str, str]] = []
    for entry in presets:
        if isinstance(entry, (tuple, list)) and len(entry) >= 2:
            desc, vid = str(entry[0]), str(entry[1])
        else:
            desc, vid = str(entry), str(entry)
        normalized_entries.append((desc, vid, _normalize_vi_key(vid), _normalize_vi_key(desc)))

    best_vid: Optional[str] = None

    # 1. Exact ID or exact normalized ID match
    for _desc, vid, norm_vid, _norm_desc in normalized_entries:
        if vid == target_raw or norm_vid == target_norm:
            best_vid = vid
            break

    # 2. Whole-word token or substring match on normalized ID (preferring same gender)
    if best_vid is None:
        id_candidates: list[tuple[str, str]] = []
        for _desc, vid, norm_vid, norm_desc in normalized_entries:
            if target_norm in norm_vid.split() or target_norm in norm_vid:
                id_candidates.append((vid, norm_desc))
        if id_candidates:
            if expected_gender:
                same_gender = [vid for vid, nd in id_candidates if _desc_matches_gender(nd, expected_gender)]
                if same_gender:
                    best_vid = same_gender[0]
            if best_vid is None:
                best_vid = id_candidates[0][0]

    # 3. Substring match on normalized description restricted to same gender when known
    if best_vid is None:
        for _desc, vid, _norm_vid, norm_desc in normalized_entries:
            if target_norm in norm_desc and (
                not expected_gender or _desc_matches_gender(norm_desc, expected_gender)
            ):
                best_vid = vid
                break

    # 4. Gender safety net: never let a female request silently fall back to a male default
    if best_vid is None and expected_gender:
        for _desc, vid, _norm_vid, norm_desc in normalized_entries:
            if _desc_matches_gender(norm_desc, expected_gender):
                best_vid = vid
                logger.warning(
                    "VieNeu preset '%s' not found; falling back to same-gender preset '%s'",
                    voice_id,
                    best_vid,
                )
                break

    if best_vid is not None:
        try:
            preset = tts.get_preset_voice(best_vid)
            logger.info("Resolved VieNeu preset voice '%s' -> '%s'", voice_id, best_vid)
            return preset
        except Exception as exc:
            logger.warning("Failed to load VieNeu preset '%s': %s", best_vid, exc)
    try:
        preset = tts.get_preset_voice(target_raw)
        logger.info("Resolved VieNeu preset voice '%s' -> '%s' (direct)", voice_id, target_raw)
        return preset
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
        try:
            audio = tts.infer(**kwargs, temperature=0.68, top_p=0.92)
        except TypeError:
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


def _trim_pcm_silence(
    pcm: bytes,
    sample_rate: int,
    threshold: int = 260,
    pad_ms: int = 15,
) -> bytes:
    """Strip leading/trailing silence from 16-bit mono PCM while preserving a small natural pad."""
    if len(pcm) < BYTES_PER_SAMPLE * 2:
        return pcm
    even_len = len(pcm) - (len(pcm) % BYTES_PER_SAMPLE)
    samples = array.array("h")
    samples.frombytes(pcm[:even_len])
    first = -1
    last = -1
    for i, s in enumerate(samples):
        if s >= threshold or s <= -threshold:
            if first == -1:
                first = i
            last = i
    if first == -1:
        return pcm
    pad = max(0, int(sample_rate * pad_ms / 1000))
    start_idx = max(0, first - pad)
    end_idx = min(len(samples), last + pad + 1)
    return samples[start_idx:end_idx].tobytes()


def _decode_audio_to_pcm(
    audio_path: Path,
    ffmpeg_bin: str,
    atempo: float = 1.0,
    rate_pct: int = 0,
    pitch_hz: int = 0,
    sample_rate: int = SAMPLE_RATE,
) -> bytes:
    """Decode MP3/WAV to mono s16le PCM at `sample_rate` with optional speed/pitch adjustments."""
    filters: list[str] = []
    if pitch_hz != 0:
        # Map pitch_hz (-15..+15) to gentle pitch ratio (0.85..1.15)
        pitch_ratio = max(0.80, min(1.25, 1.0 + (pitch_hz * 0.01)))
        filters.append(f"asetrate={sample_rate}*{pitch_ratio:.4f}")
        filters.append(f"aresample={sample_rate}")
        filters.append(f"atempo={max(0.5, min(2.0, 1.0 / pitch_ratio)):.4f}")

    total_tempo = max(0.5, min(2.0, (1.0 + (rate_pct / 100.0)) * atempo))
    if abs(total_tempo - 1.0) > 0.02:
        filters.append(f"atempo={total_tempo:.3f}")

    cmd = [ffmpeg_bin, "-v", "error", "-i", str(audio_path)]
    if filters:
        cmd.extend(["-af", ",".join(filters)])
    cmd.extend(["-f", "s16le", "-ac", "1", "-ar", str(sample_rate), "pipe:1"])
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
        out_sample_rate = (
            VIENEU_SAMPLE_RATE if (resolved_engine == "vieneu" and vieneu_tts is not None) else SAMPLE_RATE
        )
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
            seg_rate = rate_pct if (is_vieneu_raw and abs(rate_pct) >= 3) else 0
            seg_pitch = pitch_hz if is_vieneu_raw else 0
            pcm = _decode_audio_to_pcm(
                audio_path,
                ffmpeg_bin=ffmpeg_bin,
                atempo=1.0,
                rate_pct=seg_rate,
                pitch_hz=seg_pitch,
                sample_rate=out_sample_rate,
            )
            if not pcm:
                continue
            pcm = _trim_pcm_silence(pcm, out_sample_rate)
            dur = len(pcm) / (out_sample_rate * BYTES_PER_SAMPLE)

            actual_start = max(seg["start"], cursor_sample / out_sample_rate)
            if idx + 1 < len(valid_segs):
                available_sec = max(0.30, valid_segs[idx + 1]["start"] - actual_start - 0.03)
            else:
                available_sec = max(dur, (seg["end"] - actual_start) + 1.5)

            overrun_grace = 0.06 if is_vieneu_raw else 0.0
            max_atempo = 1.28 if is_vieneu_raw else 1.35
            if dur > available_sec + overrun_grace:
                atempo = min(max_atempo, dur / available_sec)
                if atempo > 1.02:
                    pcm = _decode_audio_to_pcm(
                        audio_path,
                        ffmpeg_bin=ffmpeg_bin,
                        atempo=atempo,
                        rate_pct=seg_rate,
                        pitch_hz=seg_pitch,
                        sample_rate=out_sample_rate,
                    )
                    pcm = _trim_pcm_silence(pcm, out_sample_rate)

            # Ensure even byte alignment for s16le
            if len(pcm) % BYTES_PER_SAMPLE != 0:
                pcm = pcm[: -(len(pcm) % BYTES_PER_SAMPLE)]

            place_sample = max(round(seg["start"] * out_sample_rate), cursor_sample)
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
            wf.setframerate(out_sample_rate)
            wf.writeframes(timeline)

    logger.info(
        "Voiceover WAV generated: %s (%.1fs, %dHz, %d segments, engine=%s, voice=%s)",
        output_wav_path.name,
        cursor_sample / out_sample_rate,
        out_sample_rate,
        len(valid_segs),
        resolved_engine,
        voice,
    )
    return output_wav_path
