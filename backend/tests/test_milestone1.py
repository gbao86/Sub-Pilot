"""Unit tests verifying Milestone 1 core pipeline requirements."""

from pathlib import Path
from typing import Any, Optional
import pytest

from backend.services.downloaders.base import BaseDownloader, DownloaderError, VideoInfo
from backend.services.downloaders.manager import DownloaderManager, sanitize_url
from backend.services.downloaders.providers.zsangtao import ZsangtaoDownloader
from backend.services.processor.editor import (
    VideoProbeInfo,
    build_ffmpeg_render_command,
    escape_ffmpeg_filter_path,
)
from backend.services.processor.subtitle import generate_ass_subtitles, wrap_subtitle_text
from backend.services.processor.translator import (
    BaseTranslator,
    TargetLanguage,
    TranslationError,
    TranslationResult,
    TranslatorManager,
    build_translation_prompt,
    remap_translations_1to1,
)


def test_modal_isolation_principle() -> None:
    """CRITICAL: backend/services/ and backend/core/ must NEVER import modal."""
    backend_root = Path(__file__).resolve().parent.parent
    for folder in (backend_root / "core", backend_root / "services"):
        for py_file in folder.rglob("*.py"):
            content = py_file.read_text(encoding="utf-8")
            assert "import modal" not in content, f"Forbidden modal import in {py_file}"
            assert "from modal" not in content, f"Forbidden modal import in {py_file}"


def test_url_sanitizer_strips_chinese_share_text() -> None:
    raw = "8.72 复制打开抖音，看看【测试账号】的作品 https://v.douyin.com/iRNBho6u/ 复制此链接，打开Dou音搜索！"
    assert sanitize_url(raw) == "https://v.douyin.com/iRNBho6u/"

    raw_punct = "Check this out (https://www.douyin.com/video/7321000000000000000)。"
    assert sanitize_url(raw_punct) == "https://www.douyin.com/video/7321000000000000000"

    with pytest.raises(ValueError):
        sanitize_url("không có link nào ở đây")


def test_downloader_manager_fallback_chain() -> None:
    class FailingProvider(BaseDownloader):
        name = "failing"

        def extract(self, url: str) -> VideoInfo:
            raise DownloaderError("simulated outage")

    class WorkingProvider(BaseDownloader):
        name = "working"

        def extract(self, url: str) -> VideoInfo:
            return VideoInfo(
                video_url="https://cdn.example.com/hd.mp4",
                title="Test Douyin",
                provider=self.name,
            )

    manager = DownloaderManager(providers=[FailingProvider(), WorkingProvider()])
    info = manager.extract("分享视频 https://v.douyin.com/abc123/")
    assert info.provider == "working"
    assert info.video_url == "https://cdn.example.com/hd.mp4"


def test_zsangtao_html_parser_prefers_hd_mp4() -> None:
    html = """
    <html>
      <body>
        <h2 class="title">搞笑日常</h2>
        <a href="https://cdn.example.com/audio.mp3">Tải nhạc MP3</a>
        <a href="https://cdn.example.com/sd.mp4">Download MP4</a>
        <a href="https://cdn.example.com/hd1080.mp4">Download Video HD (Không Logo)</a>
      </body>
    </html>
    """
    dl = ZsangtaoDownloader(cooldown_seconds=0)
    info = dl._parse_html_links(html)
    assert info.video_url == "https://cdn.example.com/hd1080.mp4"
    assert info.audio_url == "https://cdn.example.com/audio.mp3"
    assert info.title == "搞笑日常"


def test_remap_translations_zero_timestamp_drift() -> None:
    original = [
        {"id": 1, "start": 0.12, "end": 2.45, "text": "你好"},
        {"id": 2, "start": 2.50, "end": 5.00, "text": "欢迎来到我的频道"},
    ]
    translated = [
        {"id": 2, "text": "Chào mừng đến với kênh của mình"},
        {"id": 1, "text": "Xin chào"},
    ]
    remapped = remap_translations_1to1(original, translated)
    assert remapped == [
        {"id": 1, "start": 0.12, "end": 2.45, "text": "Xin chào"},
        {"id": 2, "start": 2.50, "end": 5.00, "text": "Chào mừng đến với kênh của mình"},
    ]

    with pytest.raises(TranslationError):
        remap_translations_1to1(original, [{"id": 1, "text": "Missing id 2"}])


def test_translation_prompt_supports_vi_and_en() -> None:
    segs = [{"id": 1, "text": "你好世界"}]
    prompt_vi = build_translation_prompt(segs, "Title", target_language="vi")
    prompt_en = build_translation_prompt(segs, "Title", target_language="en")
    assert "Vietnamese" in prompt_vi
    assert "English" in prompt_en


def test_translator_manager_falls_back_on_quota_error() -> None:
    class FailingGemini(BaseTranslator):
        name = "gemini"

        def translate_and_caption(
            self,
            segments: list[dict[str, Any]],
            source_title: str = "",
            target_language: TargetLanguage = "vi",
            tone_prompt: Optional[str] = None,
            include_captions: bool = True,
            previous_context: Optional[list[str]] = None,
        ) -> TranslationResult:
            raise TranslationError("429 RESOURCE_EXHAUSTED")

    class WorkingGroq(BaseTranslator):
        name = "groq_llm"

        def translate_and_caption(
            self,
            segments: list[dict[str, Any]],
            source_title: str = "",
            target_language: TargetLanguage = "vi",
            tone_prompt: Optional[str] = None,
            include_captions: bool = True,
            previous_context: Optional[list[str]] = None,
        ) -> TranslationResult:
            return TranslationResult(
                segments=[{**segments[0], "text": "Xin chào"}],
                caption_options=["Cap 1 #fyp", "Cap 2 #viral", "Cap 3 #reels"],
                provider=self.name,
                target_language=target_language,
            )

    mgr = TranslatorManager(translators=[FailingGemini(), WorkingGroq()])
    res = mgr.translate_and_caption(
        [{"id": 1, "start": 0.0, "end": 1.5, "text": "你好"}],
        target_language="vi",
    )
    assert res.provider == "groq_llm"
    assert len(res.caption_options) == 3


def test_subtitle_wrapping_and_ass_generation(tmp_path: Path) -> None:
    vi_text = "Đây là một câu phụ đề tiếng Việt khá dài để kiểm tra tự động xuống dòng hợp lý"
    wrapped_vi = wrap_subtitle_text(vi_text, target_language="vi")
    assert r"\N" in wrapped_vi
    assert len(wrapped_vi.split(r"\N")) <= 2

    en_short = "This English subtitle fits under 40 chars"
    wrapped_en = wrap_subtitle_text(en_short, target_language="en")
    assert len(wrapped_en.split(r"\N")) <= 2

    ass_box = generate_ass_subtitles(
        segments=[{"id": 1, "start": 0.5, "end": 3.0, "text": "Xin chào các bạn!"}],
        output_ass_path=tmp_path / "box.ass",
        hardsub_mode="box_overlay",
        target_language="vi",
    )
    content = ass_box.read_text(encoding="utf-8")
    assert "PlayResX: 1080" in content
    assert "PlayResY: 1920" in content
    assert ",320," in content  # MarginV=320 Safe Zone
    assert ",3," in content  # BorderStyle=3 for box_overlay


def test_subtitle_preserves_manual_line_breaks(tmp_path: Path) -> None:
    # 1. Exact 2-line and 3-line preservation (including CRLF from mobile/Windows)
    assert wrap_subtitle_text("Dòng một\nDòng hai", target_language="vi") == r"Dòng một\NDòng hai"
    assert (
        wrap_subtitle_text("Dòng 1\r\nDòng 2\r\nDòng 3", target_language="vi")
        == r"Dòng 1\NDòng 2\NDòng 3"
    )

    # 2. generate_ass_subtitles writes exact manual breaks + pos override tag
    ass_path = generate_ass_subtitles(
        segments=[
            {"id": 1, "start": 0.5, "end": 3.0, "text": "Kiêm gia thương thương\nBạch lộ vi sương\nỞ bến nước kia"},
        ],
        output_ass_path=tmp_path / "manual_breaks.ass",
        hardsub_mode="box_overlay",
        target_language="vi",
        style_overrides={"pos_x_pct": 50, "pos_y_pct": 82},
    )
    ass_text = ass_path.read_text(encoding="utf-8")
    assert r"{\an5\pos(540,1574)}Kiêm gia thương thương\NBạch lộ vi sương\NỞ bến nước kia" in ass_text

    # 3. Overflowing single manual line wraps while keeping the user's explicit line break
    mixed = wrap_subtitle_text(
        "Mở đầu ngắn\nĐây là một dòng phụ đề tiếng Việt rất dài vượt quá chiều rộng khung hình video nên phải xuống dòng",
        target_language="vi",
        max_chars=34,
    )
    parts = mixed.split(r"\N")
    assert parts[0] == "Mở đầu ngắn"
    assert len(parts) >= 3


def test_transform_segments_for_video_edits() -> None:
    from backend.services.processor.subtitle import transform_segments_for_video_edits

    segs = [
        {"id": 1, "start": 0.0, "end": 1.5, "text": "Bị cắt đầu"},
        {"id": 2, "start": 1.0, "end": 4.0, "text": "Bị cắt một phần"},
        {"id": 3, "start": 4.5, "end": 6.5, "text": "Giữa video"},
        {"id": 4, "start": 8.0, "end": 10.0, "text": "Bị cắt cuối"},
    ]
    out = transform_segments_for_video_edits(
        segs,
        {"trim_start": 2.0, "trim_end": 7.0, "speed": 2.0},
    )
    assert len(out) == 2
    assert out[0]["text"] == "Bị cắt một phần"
    assert out[0]["start"] == 0.0
    assert out[0]["end"] == 1.0  # (4.0 - 2.0) / 2.0
    assert out[1]["text"] == "Giữa video"
    assert out[1]["start"] == 1.25  # (4.5 - 2.0) / 2.0
    assert out[1]["end"] == 2.25  # (6.5 - 2.0) / 2.0


def test_ass_custom_colors_uppercase_and_text_overlays(tmp_path: Path) -> None:
    ass_path = generate_ass_subtitles(
        segments=[{"id": 1, "start": 0.5, "end": 2.5, "text": "xin chào"}],
        output_ass_path=tmp_path / "styled_overlays.ass",
        hardsub_mode="clean",
        target_language="vi",
        style_overrides={
            "text_color": "#FFD400",
            "outline_color": "#112233",
            "outline_width": 4.5,
            "italic": True,
            "uppercase": True,
            "text_overlays": [
                {
                    "id": "ov1",
                    "text": "Review Phim Hay\nTập 1",
                    "pos_x_pct": 50,
                    "pos_y_pct": 10,
                    "font_size": 42,
                    "color": "#FFFFFF",
                    "bg_color": "#D94A27",
                    "bg_opacity": 85,
                    "bold": True,
                    "start": 0,
                    "end": 5,
                }
            ],
        },
        play_res_x=1080,
        play_res_y=1920,
    )
    content = ass_path.read_text(encoding="utf-8")
    assert "XIN CHÀO" in content
    assert "&H0000D4FF" in content  # ASS BGR for #FFD400
    assert "&H00332211" in content  # ASS BGR for #112233
    assert "Style: Overlay_0," in content
    assert "Dialogue: 1," in content
    assert r"{\an5\pos(540,192)}Review Phim Hay\NTập 1" in content


def test_ffmpeg_render_command_with_capcut_video_edits(tmp_path: Path) -> None:
    inp = tmp_path / "in.mp4"
    ass = tmp_path / "sub.ass"
    out = tmp_path / "final.mp4"

    cmd = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="box_overlay",
        probe=VideoProbeInfo(width=1920, height=1080, fps=30.0, audio_codec="aac"),
        video_edits={
            "trim_start": 1.5,
            "trim_end": 12.0,
            "speed": 1.25,
            "flip_h": True,
            "rotate": 90,
            "zoom": 1.15,
            "brightness": 0.08,
            "contrast": 1.12,
            "saturation": 1.2,
            "output_aspect": "9:16",
            "aspect_fit": "blur_bg",
            "video_volume": 80,
        },
    )
    assert "-filter_complex" in cmd
    fc = cmd[cmd.index("-filter_complex") + 1]
    assert "trim=start=1.500:end=12.000" in fc
    assert "setpts=(PTS-STARTPTS)/1.2500" in fc
    assert "atrim=start=1.500:end=12.000" in fc
    assert "atempo=1.2500" in fc
    assert "hflip" in fc
    assert "transpose=1" in fc
    assert "eq=brightness=0.080:contrast=1.120:saturation=1.200" in fc
    assert "boxblur=24:4" in fc
    assert "volume=0.80" in fc
    assert "-c:a" in cmd and cmd[cmd.index("-c:a") + 1] == "aac"


def test_ffmpeg_render_command_flags_and_modes(tmp_path: Path) -> None:
    inp = tmp_path / "in.mp4"
    ass = tmp_path / "sub.ass"
    out = tmp_path / "final.mp4"

    # AAC audio -> copy; box_overlay -> -vf ass=...
    cmd_aac = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="box_overlay",
        probe=VideoProbeInfo(width=1080, height=1920, fps=60.0, audio_codec="aac"),
    )
    assert "-crf" in cmd_aac and cmd_aac[cmd_aac.index("-crf") + 1] == "18"
    assert "-color_primaries" in cmd_aac and "bt709" in cmd_aac
    assert "-r" not in cmd_aac  # Must NOT force -r 30
    assert "-c:a" in cmd_aac and cmd_aac[cmd_aac.index("-c:a") + 1] == "copy"

    # Non-AAC audio + blur mode -> re-encode AAC 192k + filter_complex boxblur
    cmd_blur = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="blur",
        probe=VideoProbeInfo(width=1080, height=1920, fps=30.0, audio_codec="mp3"),
    )
    assert "-filter_complex" in cmd_blur
    fc = cmd_blur[cmd_blur.index("-filter_complex") + 1]
    assert "boxblur=" in fc
    assert cmd_blur[cmd_blur.index("-c:a") + 1] == "aac"

    escaped = escape_ffmpeg_filter_path(ass)
    assert "\\" not in escaped.replace(r"\:", "").replace(r"\'", "")


def test_cli_arg_parsing() -> None:
    from backend.test_pipeline import parse_args

    args = parse_args(["https://v.douyin.com/abc/", "--lang", "en", "--hardsub", "blur"])
    assert args.url == "https://v.douyin.com/abc/"
    assert args.lang == "en"
    assert args.hardsub == "blur"


def test_model_chain_caps_at_5_backup_models() -> None:
    from backend.core.config import Settings

    chain = Settings.build_model_chain(
        "primary-model",
        "primary-model, b1, b2, b3, b4, b5, b6, b7",
        max_fallbacks=5,
    )
    assert chain == ["primary-model", "b1", "b2", "b3", "b4", "b5"]
    assert len(chain) == 6  # 1 primary + max 5 backup models


def test_gemini_translator_falls_back_across_backup_models() -> None:
    from backend.services.processor.translator import (
        GeminiTranslator,
        _TranslatedLineSchema,
        _TranslationPayloadSchema,
    )

    attempted: list[str] = []

    class StubGeminiTranslator(GeminiTranslator):
        def _call_gemini_with_retry(self, prompt: str, model_name: str) -> _TranslationPayloadSchema:
            attempted.append(model_name)
            if model_name != "b3":
                raise RuntimeError(f"simulated error on {model_name}")
            return _TranslationPayloadSchema(
                translations=[_TranslatedLineSchema(id=1, text="Xin chào")],
                caption_options=["Cap 1 #fyp", "Cap 2 #viral", "Cap 3 #reels"],
            )

    translator = StubGeminiTranslator(
        api_key="dummy",
        model="primary",
        fallback_models=["b1", "b2", "b3", "b4", "b5", "b6"],
        pacing_seconds=0.0,
    )
    assert len(translator.model_chain) == 6
    res = translator.translate_and_caption(
        [{"id": 1, "start": 0.0, "end": 1.2, "text": "你好"}],
        target_language="vi",
    )
    assert attempted == ["primary", "b1", "b2", "b3"]
    assert res.model_used == "b3"
    assert res.segments[0]["text"] == "Xin chào"


def test_groq_llm_and_whisper_model_fallback(tmp_path: Path) -> None:
    from backend.services.processor.transcriber import GroqTranscriber
    from backend.services.processor.translator import (
        GroqLLMTranslator,
        _TranslatedLineSchema,
        _TranslationPayloadSchema,
    )

    # Test Groq LLM fallback
    llm_attempts: list[str] = []

    class StubGroqLLM(GroqLLMTranslator):
        def _call_groq_model(
            self,
            prompt: str,
            model_name: str,
            include_captions: bool = True,
        ) -> _TranslationPayloadSchema:
            llm_attempts.append(model_name)
            if model_name == "m0":
                raise RuntimeError("rate limit")
            return _TranslationPayloadSchema(
                translations=[_TranslatedLineSchema(id=1, text="Hello")],
                caption_options=["C1 #a", "C2 #b", "C3 #c"],
            )

    llm = StubGroqLLM(api_key="dummy", model="m0", fallback_models=["m1", "m2"])
    res = llm.translate_and_caption(
        [{"id": 1, "start": 0.0, "end": 1.0, "text": "你好"}],
        target_language="en",
    )
    assert llm_attempts == ["m0", "m1"]
    assert res.model_used == "m1"

    # Test Groq Whisper fallback
    dummy_audio = tmp_path / "audio.mp3"
    dummy_audio.write_bytes(b"ID3")
    whisper_attempts: list[str] = []

    class StubWhisper(GroqTranscriber):
        def _call_whisper_model(self, audio_path: Path, model_name: str, language: Optional[str]) -> Any:
            whisper_attempts.append(model_name)
            if model_name == "whisper-large-v3-turbo":
                raise RuntimeError("overloaded")
            return {
                "language": "zh",
                "duration": 1.5,
                "segments": [{"start": 0.0, "end": 1.5, "text": "你好", "no_speech_prob": 0.05}],
            }

    tr = StubWhisper(
        api_key="dummy",
        model="whisper-large-v3-turbo",
        fallback_models=["whisper-large-v3"],
    )
    out = tr.transcribe(dummy_audio)
    assert whisper_attempts == ["whisper-large-v3-turbo", "whisper-large-v3"]
    assert out.model_used == "whisper-large-v3"
    assert len(out.segments) == 1


def test_multi_platform_detection_and_provider_routing() -> None:
    from backend.services.downloaders.manager import detect_source_platform
    from backend.services.downloaders.providers.ytdlp import YtDlpDownloader

    assert detect_source_platform("https://v.douyin.com/abc/") == "douyin"
    assert detect_source_platform("https://www.tiktok.com/@u/video/123") == "tiktok"
    assert detect_source_platform("https://youtube.com/shorts/xyz") == "youtube"
    assert detect_source_platform("https://youtu.be/xyz") == "youtube"
    assert detect_source_platform("https://www.facebook.com/reel/123") == "facebook"
    assert detect_source_platform("https://www.instagram.com/reel/abc/") == "instagram"
    assert detect_source_platform("https://x.com/user/status/123") == "x"

    mgr = DownloaderManager()
    yt_provs = mgr._select_providers_for_platform("https://youtube.com/shorts/xyz", "auto")
    assert len(yt_provs) == 1 and isinstance(yt_provs[0], YtDlpDownloader)

    fb_provs = mgr._select_providers_for_platform("https://example.com/v", "facebook")
    assert len(fb_provs) == 1 and isinstance(fb_provs[0], YtDlpDownloader)

    dy_provs = mgr._select_providers_for_platform("https://v.douyin.com/abc/", "douyin")
    assert dy_provs[0].name == "zsangtao"
    assert dy_provs[-1].name == "ytdlp"


def test_word_level_sync_and_silence_split() -> None:
    from backend.services.processor.transcriber import align_segments_with_words

    # Simulate Whisper segment that starts too early (0.0) and lingers too long (7.5)
    # with a 1.45s silence gap in the middle, plus a hallucinated music-only segment
    raw_segments = [
        {"start": 0.0, "end": 7.5, "text": "快把我抓走！年兽下山吃人", "no_speech_prob": 0.05},
        {"start": 8.0, "end": 12.0, "text": "谢谢观看", "no_speech_prob": 0.92},
    ]
    raw_words = [
        {"word": "快", "start": 1.20, "end": 1.35},
        {"word": "把", "start": 1.35, "end": 1.50},
        {"word": "我", "start": 1.50, "end": 1.65},
        {"word": "抓", "start": 1.65, "end": 1.80},
        {"word": "走！", "start": 1.80, "end": 2.05},
        # 1.45s silence gap here -> must split into 2 separate cues
        {"word": "年兽", "start": 3.50, "end": 3.85},
        {"word": "下山", "start": 3.85, "end": 4.20},
        {"word": "吃人", "start": 4.20, "end": 4.60},
        # Words inside hallucinated segment should be ignored
        {"word": "谢谢", "start": 8.50, "end": 9.00},
    ]

    cues, is_no_speech = align_segments_with_words(
        raw_segments=raw_segments,
        raw_words=raw_words,
        audio_duration=12.0,
    )
    assert is_no_speech is False
    assert len(cues) == 2

    # Cue 1 snapped tightly to actual speech (1.20 -> 2.15), NOT 0.0
    assert cues[0].start == pytest.approx(1.20, abs=0.01)
    assert cues[0].end == pytest.approx(2.15, abs=0.01)
    assert cues[0].text == "快把我抓走！"

    # Cue 2 snapped tightly to actual speech (3.50 -> 4.70), NOT lingering to 7.5
    assert cues[1].start == pytest.approx(3.50, abs=0.01)
    assert cues[1].end == pytest.approx(4.70, abs=0.01)
    assert cues[1].text == "年兽下山吃人"


def test_translator_auto_chunking_for_long_videos() -> None:
    calls: list[dict[str, Any]] = []

    class ChunkRecordingTranslator(BaseTranslator):
        name = "stub_chunker"

        def translate_and_caption(
            self,
            segments: list[dict[str, Any]],
            source_title: str = "",
            target_language: TargetLanguage = "vi",
            tone_prompt: Optional[str] = None,
            include_captions: bool = True,
            previous_context: Optional[list[str]] = None,
        ) -> TranslationResult:
            calls.append(
                {
                    "count": len(segments),
                    "include_captions": include_captions,
                    "has_prev_ctx": bool(previous_context),
                }
            )
            translated = [{**s, "text": f"VI_{s['id']}"} for s in segments]
            return TranslationResult(
                segments=translated,
                caption_options=["Cap 1 #a", "Cap 2 #b", "Cap 3 #c"] if include_captions else [],
                provider=self.name,
                target_language=target_language,
                model_used="stub-model",
            )

    mgr = TranslatorManager(translators=[ChunkRecordingTranslator()], max_segments_per_chunk=100)

    # Short video (100 segments) -> 1 single request
    short_segs = [{"id": i, "start": float(i), "end": float(i) + 0.8, "text": f"ZH_{i}"} for i in range(1, 101)]
    res_short = mgr.translate_and_caption(short_segs, source_title="Short", target_language="vi")
    assert len(calls) == 1
    assert calls[0] == {"count": 100, "include_captions": True, "has_prev_ctx": False}
    assert len(res_short.segments) == 100
    assert len(res_short.caption_options) == 3

    # Long 23-min video (250 segments) -> 3 chunks (100, 100, 50)
    calls.clear()
    long_segs = [{"id": i, "start": float(i), "end": float(i) + 0.8, "text": f"ZH_{i}"} for i in range(1, 251)]
    res_long = mgr.translate_and_caption(long_segs, source_title="23m Movie", target_language="vi")
    assert [c["count"] for c in calls] == [100, 100, 50]
    assert [c["include_captions"] for c in calls] == [True, False, False]
    assert [c["has_prev_ctx"] for c in calls] == [False, True, True]
    assert len(res_long.segments) == 250
    assert res_long.segments[0]["text"] == "VI_1"
    assert res_long.segments[-1]["text"] == "VI_250"
    assert res_long.segments[-1]["start"] == 250.0
    assert len(res_long.caption_options) == 3


def test_translator_adaptive_split_and_sticky_provider() -> None:
    calls: list[tuple[str, int]] = []

    class AlwaysTimeoutProvider(BaseTranslator):
        name = "slow_primary"

        def translate_and_caption(
            self,
            segments: list[dict[str, Any]],
            source_title: str = "",
            target_language: TargetLanguage = "vi",
            tone_prompt: Optional[str] = None,
            include_captions: bool = True,
            previous_context: Optional[list[str]] = None,
        ) -> TranslationResult:
            calls.append((self.name, len(segments)))
            raise TranslationError("504 DEADLINE_EXCEEDED")

    class SplitSensitiveHealthyProvider(BaseTranslator):
        name = "healthy_fallback"

        def translate_and_caption(
            self,
            segments: list[dict[str, Any]],
            source_title: str = "",
            target_language: TargetLanguage = "vi",
            tone_prompt: Optional[str] = None,
            include_captions: bool = True,
            previous_context: Optional[list[str]] = None,
        ) -> TranslationResult:
            calls.append((self.name, len(segments)))
            if len(segments) > 50:
                raise TranslationError("413 Request too large")
            return TranslationResult(
                segments=[{**s, "text": f"OK_{s['id']}"} for s in segments],
                caption_options=["C1 #a", "C2 #b", "C3 #c"] if include_captions else [],
                provider=self.name,
                target_language=target_language,
                model_used="fast-model",
            )

    mgr = TranslatorManager(
        translators=[AlwaysTimeoutProvider(), SplitSensitiveHealthyProvider()],
        max_segments_per_chunk=100,
    )
    segs = [{"id": i, "start": float(i), "end": float(i) + 0.5, "text": f"ZH_{i}"} for i in range(1, 101)]
    res = mgr.translate_and_caption(segs, source_title="Adaptive", target_language="vi")

    assert len(res.segments) == 100
    assert res.segments[0]["text"] == "OK_1"
    assert res.segments[-1]["text"] == "OK_100"
    assert res.segments[-1]["start"] == 100.0
    assert len(res.caption_options) == 3

    # Sticky provider promotion: healthy_fallback must now be first
    assert mgr.translators[0].name == "healthy_fallback"

    # Next small batch goes directly to sticky healthy_fallback without hitting slow_primary
    calls.clear()
    res2 = mgr.translate_and_caption(segs[:10], source_title="Next", target_language="vi")
    assert calls == [("healthy_fallback", 10)]
    assert len(res2.segments) == 10


def test_ass_font_metric_compensation_and_play_res(tmp_path: Path) -> None:
    from backend.core.config import get_settings
    from backend.services.processor.subtitle import (
        compute_ass_play_res,
        get_libass_font_scale_ratio,
        resolve_font_dir_for_family,
    )

    assert compute_ass_play_res(1920, 1080) == (1920, 1080)
    assert compute_ass_play_res(1280, 544) == (2541, 1080)
    assert compute_ass_play_res(1080, 1920) == (1080, 1920)
    assert compute_ass_play_res(0, 0) == (1080, 1920)

    bvp_ratio = get_libass_font_scale_ratio("Be Vietnam Pro")
    mont_ratio = get_libass_font_scale_ratio("Montserrat")
    unknown_ratio = get_libass_font_scale_ratio("NonExistentFontXYZ")
    assert bvp_ratio == pytest.approx(1.526, abs=0.01)
    assert mont_ratio == pytest.approx(1.562, abs=0.01)
    assert unknown_ratio == 1.0

    # ASS Fontsize must be compensated by OS/2 WinAscent+WinDescent / unitsPerEm
    ass_path = tmp_path / "compensated.ass"
    generate_ass_subtitles(
        segments=[{"id": 1, "start": 0.0, "end": 2.0, "text": "Hôm nay"}],
        output_ass_path=ass_path,
        hardsub_mode="blur",
        target_language="vi",
        style_overrides={
            "font_name": "Be Vietnam Pro",
            "font_size": 70,
            "pos_x_pct": 50.0,
            "pos_y_pct": 91.0,
        },
        play_res_x=2541,
        play_res_y=1080,
    )
    ass_text = ass_path.read_text(encoding="utf-8")
    assert "PlayResX: 2541" in ass_text
    assert "PlayResY: 1080" in ass_text
    assert "Style: Default,Be Vietnam Pro,107," in ass_text

    # Leaf directory resolution for non-recursive libass fontsdir
    bvp_dir = resolve_font_dir_for_family("Be Vietnam Pro")
    assert bvp_dir is not None
    assert (bvp_dir / "BeVietnamPro-Bold.ttf").exists()

    # Passing the parent presets/fonts dir should still resolve to a leaf dir containing .ttf/.otf
    cmd = build_ffmpeg_render_command(
        input_video=tmp_path / "in.mp4",
        ass_path=ass_path,
        output_video=tmp_path / "out.mp4",
        hardsub_mode="box_overlay",
        fonts_dir=get_settings().fonts_dir,
    )
    vf = cmd[cmd.index("-vf") + 1]
    assert "fontsdir=" in vf
    assert "presets/fonts/" in vf and "fontsdir=''" not in vf


def test_tts_catalog_presets_and_formatting() -> None:
    from backend.services.processor.tts import (
        NARRATION_PRESETS,
        default_voice_for_language,
        format_edge_pitch,
        format_edge_rate,
        list_voices,
    )

    vi_voices = list_voices("vi")
    en_voices = list_voices("en")
    assert len(vi_voices) >= 8
    assert len(en_voices) >= 8
    assert vi_voices[0]["is_multilingual"] is False
    assert en_voices[0]["is_multilingual"] is False
    assert default_voice_for_language("vi") == "vi-VN-NamMinhNeural"
    assert default_voice_for_language("en") == "en-US-AndrewMultilingualNeural"
    assert len(NARRATION_PRESETS) >= 4
    assert format_edge_rate(0) == "+0%"
    assert format_edge_rate(12) == "+12%"
    assert format_edge_rate(-15) == "-15%"
    assert format_edge_rate(999) == "+50%"
    assert format_edge_pitch(-6) == "-6Hz"
    assert format_edge_pitch(4) == "+4Hz"
    assert format_edge_pitch(-99) == "-20Hz"


def test_ffmpeg_render_command_with_voiceover_mixing(tmp_path: Path) -> None:
    inp = tmp_path / "in.mp4"
    ass = tmp_path / "sub.ass"
    vo = tmp_path / "voiceover.wav"
    out = tmp_path / "final.mp4"

    # Mixed ducked original audio + voiceover
    cmd_mix = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="box_overlay",
        probe=VideoProbeInfo(width=1080, height=1920, fps=30.0, audio_codec="aac"),
        voiceover_path=vo,
        original_audio_volume=0.18,
        voiceover_volume=1.0,
    )
    assert cmd_mix.count("-i") == 2
    assert str(vo) in cmd_mix
    fc_mix = cmd_mix[cmd_mix.index("-filter_complex") + 1]
    assert "amix=inputs=2:duration=first:dropout_transition=0:normalize=0" in fc_mix
    assert cmd_mix[cmd_mix.index("-c:a") + 1] == "aac"
    assert "-shortest" not in cmd_mix

    # Muted original audio -> voiceover only + -shortest
    cmd_mute = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="blur",
        probe=VideoProbeInfo(width=1080, height=1920, fps=30.0, audio_codec="aac"),
        voiceover_path=vo,
        original_audio_volume=0.0,
        voiceover_volume=1.1,
    )
    fc_mute = cmd_mute[cmd_mute.index("-filter_complex") + 1]
    assert "[1:a]volume=1.10,apad[aout]" in fc_mute
    assert "boxblur=" in fc_mute
    assert "-shortest" in cmd_mute
    assert cmd_mute[cmd_mute.index("-c:a") + 1] == "aac"


def test_tts_pitch_fallback_and_no_pitch_voice(monkeypatch: pytest.MonkeyPatch) -> None:
    import backend.services.processor.tts as tts_mod

    calls: list[tuple[str, str]] = []

    async def fake_synth(text: str, voice: str, rate_str: str, pitch_str: str) -> bytes:
        calls.append((voice, pitch_str))
        if pitch_str != "+0Hz" and voice == "fake-VoiceNoPitch":
            raise RuntimeError("close code 1006")
        return b"ID3-ok"

    monkeypatch.setattr(tts_mod, "_synthesize_edge_async", fake_synth)
    monkeypatch.setattr(tts_mod, "_NO_PITCH_VOICES", {"vi-VN-NamMinhNeural"})

    # 1. Known no-pitch voice skips straight to +0Hz
    out1 = tts_mod.synthesize_text_mp3_bytes("Xin chào", voice="vi-VN-NamMinhNeural", pitch_hz=-6)
    assert out1 == b"ID3-ok"
    assert calls == [("vi-VN-NamMinhNeural", "+0Hz")]

    # 2. Unknown voice that rejects non-zero pitch auto-falls back to +0Hz and gets cached
    calls.clear()
    out2 = tts_mod.synthesize_text_mp3_bytes("Xin chào", voice="fake-VoiceNoPitch", pitch_hz=-6)
    assert out2 == b"ID3-ok"
    assert ("fake-VoiceNoPitch", "-6Hz") in calls
    assert calls[-1] == ("fake-VoiceNoPitch", "+0Hz")
    assert "fake-VoiceNoPitch" in tts_mod._NO_PITCH_VOICES

    # Subsequent call goes straight to +0Hz without wasting retries
    calls.clear()
    out3 = tts_mod.synthesize_text_mp3_bytes("Xin chào", voice="fake-VoiceNoPitch", pitch_hz=-6)
    assert out3 == b"ID3-ok"
    assert calls == [("fake-VoiceNoPitch", "+0Hz")]


def test_bundled_fonts_catalog_and_resolution() -> None:
    from backend.api.routes.fonts import list_fonts
    from backend.services.processor.subtitle import (
        get_libass_font_scale_ratio,
        resolve_font_dir_for_family,
    )

    catalog = list_fonts()
    assert len(catalog) >= 15, f"Expected >=15 bundled fonts, got {len(catalog)}"
    for item in catalog:
        fam = item["family"]
        leaf = resolve_font_dir_for_family(fam)
        assert leaf is not None and leaf.exists(), f"Missing font dir for {fam}"
        assert any(leaf.glob("*.ttf")) or any(leaf.glob("*.otf")), f"No font files in {leaf}"
        ratio = get_libass_font_scale_ratio(fam)
        assert ratio >= 1.0, f"Invalid libass scale ratio for {fam}: {ratio}"


def test_blur_visibility_timed_vs_always(tmp_path: Path) -> None:
    from backend.services.processor.editor import build_blur_enable_expression

    # Merge adjacent gaps <= 0.08s, keep larger gaps separate
    expr = build_blur_enable_expression([(1.0, 2.0), (2.05, 3.0), (5.0, 6.2)])
    assert expr == "between(t,1.000,3.000)+between(t,5.000,6.200)"
    assert build_blur_enable_expression([]) is None

    inp = tmp_path / "in.mp4"
    ass = tmp_path / "sub.ass"
    out = tmp_path / "out.mp4"
    inp.write_bytes(b"v")
    ass.write_text("[Events]\n", encoding="utf-8")
    probe = VideoProbeInfo(width=1080, height=1920, fps=30.0, audio_codec="aac")

    # Timed mode -> overlay includes :enable='between(t,...)'
    cmd_timed = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="blur",
        probe=probe,
        blur_intervals=[(0.5, 1.8), (3.0, 4.2)],
    )
    fc_timed = cmd_timed[cmd_timed.index("-filter_complex") + 1]
    assert "boxblur=16:2" in fc_timed
    assert ":enable='between(t,0.500,1.800)+between(t,3.000,4.200)'" in fc_timed

    # Timed mode with no active cues -> omits blur completely
    cmd_empty = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="blur",
        probe=probe,
        blur_intervals=[],
    )
    fc_empty = cmd_empty[cmd_empty.index("-filter_complex") + 1]
    assert "boxblur=" not in fc_empty

    # Always-on mode (blur_intervals=None) -> keeps continuous blur without enable=
    cmd_always = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="blur",
        probe=probe,
        blur_intervals=None,
    )
    fc_always = cmd_always[cmd_always.index("-filter_complex") + 1]
    assert "boxblur=16:2" in fc_always
    assert "enable=" not in fc_always


def test_voiceover_pro_fx_and_auto_ducking(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from backend.services.processor.editor import build_voiceover_filter_chain
    from backend.services.processor import tts as tts_mod

    chain = build_voiceover_filter_chain(
        voiceover_volume=1.25,
        voice_fx="studio_warm",
        normalize=True,
        denoise=True,
        fade_in=0.5,
        fade_out=0.8,
        offset_sec=0.25,
        audio_duration_sec=10.0,
    )
    assert "highpass=f=85" in chain
    assert "bass=g=4:f=140" in chain
    assert "acompressor=" in chain
    assert "dynaudnorm=" in chain
    assert "afade=t=in:st=0:d=0.50" in chain
    assert "afade=t=out:st=9.20:d=0.80" in chain
    assert "adelay=250|250" in chain
    assert "volume=1.25,apad" in chain

    # Negative sync offset trims audio start
    neg_chain = build_voiceover_filter_chain(offset_sec=-0.4)
    assert "atrim=start=0.400,asetpts=PTS-STARTPTS" in neg_chain

    # Sidechain Auto Ducking in full FFmpeg command
    inp = tmp_path / "in.mp4"
    vo = tmp_path / "vo.mp3"
    ass = tmp_path / "sub.ass"
    out = tmp_path / "out.mp4"
    for f in (inp, vo):
        f.write_bytes(b"data")
    ass.write_text("[Events]\n", encoding="utf-8")
    cmd = build_ffmpeg_render_command(
        input_video=inp,
        ass_path=ass,
        output_video=out,
        hardsub_mode="box_overlay",
        probe=VideoProbeInfo(width=1080, height=1920, fps=30.0, audio_codec="aac", duration=12.0),
        voiceover_path=vo,
        original_audio_volume=0.2,
        voiceover_volume=1.1,
        voiceover_fx={
            "voice_fx": "broadcast",
            "normalize": True,
            "denoise": True,
            "fade_in": 0.3,
            "fade_out": 0.5,
            "offset_sec": 0.2,
            "auto_ducking": True,
        },
    )
    fc = cmd[cmd.index("-filter_complex") + 1]
    assert "sidechaincompress=" in fc
    assert "asplit=2[vo_mix][vo_sc]" in fc
    assert "equalizer=f=2800" in fc

    # Cache hash stability & differentiation
    segs = [{"start": 0.0, "end": 2.0, "text": "Xin chào"}]
    h1 = tts_mod.compute_voiceover_cache_hash(segs, "vieneu:Binh", "vieneu", 0, 0)
    h2 = tts_mod.compute_voiceover_cache_hash(segs, "vieneu:Binh", "vieneu", 0, 0)
    h3 = tts_mod.compute_voiceover_cache_hash(segs, "vieneu:Ngoc", "vieneu", 0, 0)
    assert h1 == h2 and h1 != h3

    # VieNeu voice catalog & automatic Edge-TTS fallback when vieneu is unavailable
    all_vi = tts_mod.list_voices("vi")
    assert any(v.get("engine") == "vieneu" for v in all_vi)
    assert any(v.get("engine") == "edge" for v in all_vi)
    assert tts_mod._gender_fallback_edge_voice("vieneu:Ngoc", "vi") == "vi-VN-HoaiMyNeural"
    assert tts_mod._gender_fallback_edge_voice("vieneu:Binh", "vi") == "vi-VN-NamMinhNeural"

    monkeypatch.setattr(tts_mod, "_get_vieneu_instance", lambda: None)
    called_voices: list[str] = []

    async def fake_edge(text: str, voice: str, rate_pct: int, pitch_hz: int, fallback_voice=None) -> bytes:
        called_voices.append(voice)
        return b"ID3-fake"

    monkeypatch.setattr(tts_mod, "_synthesize_with_retry_async", fake_edge)
    monkeypatch.setattr(tts_mod, "_decode_audio_to_pcm", lambda *a, **kw: b"\x00\x00" * 2400)
    out_wav = tts_mod.synthesize_segments_voiceover(
        segments=segs,
        output_wav_path=tmp_path / "vo_out.wav",
        voice="vieneu:Ngoc",
        target_language="vi",
        engine="vieneu",
    )
    assert out_wav.exists()
    assert called_voices == ["vi-VN-HoaiMyNeural"]


def test_stage_preview_voiceover_runs_and_sanitizes_errors(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from backend.services import pipeline as pipe_mod
    from backend.services.processor import tts as tts_mod

    class FakeDB:
        def __init__(self, job: dict[str, Any]) -> None:
            self.job = dict(job)

        def get_job(self, job_id: str) -> dict[str, Any]:
            return dict(self.job)

        def get_channel(self, channel_id: str) -> Optional[dict[str, Any]]:
            return None

        def update_job(self, job_id: str, updates: dict[str, Any]) -> dict[str, Any]:
            self.job.update(updates)
            return dict(self.job)

    class FakeStorage:
        def __init__(self) -> None:
            self.uploaded: list[str] = []

        def upload_file(self, path: Path, key: str, content_type: str = "") -> str:
            self.uploaded.append(key)
            return key

    base_job = {
        "id": "job-vo-1",
        "status": "WAITING_REVIEW",
        "target_language": "vi",
        "vi_segments_json": [{"id": 1, "start": 0.0, "end": 2.0, "text": "Xin chào"}],
        "subtitle_style": {
            "voiceover": {"enabled": True, "engine": "vieneu", "voice": "vieneu:Doan", "rate_pct": -4, "pitch_hz": 0}
        },
    }

    fake_db = FakeDB(base_job)
    fake_storage = FakeStorage()

    def fake_synth(segments, output_wav_path, **kwargs):
        Path(output_wav_path).write_bytes(b"RIFF-wav")
        return Path(output_wav_path)

    def fake_encode(wav_path, mp3_path, **kwargs):
        Path(mp3_path).write_bytes(b"ID3-mp3")
        return Path(mp3_path)

    monkeypatch.setattr(tts_mod, "synthesize_segments_voiceover", fake_synth)
    monkeypatch.setattr(tts_mod, "encode_wav_to_mp3", fake_encode)

    res = pipe_mod.execute_job_stage("job-vo-1", "preview_voiceover", db=fake_db, storage=fake_storage)
    assert fake_storage.uploaded == ["jobs/job-vo-1/voiceover_preview.mp3"]
    assert res["subtitle_style"]["voiceover_preview_status"] == "READY"
    assert res["subtitle_style"]["voiceover_preview_error"] is None
    assert fake_db.job["status"] == "WAITING_REVIEW"

    # Simulate internal ImportError with runner path -> must NOT leak path or module name
    def boom(*args, **kwargs):
        raise ImportError(
            "cannot import name 'x' from 'backend.services.processor.editor' (/home/runner/work/Sub-Pilot/editor.py)"
        )

    monkeypatch.setattr(tts_mod, "synthesize_segments_voiceover", boom)
    fake_db_err = FakeDB(base_job)
    with pytest.raises(ImportError):
        pipe_mod.execute_job_stage("job-vo-1", "preview_voiceover", db=fake_db_err, storage=fake_storage)
    assert fake_db_err.job["status"] == "WAITING_REVIEW"
    st = fake_db_err.job["subtitle_style"]
    assert st["voiceover_preview_status"] == "FAILED"
    assert "/home/" not in st["voiceover_preview_error"]
    assert "backend." not in st["voiceover_preview_error"]
    assert "cannot import" not in st["voiceover_preview_error"].lower()


def test_vieneu_preset_voice_resolution_gender_safe_and_48khz(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import wave

    from backend.services.processor import tts as tts_mod

    fake_presets = [
        ("Hải Đăng — Nam · Bắc · Phong cách tự nhiên", "Hải Đăng"),
        ("Adam bựa — Nam · Bắc · Phong cách tự nhiên", "Adam bựa"),
        ("Trúc Ly — Nữ · Bắc · Phong cách tự nhiên", "Trúc Ly"),
        ("Ngọc Huyền — Nữ · Bắc · Giọng đọc tự nhiên", "Ngọc Huyền"),
        ("Thục Đoan — Nữ · Nam · Phong cách kể chuyện", "Thục Đoan"),
        ("Thanh Bình — Nam · Bắc · Phong cách kể chuyện", "Thanh Bình"),
    ]

    class FakeVieNeu:
        def __init__(self) -> None:
            self.last_voice: Any = None
            self.infer_calls: list[dict[str, Any]] = []

        def list_preset_voices(self) -> list[tuple[str, str]]:
            return fake_presets

        def get_preset_voice(self, vid: str) -> dict[str, str]:
            for desc, name in fake_presets:
                if name == vid:
                    return {"id": name, "desc": desc}
            raise KeyError(vid)

        def infer(self, **kwargs: Any) -> bytes:
            self.last_voice = kwargs.get("voice")
            self.infer_calls.append(kwargs)
            return b"fake-audio"

        def save(self, audio: Any, path: str) -> None:
            Path(path).write_bytes(b"RIFF" + b"\x00" * 100)

    fake_tts = FakeVieNeu()

    # Exact & legacy alias resolution (accent-insensitive, đ -> d)
    assert tts_mod._resolve_vieneu_preset_voice(fake_tts, "vieneu:Doan")["id"] == "Thục Đoan"
    assert tts_mod._resolve_vieneu_preset_voice(fake_tts, "vieneu:Thục Đoan")["id"] == "Thục Đoan"
    assert tts_mod._resolve_vieneu_preset_voice(fake_tts, "vieneu:Ngoc")["id"] == "Ngọc Huyền"
    assert tts_mod._resolve_vieneu_preset_voice(fake_tts, "vieneu:Binh")["id"] == "Thanh Bình"
    assert tts_mod._resolve_vieneu_preset_voice(fake_tts, "vieneu:Adam bựa")["id"] == "Adam bựa"

    # Unknown female name must fall back to a female preset, never male "Hải Đăng"
    fallback_female = tts_mod._resolve_vieneu_preset_voice(fake_tts, "vieneu:Mỹ Duyên")
    assert fallback_female is not None
    assert "Nữ" in fallback_female["desc"]

    # Gender fallback Edge voices for canonical accented names
    assert tts_mod._gender_fallback_edge_voice("vieneu:Thục Đoan", "vi") == "vi-VN-HoaiMyNeural"
    assert tts_mod._gender_fallback_edge_voice("vieneu:Mỹ Duyên", "vi") == "vi-VN-HoaiMyNeural"
    assert tts_mod._gender_fallback_edge_voice("vieneu:Trúc Ly", "vi") == "vi-VN-HoaiMyNeural"
    assert tts_mod._gender_fallback_edge_voice("vieneu:Adam bựa", "vi") == "vi-VN-NamMinhNeural"
    assert tts_mod._gender_fallback_edge_voice("vieneu:Thái Sơn", "vi") == "vi-VN-NamMinhNeural"

    # Full synthesis with mocked VieNeu must output 48000 Hz WAV with resolved female preset
    monkeypatch.setattr(tts_mod, "_get_vieneu_instance", lambda: fake_tts)
    captured_sr: list[int] = []

    def fake_decode(*args: Any, **kwargs: Any) -> bytes:
        captured_sr.append(int(kwargs.get("sample_rate", tts_mod.SAMPLE_RATE)))
        return b"\x00\x00" * 4800

    monkeypatch.setattr(tts_mod, "_decode_audio_to_pcm", fake_decode)
    out_wav = tts_mod.synthesize_segments_voiceover(
        segments=[{"start": 0.0, "end": 2.0, "text": "Xin chào các bạn"}],
        output_wav_path=tmp_path / "vo_vieneu_48k.wav",
        voice="vieneu:Thục Đoan",
        target_language="vi",
        rate_pct=0,
        pitch_hz=0,
        engine="vieneu",
    )
    assert out_wav.exists()
    assert fake_tts.last_voice["id"] == "Thục Đoan"
    assert captured_sr and all(sr == 48000 for sr in captured_sr)
    with wave.open(str(out_wav), "rb") as wf:
        assert wf.getframerate() == 48000


def test_vieneu_sample_urls_and_single_cue_stage(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from backend.services import pipeline as pipe_mod
    from backend.services.processor import tts as tts_mod

    # Every curated VieNeu voice has a unique static sample_url
    urls = [v.get("sample_url") for v in tts_mod.VIENEU_VOICE_CATALOG]
    assert len(urls) == 21
    assert all(isinstance(u, str) and u.startswith("/voice-samples/") and u.endswith(".mp3") for u in urls)
    assert len(set(urls)) == len(urls)

    class FakeDB:
        def __init__(self, job: dict[str, Any]) -> None:
            self.job = dict(job)

        def get_job(self, job_id: str) -> dict[str, Any]:
            return dict(self.job)

        def get_channel(self, channel_id: str) -> Optional[dict[str, Any]]:
            return None

        def update_job(self, job_id: str, updates: dict[str, Any]) -> dict[str, Any]:
            self.job.update(updates)
            return dict(self.job)

    class FakeStorage:
        def __init__(self) -> None:
            self.uploaded: list[str] = []

        def upload_file(self, path: Path, key: str, content_type: str = "") -> str:
            self.uploaded.append(key)
            return key

    captured_segments: list[list[dict[str, Any]]] = []

    def fake_synth(segments, output_wav_path, **kwargs):
        captured_segments.append(list(segments))
        Path(output_wav_path).write_bytes(b"RIFF-wav")
        return Path(output_wav_path)

    def fake_encode(wav_path, mp3_path, **kwargs):
        Path(mp3_path).write_bytes(b"ID3-mp3")
        return Path(mp3_path)

    monkeypatch.setattr(tts_mod, "synthesize_segments_voiceover", fake_synth)
    monkeypatch.setattr(tts_mod, "encode_wav_to_mp3", fake_encode)

    single_job = {
        "id": "job-smp-1",
        "status": "WAITING_REVIEW",
        "target_language": "vi",
        "vi_segments_json": [
            {"id": 1, "start": 0.0, "end": 2.0, "text": "Câu thứ nhất"},
            {"id": 2, "start": 2.5, "end": 5.0, "text": "Câu thứ hai"},
        ],
        "subtitle_style": {
            "voiceover": {"enabled": True, "engine": "vieneu", "voice": "vieneu:Trúc Ly", "rate_pct": 0, "pitch_hz": 0},
            "voiceover_preview_status": "READY",
            "voiceover_preview_r2_key": "jobs/job-smp-1/voiceover_preview.mp3",
            "voiceover_preview_request_mode": "single_cue",
            "voiceover_sample_text": "Câu thứ hai",
        },
    }
    fake_db = FakeDB(single_job)
    fake_storage = FakeStorage()
    res = pipe_mod.execute_job_stage("job-smp-1", "preview_voiceover", db=fake_db, storage=fake_storage)

    assert len(captured_segments) == 1
    assert len(captured_segments[0]) == 1
    assert captured_segments[0][0]["text"] == "Câu thứ hai"
    assert fake_storage.uploaded == ["jobs/job-smp-1/voiceover_sample.mp3"]
    st = res["subtitle_style"]
    assert st["voiceover_sample_status"] == "READY"
    assert st["voiceover_sample_voice"] == "vieneu:Trúc Ly"
    assert st["voiceover_sample_ts"] > 0
    # Must NOT clobber existing full-track preview state
    assert st["voiceover_preview_status"] == "READY"
    assert st["voiceover_preview_r2_key"] == "jobs/job-smp-1/voiceover_preview.mp3"


def test_voiceover_silence_trim_and_48khz_fx_sync(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    import array
    import wave

    from backend.services.processor.editor import build_voiceover_filter_chain
    from backend.services.processor import tts as tts_mod

    # 1. _trim_pcm_silence strips leading/trailing silence while keeping spoken region + pad
    sr = 1000
    samples = array.array("h", [0] * 200 + [1000] * 100 + [0] * 200)
    trimmed = tts_mod._trim_pcm_silence(samples.tobytes(), sr, threshold=260, pad_ms=10)
    trimmed_arr = array.array("h")
    trimmed_arr.frombytes(trimmed)
    assert len(trimmed_arr) == 120  # 10 + 100 + 10

    # All-zero buffer must be returned unchanged
    zeros = b"\x00\x00" * 100
    assert tts_mod._trim_pcm_silence(zeros, sr) == zeros

    # 2. FFmpeg filter chain resets MP3 priming PTS & uses 48kHz for pitch FX
    base_chain = build_voiceover_filter_chain()
    assert base_chain.startswith("asetpts=PTS-STARTPTS,")
    deep_chain = build_voiceover_filter_chain(voice_fx="deep_narrator")
    assert "aresample=48000,asetrate=48000*0.92,aresample=48000" in deep_chain
    chip_chain = build_voiceover_filter_chain(voice_fx="chipmunk")
    assert "aresample=48000,asetrate=48000*1.18,aresample=48000" in chip_chain

    # 3. Tight back-to-back cues must self-correct using actual_start (no snowball drift)
    called_atempos: list[float] = []

    def fake_decode(audio_path, ffmpeg_bin, atempo=1.0, rate_pct=0, pitch_hz=0, sample_rate=48000):
        called_atempos.append(atempo)
        # Base clip = 1.5s active audio; when sped up, shorten proportionally
        n = max(1, int(sample_rate * 1.5 / atempo))
        return array.array("h", [800] * n).tobytes()

    async def fake_edge(text, voice, rate_pct, pitch_hz, fallback_voice=None):
        return b"ID3-fake"

    monkeypatch.setattr(tts_mod, "_decode_audio_to_pcm", fake_decode)
    monkeypatch.setattr(tts_mod, "_synthesize_with_retry_async", fake_edge)
    out_wav = tts_mod.synthesize_segments_voiceover(
        segments=[
            {"start": 0.0, "end": 1.2, "text": "Câu một"},
            {"start": 1.25, "end": 2.4, "text": "Câu hai"},
            {"start": 2.5, "end": 4.0, "text": "Câu ba"},
        ],
        output_wav_path=tmp_path / "tight_sync.wav",
        voice="vi-VN-HoaiMyNeural",
        target_language="vi",
        engine="edge",
    )
    assert any(a > 1.15 for a in called_atempos)
    with wave.open(str(out_wav), "rb") as wf:
        total_dur = wf.getnframes() / wf.getframerate()
    assert total_dur <= 4.15











