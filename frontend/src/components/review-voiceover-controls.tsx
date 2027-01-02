"use client";

import React from "react";
import { Clapperboard, Loader2, Play, RotateCcw, Sparkles, Square, Volume2 } from "lucide-react";
import type {
  TargetLanguage,
  TTSEngine,
  TTSPresetOption,
  TTSVoiceOption,
  VoiceFXOption,
  VoiceFXPreset,
} from "@/lib/types";

interface ReviewVoiceoverControlsProps {
  isVi: boolean;
  targetLanguage: TargetLanguage;
  hasSegments: boolean;
  segmentCount: number;
  hasVideo: boolean;

  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  engine: TTSEngine;
  onChangeEngine: (next: TTSEngine) => void;

  voices: TTSVoiceOption[];
  presets: TTSPresetOption[];
  fxPresets: VoiceFXOption[];
  voice: string;
  onChangeVoice: (next: string) => void;
  preset: string;
  onApplyPreset: (preset: TTSPresetOption) => void;

  voiceFx: VoiceFXPreset;
  onChangeVoiceFx: (next: VoiceFXPreset) => void;
  ratePct: number;
  onChangeRatePct: (next: number) => void;
  pitchHz: number;
  onChangePitchHz: (next: number) => void;
  voiceVol: number;
  onChangeVoiceVol: (next: number) => void;
  originalVol: number;
  onChangeOriginalVol: (next: number) => void;
  offsetSec: number;
  onChangeOffsetSec: (next: number) => void;
  fadeIn: number;
  onChangeFadeIn: (next: number) => void;
  fadeOut: number;
  onChangeFadeOut: (next: number) => void;
  autoDucking: boolean;
  onToggleAutoDucking: (next: boolean) => void;
  normalize: boolean;
  onToggleNormalize: (next: boolean) => void;
  denoise: boolean;
  onToggleDenoise: (next: boolean) => void;

  // Edge instant audition + live sync
  edgePreviewLoading: boolean;
  edgePreviewPlaying: boolean;
  onPreviewEdgeSample: () => void;
  voSyncActive: boolean;
  voSyncBuffering: boolean;
  voCachedCount: number;
  onToggleVoSync: () => void;

  // VieNeu-TTS 2-step audition (instant sample + single cue + full track)
  activeSubtitleText: string;
  activeCueNumber: number;
  selectedVoiceSampleUrl?: string | null;
  vieneuSamplePlaying: boolean;
  onPreviewVieneuSample: () => void;
  sampleStatus?: "GENERATING" | "READY" | "FAILED" | null;
  sampleError?: string | null;
  sampleUrl?: string | null;
  sampleText?: string | null;
  sampleVoice?: string | null;
  sampleRequesting: boolean;
  onRequestSingleCuePreview: () => void;
  previewStatus?: "GENERATING" | "READY" | "FAILED" | null;
  previewError?: string | null;
  previewUrl?: string | null;
  previewRequesting: boolean;
  previewIsStale: boolean;
  onRequestFullPreview: () => void;
  onInlineAudioPlay?: () => void;
  onResetAudioFx: () => void;
}

const DEFAULT_FX_PRESETS: VoiceFXOption[] = [
  { id: "none", label_vi: "Tự nhiên", label_en: "Clean" },
  { id: "studio_warm", label_vi: "Phòng thu ấm", label_en: "Studio Warm" },
  { id: "broadcast", label_vi: "Thuyết minh phim", label_en: "Broadcast" },
  { id: "deep_narrator", label_vi: "Trầm quyền lực", label_en: "Deep Narrator" },
  { id: "echo_hall", label_vi: "Vang điện ảnh", label_en: "Cinema Hall" },
  { id: "telephone", label_vi: "Điện thoại", label_en: "Telephone" },
  { id: "chipmunk", label_vi: "Vui nhộn", label_en: "Playful" },
];

const TECHNICAL_ERROR_RE = /\/home\/|\/usr\/|backend\.|traceback|cannot import|importerror|github|modal|render|worker|supabase|http\s*5\d\d/i;

function sanitizePreviewError(raw: string | null | undefined, isVi: boolean): string {
  const fallback = isVi
    ? "Không thể tạo bản nghe thử giọng đọc lúc này. Vui lòng thử lại sau ít phút."
    : "Could not generate voiceover preview right now. Please try again shortly.";
  if (!raw || !raw.trim()) return fallback;
  return TECHNICAL_ERROR_RE.test(raw) ? fallback : raw;
}

export function ReviewVoiceoverControls(props: ReviewVoiceoverControlsProps) {
  const { isVi, enabled, engine } = props;
  const fxList = props.fxPresets.length > 0 ? props.fxPresets : DEFAULT_FX_PRESETS;
  const isGenerating = props.previewStatus === "GENERATING" || props.previewRequesting;
  const isSampleGenerating = props.sampleStatus === "GENERATING" || props.sampleRequesting;
  const hasFullPreviewReady = Boolean(props.previewUrl) && props.previewStatus !== "GENERATING";
  const hasSampleReady = Boolean(props.sampleUrl) && props.sampleStatus !== "GENERATING";
  const cueQuote = (props.activeSubtitleText || "").trim();
  const sampleVoiceLabel = props.sampleVoice
    ? props.sampleVoice.replace(/^vieneu:/i, "")
    : "";

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)]/70 p-3 space-y-3.5">
      {/* Master Enable Switch */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Volume2 className="h-4 w-4 shrink-0 text-[#D94A27] dark:text-[#F06441]" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[var(--text)]">
              {isVi ? "Thuyết minh & Xử lý giọng AI" : "AI Voiceover & Audio Studio"}
            </div>
            <div className="text-[11px] text-[var(--muted)]">
              {engine === "vieneu"
                ? isVi
                  ? "VieNeu-TTS Studio · Giọng AI tự nhiên"
                  : "VieNeu-TTS Studio · Natural AI narration"
                : isVi
                  ? "Edge Neural · Miễn phí, phản hồi tức thì"
                  : "Edge Neural · Free, instant preview"}
            </div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => props.onToggleEnabled(!enabled)}
          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 ${
            enabled ? "bg-[#D94A27]" : "bg-zinc-300 dark:bg-zinc-700"
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform duration-150 ${
              enabled ? "translate-x-[18px]" : "translate-x-[3px]"
            }`}
          />
        </button>
      </div>

      {enabled && (
        <div className="space-y-3.5 border-t border-[var(--border)] pt-3">
          {/* Engine Switcher */}
          <div className="grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 gap-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => props.onChangeEngine("edge")}
              className={`rounded px-2 py-1.5 transition-colors duration-150 ${
                engine === "edge"
                  ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              {isVi ? "Edge Neural · Nhanh" : "Edge Neural · Fast"}
            </button>
            <button
              type="button"
              onClick={() => props.onChangeEngine("vieneu")}
              className={`inline-flex items-center justify-center gap-1 rounded px-2 py-1.5 transition-colors duration-150 ${
                engine === "vieneu"
                  ? "bg-[#D94A27] text-white"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="truncate">{isVi ? "VieNeu-TTS · Studio" : "VieNeu-TTS · Studio"}</span>
            </button>
          </div>

          {/* Style Presets (rate/pitch) */}
          {props.presets.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {props.presets.map((p) => {
                const active = props.preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => props.onApplyPreset(p)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                      active
                        ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {isVi ? p.label_vi : p.label_en}
                  </button>
                );
              })}
            </div>
          )}

          {/* Voice Picker */}
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <label className="block text-[11px] font-medium text-[var(--muted)]">
                {isVi ? "Giọng đọc" : "Voice"} ({props.targetLanguage.toUpperCase()})
              </label>
              <select
                value={props.voice}
                onChange={(e) => props.onChangeVoice(e.target.value)}
                className="input-field py-1.5 text-xs"
              >
                {props.voices.length > 0 ? (
                  props.voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} ({isVi ? v.style_vi : v.style_en})
                    </option>
                  ))
                ) : engine === "vieneu" ? (
                  <>
                    <option value="vieneu:Trúc Ly">Trúc Ly (Nữ Bắc · Tự nhiên ⭐)</option>
                    <option value="vieneu:Ngọc Huyền">Ngọc Huyền (Nữ Bắc · Dịu dàng ⭐)</option>
                    <option value="vieneu:Thục Đoan">Thục Đoan (Nữ Nam · Kể chuyện)</option>
                    <option value="vieneu:Mỹ Duyên">Mỹ Duyên (Nữ Nam · Đọc truyện)</option>
                    <option value="vieneu:Adam bựa">Adam Bựa (Nam Bắc · Review giải trí ⭐)</option>
                    <option value="vieneu:Thiện Minh">Thiện Minh (Nam Bắc · Kể chuyện ⭐)</option>
                    <option value="vieneu:Thiền Tâm Đức">Thiền Tâm Đức (Nam Bắc · Trầm ấm ⭐)</option>
                    <option value="vieneu:Thái Sơn">Thái Sơn (Nam Nam · Kể chuyện)</option>
                  </>
                ) : (
                  <>
                    <option value="vi-VN-NamMinhNeural">Nam Minh (VI)</option>
                    <option value="vi-VN-HoaiMyNeural">Hoài My (VI)</option>
                  </>
                )}
              </select>
            </div>

            {engine === "edge" ? (
              <button
                type="button"
                disabled={props.edgePreviewLoading}
                onClick={props.onPreviewEdgeSample}
                className="btn-secondary shrink-0 py-1.5 text-xs"
              >
                {props.edgePreviewLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : props.edgePreviewPlaying ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {props.edgePreviewPlaying ? (isVi ? "Dừng" : "Stop") : isVi ? "Nghe thử" : "Sample"}
              </button>
            ) : (
              <button
                type="button"
                disabled={!props.selectedVoiceSampleUrl}
                onClick={props.onPreviewVieneuSample}
                className="btn-secondary shrink-0 py-1.5 text-xs disabled:opacity-50"
              >
                {props.vieneuSamplePlaying ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                {props.vieneuSamplePlaying ? (isVi ? "Dừng" : "Stop") : isVi ? "Nghe mẫu" : "Sample"}
              </button>
            )}
          </div>

          {/* Pre-render Preview Action (tailored to active engine) */}
          {engine === "edge" ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={props.voSyncBuffering || !props.hasSegments || !props.hasVideo}
                onClick={props.onToggleVoSync}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${
                  props.voSyncActive
                    ? "border-[#D94A27] bg-[#D94A27] text-white hover:bg-[#c13f1f]"
                    : "border-[#121212] bg-[#121212] text-white hover:bg-zinc-800 dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E] dark:hover:bg-zinc-200"
                }`}
              >
                {props.voSyncBuffering ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : props.voSyncActive ? (
                  <Square className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Clapperboard className="h-3.5 w-3.5" />
                )}
                {props.voSyncBuffering
                  ? isVi
                    ? "Đang đệm giọng đọc..."
                    : "Buffering..."
                  : props.voSyncActive
                    ? isVi
                      ? "Đang ghép thử · Dừng"
                      : "Live sync · Stop"
                    : isVi
                      ? "Ghép thử vào video"
                      : "Preview with video"}
              </button>

              {(props.voSyncActive || props.voCachedCount > 0) && (
                <span className="text-[11px] tabular-nums text-[var(--muted)]">
                  {isVi
                    ? `${props.voCachedCount}/${props.segmentCount} câu đã đệm`
                    : `${props.voCachedCount}/${props.segmentCount} cached`}
                </span>
              )}
            </div>
          ) : (
            <div className="space-y-2.5 rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5">
              {/* Step 1: Audition 1 selected subtitle cue */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                  <span className="truncate">
                    {cueQuote
                      ? isVi
                        ? `Câu #${props.activeCueNumber || 1} đang chọn: "${cueQuote}"`
                        : `Selected cue #${props.activeCueNumber || 1}: "${cueQuote}"`
                      : isVi
                        ? "Chọn 1 câu phụ đề để thử nhanh trước khi tạo cả video."
                        : "Select a subtitle cue to audition before generating all cues."}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isSampleGenerating || !props.hasSegments}
                    onClick={props.onRequestSingleCuePreview}
                    className="btn-secondary flex-1 justify-center py-1.5 text-xs disabled:opacity-50"
                  >
                    {isSampleGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    {isSampleGenerating
                      ? isVi
                        ? "Đang tạo câu thử..."
                        : "Generating cue..."
                      : isVi
                        ? "Thử câu đang chọn"
                        : "Audition selected cue"}
                  </button>
                </div>

                {isSampleGenerating && (
                  <p className="text-[11px] leading-snug text-[var(--muted)]">
                    {isVi
                      ? "Đang tổng hợp thử 1 câu đang chọn (~30–45 giây). Khi ưng giọng hãy bấm tạo toàn bộ bên dưới."
                      : "Synthesizing 1 selected cue (~30–45s). Generate full track below once satisfied."}
                  </p>
                )}

                {props.sampleStatus === "FAILED" && props.sampleError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {sanitizePreviewError(props.sampleError, isVi)}
                  </p>
                )}

                {hasSampleReady && props.sampleUrl && (
                  <div className="space-y-1 rounded border border-[var(--border)] bg-[var(--surface)] p-2">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-[var(--muted)]">
                      <span className="truncate font-medium text-[var(--text)]">
                        {isVi
                          ? `Câu thử${sampleVoiceLabel ? ` · ${sampleVoiceLabel}` : ""}`
                          : `Cue audition${sampleVoiceLabel ? ` · ${sampleVoiceLabel}` : ""}`}
                      </span>
                      {props.sampleText && (
                        <span className="max-w-[60%] truncate italic">
                          &ldquo;{props.sampleText}&rdquo;
                        </span>
                      )}
                    </div>
                    <audio
                      controls
                      src={props.sampleUrl}
                      onPlay={props.onInlineAudioPlay}
                      className="h-8 w-full"
                    />
                  </div>
                )}
              </div>

              {/* Step 2: Generate full track once voice sounds right */}
              <div className="space-y-2 border-t border-[var(--border)] pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isGenerating || !props.hasSegments}
                    onClick={props.onRequestFullPreview}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#D94A27] px-3 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#C03E1E] disabled:opacity-50"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {isGenerating
                      ? isVi
                        ? "Đang tạo giọng..."
                        : "Generating..."
                      : hasFullPreviewReady
                        ? isVi
                          ? `Tạo lại toàn bộ (${props.segmentCount} câu)`
                          : `Regenerate all (${props.segmentCount})`
                        : isVi
                          ? `Tạo toàn bộ phụ đề (${props.segmentCount} câu)`
                          : `Generate all cues (${props.segmentCount})`}
                  </button>

                  {hasFullPreviewReady && (
                    <button
                      type="button"
                      disabled={!props.hasVideo || props.voSyncBuffering}
                      onClick={props.onToggleVoSync}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-60 ${
                        props.voSyncActive
                          ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                          : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--bg)]"
                      }`}
                    >
                      {props.voSyncBuffering ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : props.voSyncActive ? (
                        <Square className="h-3 w-3 fill-current" />
                      ) : (
                        <Clapperboard className="h-3.5 w-3.5" />
                      )}
                      {props.voSyncBuffering
                        ? isVi
                          ? "Đang tải âm thanh..."
                          : "Loading audio..."
                        : props.voSyncActive
                          ? isVi
                            ? "Dừng ghép"
                            : "Stop sync"
                          : isVi
                            ? "Ghép thử video"
                            : "Sync video"}
                    </button>
                  )}
                </div>

                {isGenerating && (
                  <p className="text-[11px] leading-snug text-[var(--muted)]">
                    {isVi
                      ? "Đang tạo giọng cho toàn bộ phụ đề (~45–90 giây). Bản này sẽ được dùng lại khi bấm Render."
                      : "Generating AI voiceover track (~45–90s). It will be reused on final render."}
                  </p>
                )}

                {props.previewStatus === "FAILED" && props.previewError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {sanitizePreviewError(props.previewError, isVi)}
                  </p>
                )}

                {hasFullPreviewReady && props.previewUrl && (
                  <div className="space-y-1.5">
                    {props.previewIsStale && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-400">
                        {isVi
                          ? "Phụ đề hoặc giọng đọc đã thay đổi. Bấm \"Tạo lại toàn bộ\" để cập nhật."
                          : "Subtitles or voice changed. Regenerate to hear the latest version."}
                      </p>
                    )}
                    <audio
                      controls
                      src={props.previewUrl}
                      onPlay={props.onInlineAudioPlay}
                      className="h-8 w-full"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Voice FX Presets */}
          <div className="space-y-1.5 border-t border-[var(--border)] pt-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[var(--text)]">
                {isVi ? "Hiệu ứng & Màu giọng (Studio FX)" : "Voice Effects (Studio FX)"}
              </span>
              <button
                type="button"
                onClick={props.onResetAudioFx}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--muted)] transition-colors duration-150 hover:text-[var(--text)]"
              >
                <RotateCcw className="h-3 w-3" />
                {isVi ? "Đặt lại" : "Reset"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
              {fxList.map((fx) => {
                const active = props.voiceFx === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => props.onChangeVoiceFx(fx.id)}
                    className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors duration-150 ${
                      active
                        ? "border-[#D94A27] bg-[#D94A27]/10 text-[#D94A27] dark:border-[#F06441] dark:bg-[#F06441]/15 dark:text-[#F06441]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {isVi ? fx.label_vi : fx.label_en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mastering Sliders */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">{isVi ? "Tốc độ đọc" : "Speed"}</span>
                <span className="font-medium tabular-nums text-[var(--text)]">
                  {props.ratePct >= 0 ? `+${props.ratePct}%` : `${props.ratePct}%`}
                </span>
              </div>
              <input
                type="range"
                min={-25}
                max={40}
                step={1}
                value={props.ratePct}
                onChange={(e) => props.onChangeRatePct(Number(e.target.value))}
                className="w-full accent-[#D94A27]"
              />
              {engine === "vieneu" && props.ratePct !== 0 && (
                <p className="text-[10.5px] leading-snug text-[var(--muted)]">
                  {isVi
                    ? "Mẹo: Để tốc độ 0% để giữ giọng AI tự nhiên và trong nhất."
                    : "Tip: Keep speed at 0% for the cleanest natural AI voice."}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">
                  {isVi ? "Cao độ (Trầm/Bổng)" : "Pitch"}
                </span>
                <span className="font-medium tabular-nums text-[var(--text)]">
                  {props.pitchHz >= 0 ? `+${props.pitchHz}Hz` : `${props.pitchHz}Hz`}
                </span>
              </div>
              <input
                type="range"
                min={-15}
                max={15}
                step={1}
                value={props.pitchHz}
                onChange={(e) => props.onChangePitchHz(Number(e.target.value))}
                className="w-full accent-[#D94A27]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">
                  {isVi ? "Âm lượng giọng đọc" : "Voice volume"}
                </span>
                <span className="font-medium tabular-nums text-[var(--text)]">{props.voiceVol}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={200}
                step={5}
                value={props.voiceVol}
                onChange={(e) => props.onChangeVoiceVol(Number(e.target.value))}
                className="w-full accent-[#D94A27]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">
                  {isVi ? "Âm lượng tiếng gốc" : "Original audio"}
                </span>
                <span className="font-medium tabular-nums text-[var(--text)]">
                  {props.originalVol}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={2}
                value={props.originalVol}
                onChange={(e) => props.onChangeOriginalVol(Number(e.target.value))}
                className="w-full accent-[#D94A27]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)]">
                  {isVi ? "Dịch mốc giọng (Sync)" : "Sync offset"}
                </span>
                <span className="font-medium tabular-nums text-[var(--text)]">
                  {props.offsetSec >= 0
                    ? `+${props.offsetSec.toFixed(1)}s`
                    : `${props.offsetSec.toFixed(1)}s`}
                </span>
              </div>
              <input
                type="range"
                min={-1.0}
                max={1.0}
                step={0.1}
                value={props.offsetSec}
                onChange={(e) => props.onChangeOffsetSec(Number(e.target.value))}
                className="w-full accent-[#D94A27]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--muted)]">Fade in</span>
                  <span className="tabular-nums text-[var(--text)]">{props.fadeIn.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={props.fadeIn}
                  onChange={(e) => props.onChangeFadeIn(Number(e.target.value))}
                  className="w-full accent-[#D94A27]"
                />
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--muted)]">Fade out</span>
                  <span className="tabular-nums text-[var(--text)]">
                    {props.fadeOut.toFixed(1)}s
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={0.1}
                  value={props.fadeOut}
                  onChange={(e) => props.onChangeFadeOut(Number(e.target.value))}
                  className="w-full accent-[#D94A27]"
                />
              </div>
            </div>
          </div>

          {/* Smart Audio Toggles */}
          <div className="grid grid-cols-1 gap-2 border-t border-[var(--border)] pt-2.5 text-[11px]">
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[var(--text)]">
              <span>
                {isVi
                  ? "Auto Ducking thông minh (tự hạ tiếng gốc khi có lời)"
                  : "Smart Auto Ducking (lower original audio during speech)"}
              </span>
              <input
                type="checkbox"
                checked={props.autoDucking}
                onChange={(e) => props.onToggleAutoDucking(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#D94A27]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[var(--text)]">
              <span>
                {isVi
                  ? "Chuẩn hóa âm lượng đều toàn video (Normalize)"
                  : "Loudness normalize across video"}
              </span>
              <input
                type="checkbox"
                checked={props.normalize}
                onChange={(e) => props.onToggleNormalize(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#D94A27]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between gap-2 text-[var(--text)]">
              <span>
                {isVi ? "Lọc tạp âm & khử nhiễu nền (Denoise)" : "Clean background noise (Denoise)"}
              </span>
              <input
                type="checkbox"
                checked={props.denoise}
                onChange={(e) => props.onToggleDenoise(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#D94A27]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
