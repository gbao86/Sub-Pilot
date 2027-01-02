"""Generate static 48kHz MP3 sample clips for every curated VieNeu-TTS v3 Turbo voice."""

import argparse
import logging
from pathlib import Path
import sys
import tempfile

from backend.services.processor.tts import (
    VIENEU_VOICE_CATALOG,
    _get_vieneu_instance,
    _resolve_vieneu_preset_voice,
    _synthesize_vieneu_segment_wav,
    encode_wav_to_mp3,
    voice_sample_slug,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger(__name__)

SAMPLE_TEXT = "Xin chào, đây là giọng đọc AI tự nhiên trên Sub-Pilot. Chúc bạn tạo được những video thật cuốn hút!"


def generate_all_samples(out_dir: Path, text: str = SAMPLE_TEXT) -> int:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    tts = _get_vieneu_instance()
    if tts is None:
        logger.error("VieNeu-TTS engine is not available on this runtime.")
        return 1

    failed: list[str] = []
    with tempfile.TemporaryDirectory(prefix="vieneu_samples_") as tmp_dir:
        tmp = Path(tmp_dir)
        for entry in VIENEU_VOICE_CATALOG:
            voice_id = str(entry["id"])
            slug = voice_sample_slug(voice_id)
            out_mp3 = out_dir / f"{slug}.mp3"
            tmp_wav = tmp / f"{slug}.wav"

            preset_voice = _resolve_vieneu_preset_voice(tts, voice_id)
            if preset_voice is None:
                logger.error("Could not resolve preset for %s", voice_id)
                failed.append(voice_id)
                continue

            ok = _synthesize_vieneu_segment_wav(tts, text, preset_voice, tmp_wav)
            if not ok:
                logger.error("Synthesis failed for %s", voice_id)
                failed.append(voice_id)
                continue

            encode_wav_to_mp3(tmp_wav, out_mp3)
            size_kb = out_mp3.stat().st_size / 1024
            logger.info("Generated %s (%.1f KB) for %s", out_mp3.name, size_kb, voice_id)

    if failed:
        logger.error("Failed to generate %d sample(s): %s", len(failed), failed)
        return 1

    logger.info("Successfully generated all %d VieNeu-TTS voice samples in %s", len(VIENEU_VOICE_CATALOG), out_dir)
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate static VieNeu-TTS voice sample MP3 files.")
    parser.add_argument("--out-dir", default="frontend/public/voice-samples", help="Output directory for MP3 files")
    parser.add_argument("--text", default=SAMPLE_TEXT, help="Sample text to synthesize")
    args = parser.parse_args()
    return generate_all_samples(Path(args.out_dir), args.text)


if __name__ == "__main__":
    sys.exit(main())
