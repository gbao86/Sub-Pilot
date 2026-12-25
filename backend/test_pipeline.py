"""Milestone 1 CLI test script: takes 1 Douyin URL and outputs final.mp4 + captions.json.

Usage:
    python -m backend.test_pipeline "https://v.douyin.com/xxxx/" --lang vi --hardsub box_overlay
    python -m backend.test_pipeline --local-video sample.mp4 --lang en --hardsub clean
"""

import argparse
import logging
from pathlib import Path
import sys

from dotenv import load_dotenv

from backend.services.pipeline import run_local_pipeline


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Douyin Auto-Edit Pipeline CLI (Milestone 1)"
    )
    parser.add_argument(
        "url",
        nargs="?",
        default=None,
        help="Douyin video URL or raw Chinese share text containing a URL.",
    )
    parser.add_argument(
        "--local-video",
        type=Path,
        default=None,
        help="Skip Module 1 download and process a local MP4 file directly.",
    )
    parser.add_argument(
        "--title",
        type=str,
        default=None,
        help="Optional original video title/context override.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=Path("output/test_run"),
        help="Directory where final.mp4 and captions.json will be written.",
    )
    parser.add_argument(
        "--lang",
        choices=["vi", "en"],
        default="vi",
        help="Target output language for subtitles and captions (default: vi).",
    )
    parser.add_argument(
        "--hardsub",
        choices=["box_overlay", "blur", "clean"],
        default="box_overlay",
        help="Hardsub overlay mode (default: box_overlay).",
    )
    parser.add_argument(
        "--preset",
        type=str,
        default="default",
        help="Style preset key from styles.json (default: default).",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="Enable DEBUG logging.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    load_dotenv()
    args = parse_args(argv)

    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )

    if not args.url and not args.local_video:
        print("Error: Provide either a Douyin URL or --local-video <path>.", file=sys.stderr)
        return 2

    try:
        result = run_local_pipeline(
            source_url=args.url,
            output_dir=args.output_dir,
            target_language=args.lang,
            hardsub_mode=args.hardsub,
            preset_name=args.preset,
            local_video_path=args.local_video,
            source_title_override=args.title,
        )
    except Exception as exc:
        logging.getLogger(__name__).exception("Pipeline failed: %s", exc)
        return 1

    print("\n=== Pipeline Completed ===")
    print(f"Provider used    : {result.provider_used}")
    print(f"Whisper model    : {result.whisper_model_used or 'N/A'}")
    print(f"Translator used  : {result.translator_used or 'N/A'} ({result.translator_model_used or 'N/A'})")
    print(f"Detected lang    : {result.detected_language or 'unknown'}")
    print(f"Target lang      : {result.target_language}")
    print(f"Segments count   : {len(result.translated_segments)}")
    print(f"Final video      : {result.final_video_path.resolve()}")
    print(f"Captions JSON    : {result.captions_json_path.resolve()}")
    if result.caption_options:
        print("\nGenerated Captions:")
        for idx, cap in enumerate(result.caption_options, start=1):
            print(f"  {idx}. {cap}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
