"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlignCenterHorizontal,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  Loader2,
  Minus,
  Monitor,
  Move,
  Pause,
  Play,
  Plus,
  Redo2,
  Replace,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { StatusBadge } from "@/components/app-shell";
import { SubtitleTimeline } from "@/components/subtitle-timeline";
import { ReviewVideoControls } from "@/components/review-video-controls";
import { ReviewOverlayControls } from "@/components/review-overlay-controls";
import { ReviewVoiceoverControls } from "@/components/review-voiceover-controls";
import { api, getApiBaseUrl } from "@/lib/api";
import {
  buildSafeSubtitleFilename,
  parseSrtContent,
  parseTxtContent,
  serializeSegmentsToSrt,
  serializeSegmentsToTxt,
  triggerTextDownload,
} from "@/lib/subtitle-io";
import { isJobActive, useAdaptivePoll } from "@/lib/use-adaptive-poll";
import type {
  BlurVisibilityMode,
  FontOption,
  HardsubMode,
  SubtitleSegment,
  SubtitleStyle,
  TextOverlayItem,
  TTSEngine,
  TTSPresetOption,
  TTSVoiceOption,
  VideoEditConfig,
  VideoJob,
  VoiceFXOption,
  VoiceFXPreset,
} from "@/lib/types";

type AspectMode = "auto" | "9:16" | "16:9";
type StudioTab = "subtitle" | "video" | "overlay" | "voiceover";
type CachedCueAudio = { url: string; duration: number };

const DEFAULT_VIDEO_EDITS: VideoEditConfig = {
  trim_start: 0,
  trim_end: null,
  speed: 1,
  flip_h: false,
  rotate: 0,
  zoom: 1,
  brightness: 0,
  contrast: 1,
  saturation: 1,
  color_preset: "normal",
  output_aspect: "original",
  aspect_fit: "blur_bg",
  video_volume: 100,
};

const SUB_TEXT_SWATCHES = ["#FFFFFF", "#FFD400", "#00F5D4", "#FF6B6B", "#A7F3D0"];
const SUB_OUTLINE_SWATCHES = ["#000000", "#1E293B", "#7F1D1D", "#1E3A8A"];

const SUB_STYLE_PRESETS: Array<{
  id: string;
  labelVi: string;
  labelEn: string;
  mode: HardsubMode;
  textColor: string;
  outlineColor: string;
  outlineWidth: number;
  boxColor: string;
  boxOpacity: number;
  bold: boolean;
  italic: boolean;
  uppercase: boolean;
}> = [
  {
    id: "classic_box",
    labelVi: "Hộp đen cổ điển",
    labelEn: "Classic Box",
    mode: "box_overlay",
    textColor: "#FFFFFF",
    outlineColor: "#000000",
    outlineWidth: 3,
    boxColor: "#000000",
    boxOpacity: 70,
    bold: true,
    italic: false,
    uppercase: false,
  },
  {
    id: "tiktok_yellow",
    labelVi: "TikTok Vàng",
    labelEn: "TikTok Gold",
    mode: "clean",
    textColor: "#FFD400",
    outlineColor: "#000000",
    outlineWidth: 4,
    boxColor: "#000000",
    boxOpacity: 70,
    bold: true,
    italic: false,
    uppercase: true,
  },
  {
    id: "cinema_white",
    labelVi: "Phim trắng nét",
    labelEn: "Cinema Crisp",
    mode: "clean",
    textColor: "#FFFFFF",
    outlineColor: "#000000",
    outlineWidth: 3,
    boxColor: "#000000",
    boxOpacity: 70,
    bold: true,
    italic: false,
    uppercase: false,
  },
  {
    id: "blur_clean",
    labelVi: "Mờ chữ gốc",
    labelEn: "Blur Cover",
    mode: "blur",
    textColor: "#FFFFFF",
    outlineColor: "#000000",
    outlineWidth: 3,
    boxColor: "#000000",
    boxOpacity: 60,
    bold: true,
    italic: false,
    uppercase: false,
  },
  {
    id: "cyan_pop",
    labelVi: "Neon nổi bật",
    labelEn: "Neon Pop",
    mode: "box_overlay",
    textColor: "#00F5D4",
    outlineColor: "#000000",
    outlineWidth: 3,
    boxColor: "#0F172A",
    boxOpacity: 85,
    bold: true,
    italic: false,
    uppercase: true,
  },
];

function buildOutlineShadow(widthPx: number, color: string): string {
  const w = Math.max(0.5, Math.min(6, widthPx));
  return [
    `${w}px 0 0 ${color}`,
    `-${w}px 0 0 ${color}`,
    `0 ${w}px 0 ${color}`,
    `0 -${w}px 0 ${color}`,
    `${(w * 0.7).toFixed(1)}px ${(w * 0.7).toFixed(1)}px 0 ${color}`,
    `-${(w * 0.7).toFixed(1)}px ${(w * 0.7).toFixed(1)}px 0 ${color}`,
    `${(w * 0.7).toFixed(1)}px -${(w * 0.7).toFixed(1)}px 0 ${color}`,
    `-${(w * 0.7).toFixed(1)}px -${(w * 0.7).toFixed(1)}px 0 ${color}`,
    `0 2px 4px rgba(0,0,0,0.85)`,
  ].join(", ");
}

function hexToRgba(hex: string, alpha01: number): string {
  const raw = (hex || "#000000").replace("#", "").trim();
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw.padEnd(6, "0").slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha01)).toFixed(2)})`;
}

type HistorySnapshot = {
  segments: SubtitleSegment[];
  videoEdits: VideoEditConfig;
  textOverlays: TextOverlayItem[];
};

const CENTER_SNAP_THRESHOLD_PCT = 2.2;

function formatTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(2).padStart(5, "0");
  return `${String(mins).padStart(2, "0")}:${rem}`;
}

function parseTimestamp(raw: string): number | null {
  const clean = raw.trim().replace(",", ".");
  if (!clean) return null;
  if (/^\d+(\.\d+)?$/.test(clean)) {
    const val = Number(clean);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }
  const parts = clean.split(":");
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (Number.isFinite(mins) && Number.isFinite(secs) && mins >= 0 && secs >= 0) {
      return mins * 60 + secs;
    }
  } else if (parts.length === 3) {
    const hrs = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (
      Number.isFinite(hrs) &&
      Number.isFinite(mins) &&
      Number.isFinite(secs) &&
      hrs >= 0 &&
      mins >= 0 &&
      secs >= 0
    ) {
      return hrs * 3600 + mins * 60 + secs;
    }
  }
  return null;
}

function reindexSegments(list: SubtitleSegment[]): SubtitleSegment[] {
  return [...list]
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((seg, i) => ({
      ...seg,
      id: i + 1,
      start: Number(Math.max(0, seg.start).toFixed(2)),
      end: Number(Math.max(seg.start + 0.2, seg.end).toFixed(2)),
    }));
}

function TimestampInput({
  value,
  onCommit,
  title,
}: {
  value: number;
  onCommit: (nextSec: number) => void;
  title?: string;
}) {
  const [draft, setDraft] = useState(formatTimestamp(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatTimestamp(value));
    }
  }, [value, focused]);

  const commit = () => {
    setFocused(false);
    const parsed = parseTimestamp(draft);
    if (parsed !== null) {
      onCommit(Number(parsed.toFixed(2)));
    } else {
      setDraft(formatTimestamp(value));
    }
  };

  return (
    <input
      type="text"
      value={draft}
      title={title}
      onClick={(e) => e.stopPropagation()}
      onFocus={(e) => {
        e.stopPropagation();
        setFocused(true);
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setDraft(formatTimestamp(value));
          setFocused(false);
          e.currentTarget.blur();
        }
      }}
      className="w-[62px] rounded border border-zinc-200 bg-white px-1 py-0.5 text-center font-mono text-[10px] font-medium text-zinc-700 focus:border-[#D94A27] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
    />
  );
}

function AutoResizeTextarea({
  value,
  onChange,
  onFocus,
  onClick,
  placeholder,
  className = "",
}: {
  value: string;
  onChange: (nextVal: string) => void;
  onFocus?: React.FocusEventHandler<HTMLTextAreaElement>;
  onClick?: React.MouseEventHandler<HTMLTextAreaElement>;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      enterKeyHint="enter"
      value={value}
      placeholder={placeholder}
      onClick={onClick}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
      className={`resize-none overflow-hidden leading-snug ${className}`}
    />
  );
}

function ReviewStudioContent() {
  const { t, locale, backendOnline, confirm } = useApp();
  const isVi = locale === "vi";
  const searchParams = useSearchParams();
  const requestedJobId = searchParams.get("jobId");

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const blurCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [jobs, setJobs] = useState<VideoJob[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>("");
  const [segments, setSegments] = useState<SubtitleSegment[]>([]);
  const [activeCueIndex, setActiveCueIndex] = useState<number>(-1);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const [selectedCaption, setSelectedCaption] = useState<string>("");
  const [hardsubMode, setHardsubMode] = useState<HardsubMode>("box_overlay");
  const [blurVisibility, setBlurVisibility] = useState<BlurVisibilityMode>("with_subtitle");

  // Draggable Subtitle Position, Box Dimensions & Typography Style
  const [availableFonts, setAvailableFonts] = useState<FontOption[]>([]);
  const [fontName, setFontName] = useState<string>("Be Vietnam Pro");
  const [fontSize, setFontSize] = useState<number>(48);
  const [posX, setPosX] = useState<number>(50);
  const [posY, setPosY] = useState<number>(82);
  const [boxOpacity, setBoxOpacity] = useState<number>(70);
  const [boxWidthPct, setBoxWidthPct] = useState<number>(86);
  const [boxPadding, setBoxPadding] = useState<number>(10);
  const [lineHeight, setLineHeight] = useState<number>(1.4);
  const [textColor, setTextColor] = useState<string>("#FFFFFF");
  const [outlineColor, setOutlineColor] = useState<string>("#000000");
  const [outlineWidth, setOutlineWidth] = useState<number>(3);
  const [boxColor, setBoxColor] = useState<string>("#000000");
  const [isBold, setIsBold] = useState<boolean>(true);
  const [isItalic, setIsItalic] = useState<boolean>(false);
  const [isUppercase, setIsUppercase] = useState<boolean>(false);

  // CapCut-style Video Edits, Text Overlays, Studio Tabs & Undo/Redo
  const [videoEdits, setVideoEdits] = useState<VideoEditConfig>(DEFAULT_VIDEO_EDITS);
  const [textOverlays, setTextOverlays] = useState<TextOverlayItem[]>([]);
  const [activeOverlayId, setActiveOverlayId] = useState<string | null>(null);
  const [draggingOverlayId, setDraggingOverlayId] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<StudioTab>("subtitle");
  const [showFindReplace, setShowFindReplace] = useState<boolean>(false);
  const [findQuery, setFindQuery] = useState<string>("");
  const [replaceQuery, setReplaceQuery] = useState<string>("");
  const [bulkSelectMode, setBulkSelectMode] = useState<boolean>(false);
  const [selectedCueIndices, setSelectedCueIndices] = useState<Set<number>>(new Set());
  const subFileInputRef = useRef<HTMLInputElement | null>(null);

  const [historyPast, setHistoryPast] = useState<HistorySnapshot[]>([]);
  const [historyFuture, setHistoryFuture] = useState<HistorySnapshot[]>([]);
  const skipHistoryRef = useRef<boolean>(false);
  const lastSnapJsonRef = useRef<string>("");
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isSnappedCenterX, setIsSnappedCenterX] = useState<boolean>(false);
  const [resizingSide, setResizingSide] = useState<"left" | "right" | null>(null);
  const [videoMeta, setVideoMeta] = useState<{ width: number; height: number } | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [frameSize, setFrameSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 480,
  });

  const [aspectMode, setAspectMode] = useState<AspectMode>("auto");
  const [detectedLandscape, setDetectedLandscape] = useState<boolean>(false);
  const [showSubOverlay, setShowSubOverlay] = useState<boolean>(true);
  const [videoSource, setVideoSource] = useState<"raw" | "final">("raw");

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pollResetTick, setPollResetTick] = useState(0);

  // AI Voiceover / Movie Narration (Edge Neural + VieNeu-TTS Studio)
  const [ttsVoices, setTtsVoices] = useState<TTSVoiceOption[]>([]);
  const [ttsPresets, setTtsPresets] = useState<TTSPresetOption[]>([]);
  const [ttsFxPresets, setTtsFxPresets] = useState<VoiceFXOption[]>([]);
  const [voEnabled, setVoEnabled] = useState<boolean>(false);
  const [voEngine, setVoEngine] = useState<TTSEngine>("edge");
  const [voVoice, setVoVoice] = useState<string>("vi-VN-NamMinhNeural");
  const [voPreset, setVoPreset] = useState<string>("movie_narrator");
  const [voFx, setVoFx] = useState<VoiceFXPreset>("none");
  const [voRatePct, setVoRatePct] = useState<number>(-4);
  const [voPitchHz, setVoPitchHz] = useState<number>(0);
  const [voOriginalVol, setVoOriginalVol] = useState<number>(18);
  const [voVoiceVol, setVoVoiceVol] = useState<number>(100);
  const [voOffsetSec, setVoOffsetSec] = useState<number>(0);
  const [voFadeIn, setVoFadeIn] = useState<number>(0);
  const [voFadeOut, setVoFadeOut] = useState<number>(0);
  const [voAutoDucking, setVoAutoDucking] = useState<boolean>(true);
  const [voNormalize, setVoNormalize] = useState<boolean>(false);
  const [voDenoise, setVoDenoise] = useState<boolean>(false);
  const [voPreviewRequesting, setVoPreviewRequesting] = useState<boolean>(false);
  const [voSampleRequesting, setVoSampleRequesting] = useState<boolean>(false);
  const [voLastPreviewSig, setVoLastPreviewSig] = useState<string>("");
  const [voPreviewLoading, setVoPreviewLoading] = useState<boolean>(false);
  const [voPreviewPlaying, setVoPreviewPlaying] = useState<boolean>(false);
  const [vieneuSamplePlaying, setVieneuSamplePlaying] = useState<boolean>(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioUrlRef = useRef<string | null>(null);
  const voFullAudioRef = useRef<HTMLAudioElement | null>(null);
  const voAudioCtxRef = useRef<AudioContext | null>(null);
  const voGainNodeRef = useRef<GainNode | null>(null);
  const voFilterNodesRef = useRef<BiquadFilterNode[]>([]);
  const voEngineRef = useRef<TTSEngine>(voEngine);
  voEngineRef.current = voEngine;
  const voOffsetSecRef = useRef<number>(voOffsetSec);
  voOffsetSecRef.current = voOffsetSec;
  const trimStartRef = useRef<number>(0);
  const videoSpeedRef = useRef<number>(1);

  // CapCut-style live Video + Voiceover sync preview
  const [voSyncActive, setVoSyncActive] = useState<boolean>(false);
  const [voSyncBuffering, setVoSyncBuffering] = useState<boolean>(false);
  const [voCachedCount, setVoCachedCount] = useState<number>(0);
  const voCacheRef = useRef<Map<string, CachedCueAudio>>(new Map());
  const voInFlightRef = useRef<Map<string, Promise<CachedCueAudio | null>>>(new Map());
  const voCueAudioRef = useRef<HTMLAudioElement | null>(null);
  const voLastPlayedIdxRef = useRef<number>(-1);
  const voSavedVideoVolRef = useRef<{ volume: number; muted: boolean } | null>(null);

  const segmentsRef = useRef<SubtitleSegment[]>(segments);
  segmentsRef.current = segments;
  const voVoiceRef = useRef<string>(voVoice);
  voVoiceRef.current = voVoice;
  const voRatePctRef = useRef<number>(voRatePct);
  voRatePctRef.current = voRatePct;
  const voPitchHzRef = useRef<number>(voPitchHz);
  voPitchHzRef.current = voPitchHz;
  const voVoiceVolRef = useRef<number>(voVoiceVol);
  voVoiceVolRef.current = voVoiceVol;
  const voSyncActiveRef = useRef<boolean>(voSyncActive);
  voSyncActiveRef.current = voSyncActive;

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || null;
  const selectedJobIsActive = isJobActive(selectedJob?.status);

  const stopSyncCueAudio = () => {
    if (voCueAudioRef.current) {
      voCueAudioRef.current.pause();
      voCueAudioRef.current = null;
    }
    if (voFullAudioRef.current) {
      voFullAudioRef.current.pause();
    }
  };

  const clearVoCache = () => {
    voCacheRef.current.forEach((entry) => URL.revokeObjectURL(entry.url));
    voCacheRef.current.clear();
    voInFlightRef.current.clear();
    setVoCachedCount(0);
  };

  const stopVoicePreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
    if (previewAudioUrlRef.current) {
      URL.revokeObjectURL(previewAudioUrlRef.current);
      previewAudioUrlRef.current = null;
    }
    setVoPreviewPlaying(false);
    setVieneuSamplePlaying(false);
  };

  useEffect(() => {
    return () => {
      stopVoicePreview();
      stopSyncCueAudio();
      clearVoCache();
    };
  }, []);

  useEffect(() => {
    const load = async () => {
      setErrorMsg(null);
      try {
        const list = await api.listJobs();
        setJobs(list);
        const initial =
          list.find((j) => j.id === requestedJobId) ||
          list.find((j) => j.status === "WAITING_REVIEW") ||
          list[0];
        if (initial) setSelectedJobId(initial.id);
      } catch (err) {
        setJobs([]);
        setErrorMsg(err instanceof Error ? err.message : "Failed to load jobs from Backend API");
      }
    };
    void load();
    void api
      .listFonts()
      .then((list) => setAvailableFonts(list))
      .catch(() => {});
    void api
      .listTTSVoices()
      .then((data) => {
        setTtsVoices(data.voices);
        setTtsPresets(data.presets);
        if (Array.isArray(data.fx_presets)) setTtsFxPresets(data.fx_presets);
      })
      .catch(() => {});
  }, [backendOnline, requestedJobId]);

  // Inject @font-face rules for all local fonts discovered in backend/services/processor/presets/fonts/
  useEffect(() => {
    if (availableFonts.length === 0) return;
    const base = getApiBaseUrl();
    const css = availableFonts
      .map(
        (f) =>
          `@font-face { font-family: "${f.family}"; src: url("${base}${f.preview_url}"); font-weight: 100 900; font-display: swap; }`
      )
      .join("\n");
    const styleId = "subpilot-dynamic-fonts";
    let tag = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!tag) {
      tag = document.createElement("style");
      tag.id = styleId;
      document.head.appendChild(tag);
    }
    tag.textContent = css;
  }, [availableFonts]);

  // Fetch full job detail (with presigned / local media URLs)
  useEffect(() => {
    if (!selectedJobId) return;
    let cancelled = false;
    void api
      .getJob(selectedJobId)
      .then((detail) => {
        if (cancelled) return;
        setJobs((prev) => prev.map((j) => (j.id === detail.id ? detail : j)));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [selectedJobId]);

  useEffect(() => {
    if (!selectedJob) return;
    setSegments(selectedJob.vi_segments_json ? [...selectedJob.vi_segments_json] : []);
    setSelectedCaption(
      selectedJob.selected_caption || selectedJob.caption_options_json?.[0] || ""
    );
    setHardsubMode(selectedJob.hardsub_mode || "box_overlay");

    const st = selectedJob.subtitle_style || {};
    setBlurVisibility(st.blur_visibility === "always" ? "always" : "with_subtitle");
    setFontName(typeof st.font_name === "string" && st.font_name ? st.font_name : "Be Vietnam Pro");
    setFontSize(typeof st.font_size === "number" ? st.font_size : 48);
    setPosX(typeof st.pos_x_pct === "number" ? st.pos_x_pct : 50);
    setPosY(typeof st.pos_y_pct === "number" ? st.pos_y_pct : 82);
    setBoxOpacity(typeof st.box_opacity === "number" ? st.box_opacity : 70);
    setBoxWidthPct(typeof st.box_width_pct === "number" ? st.box_width_pct : 86);
    setBoxPadding(typeof st.box_padding === "number" ? st.box_padding : 10);
    setLineHeight(typeof st.line_height === "number" ? st.line_height : 1.4);
    setTextColor(typeof st.text_color === "string" && st.text_color ? st.text_color : "#FFFFFF");
    setOutlineColor(typeof st.outline_color === "string" && st.outline_color ? st.outline_color : "#000000");
    setOutlineWidth(typeof st.outline_width === "number" ? st.outline_width : 3);
    setBoxColor(typeof st.box_color === "string" && st.box_color ? st.box_color : "#000000");
    setIsBold(typeof st.bold === "boolean" ? st.bold : true);
    setIsItalic(typeof st.italic === "boolean" ? st.italic : false);
    setIsUppercase(typeof st.uppercase === "boolean" ? st.uppercase : false);

    const ve = st.video_edits;
    const loadedEdits: VideoEditConfig = {
      ...DEFAULT_VIDEO_EDITS,
      ...(ve && typeof ve === "object" ? ve : {}),
    };
    setVideoEdits(loadedEdits);
    const loadedOverlays = Array.isArray(st.text_overlays) ? st.text_overlays : [];
    setTextOverlays(loadedOverlays);
    setActiveOverlayId(null);

    // Reset Undo/Redo history for the newly loaded job
    setHistoryPast([]);
    setHistoryFuture([]);
    const initSegs = selectedJob.vi_segments_json ? [...selectedJob.vi_segments_json] : [];
    lastSnapJsonRef.current = JSON.stringify({
      segments: initSegs,
      videoEdits: loadedEdits,
      textOverlays: loadedOverlays,
    });
    skipHistoryRef.current = true;

    const vo = st.voiceover;
    const defaultVoice =
      selectedJob.target_language === "en"
        ? "en-US-AndrewMultilingualNeural"
        : "vi-VN-NamMinhNeural";
    const resolvedVoice = typeof vo?.voice === "string" && vo.voice ? vo.voice : defaultVoice;
    const resolvedEngine: TTSEngine =
      vo?.engine === "vieneu" || resolvedVoice.startsWith("vieneu:") ? "vieneu" : "edge";
    setVoEnabled(Boolean(vo?.enabled));
    setVoEngine(resolvedEngine);
    setVoVoice(resolvedVoice);
    setVoPreset(typeof vo?.preset === "string" && vo.preset ? vo.preset : "movie_narrator");
    setVoFx(typeof vo?.voice_fx === "string" && vo.voice_fx ? vo.voice_fx : "none");
    setVoRatePct(typeof vo?.rate_pct === "number" ? vo.rate_pct : -4);
    setVoPitchHz(typeof vo?.pitch_hz === "number" ? vo.pitch_hz : 0);
    setVoOriginalVol(typeof vo?.original_volume === "number" ? vo.original_volume : 18);
    setVoVoiceVol(typeof vo?.voice_volume === "number" ? vo.voice_volume : 100);
    setVoOffsetSec(typeof vo?.offset_sec === "number" ? vo.offset_sec : 0);
    setVoFadeIn(typeof vo?.fade_in === "number" ? vo.fade_in : 0);
    setVoFadeOut(typeof vo?.fade_out === "number" ? vo.fade_out : 0);
    setVoAutoDucking(typeof vo?.auto_ducking === "boolean" ? vo.auto_ducking : true);
    setVoNormalize(typeof vo?.normalize === "boolean" ? vo.normalize : false);
    setVoDenoise(typeof vo?.denoise === "boolean" ? vo.denoise : false);
    setVoLastPreviewSig("");
    stopVoicePreview();
    stopSyncCueAudio();
    if (voFullAudioRef.current) {
      voFullAudioRef.current.pause();
      voFullAudioRef.current = null;
      voGainNodeRef.current = null;
      voFilterNodesRef.current = [];
    }
    setVoSyncActive(false);
    voLastPlayedIdxRef.current = -1;

    setActiveCueIndex(selectedJob.vi_segments_json?.length ? 0 : -1);
    setBulkSelectMode(false);
    setSelectedCueIndices(new Set());
    setCurrentTime(0);
    setVideoMeta(null);
    setVideoDuration(0);
    setIsSnappedCenterX(false);
    setVideoSource(selectedJob.raw_video_url ? "raw" : "final");
    setShowSubOverlay(true);
  }, [selectedJobId, selectedJob?.id]);

  // Measure preview container dimensions so overlays map strictly onto the painted video frame
  useEffect(() => {
    if (!frameRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          setFrameSize({
            width: entry.contentRect.width,
            height: entry.contentRect.height,
          });
        }
      }
    });
    observer.observe(frameRef.current);
    return () => observer.disconnect();
  }, [selectedJob?.id, aspectMode, detectedLandscape, videoMeta?.width, videoMeta?.height]);

  // Real-time subtitle lookup synced to video.currentTime
  const liveCueIndex = useMemo(() => {
    if (!segments.length) return -1;
    return segments.findIndex((seg) => currentTime >= seg.start && currentTime <= seg.end);
  }, [segments, currentTime]);

  useEffect(() => {
    if (isPlaying || currentTime > 0) {
      setActiveCueIndex(liveCueIndex);
    }
  }, [liveCueIndex, isPlaying, currentTime]);

  const outputAspect = videoEdits.output_aspect ?? "original";
  const aspectFit = videoEdits.aspect_fit ?? "blur_bg";
  const trimStart = Number(videoEdits.trim_start ?? 0);
  const trimEnd = videoEdits.trim_end ?? null;
  const videoSpeed = Number(videoEdits.speed ?? 1);
  trimStartRef.current = trimStart;
  videoSpeedRef.current = videoSpeed;
  const videoRotate = Number(videoEdits.rotate ?? 0);
  const videoZoom = Number(videoEdits.zoom ?? 1);
  const videoFlipH = Boolean(videoEdits.flip_h);
  const videoBrightness = Number(videoEdits.brightness ?? 0);
  const videoContrast = Number(videoEdits.contrast ?? 1);
  const videoSaturation = Number(videoEdits.saturation ?? 1);
  const videoVolumePct = Number(videoEdits.video_volume ?? 100);

  const effectiveLandscape =
    outputAspect === "16:9"
      ? true
      : outputAspect === "9:16" || outputAspect === "1:1"
      ? false
      : aspectMode === "16:9"
      ? true
      : aspectMode === "9:16"
      ? false
      : videoRotate === 90 || videoRotate === 270
      ? !detectedLandscape
      : detectedLandscape;

  const isForcedOutputAspect = outputAspect !== "original";

  // Exact painted video rectangle inside frameRef (excludes object-contain letterbox/pillarbox bars)
  const stageRect = useMemo(() => {
    const cw = frameSize.width;
    const ch = frameSize.height;
    if (isForcedOutputAspect) {
      return { left: 0, top: 0, width: cw, height: ch };
    }
    if (!videoMeta || cw <= 0 || ch <= 0) {
      return { left: 0, top: 0, width: cw, height: ch };
    }
    const rawRatio =
      videoRotate === 90 || videoRotate === 270
        ? videoMeta.height / videoMeta.width
        : videoMeta.width / videoMeta.height;
    const containerRatio = cw / ch;
    if (Math.abs(containerRatio - rawRatio) < 0.005) {
      return { left: 0, top: 0, width: cw, height: ch };
    }
    if (rawRatio > containerRatio) {
      const renderedH = cw / rawRatio;
      return { left: 0, top: (ch - renderedH) / 2, width: cw, height: renderedH };
    }
    const renderedW = ch * rawRatio;
    return { left: (cw - renderedW) / 2, top: 0, width: renderedW, height: ch };
  }, [frameSize.width, frameSize.height, videoMeta, isForcedOutputAspect, videoRotate]);

  const videoIsLandscape =
    outputAspect === "16:9"
      ? true
      : outputAspect === "9:16" || outputAspect === "1:1"
      ? false
      : videoMeta
      ? (videoRotate === 90 || videoRotate === 270 ? videoMeta.height > videoMeta.width : videoMeta.width > videoMeta.height)
      : effectiveLandscape;
  const playResY = outputAspect === "1:1" ? 1080 : videoIsLandscape ? 1080 : 1920;
  const stageHeight = stageRect.height > 0 ? stageRect.height : 480;
  const previewFontPx = Math.max(8, (fontSize / playResY) * stageHeight);
  const previewPaddingY = Math.max(2, Math.round((boxPadding / playResY) * stageHeight));
  const previewPaddingX = Math.max(4, Math.round(((boxPadding * 1.4) / playResY) * stageHeight));

  const previewOutlinePx = Math.max(0.5, (outlineWidth / playResY) * stageHeight);
  const videoCssFilter = `brightness(${(1 + videoBrightness).toFixed(2)}) contrast(${videoContrast.toFixed(2)}) saturate(${videoSaturation.toFixed(2)})`;
  const videoCssTransform = [
    videoZoom > 1.005 ? `scale(${videoZoom.toFixed(3)})` : "",
    videoRotate !== 0 ? `rotate(${videoRotate}deg)` : "",
    videoFlipH ? "scaleX(-1)" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const activeVideoUrl =
    videoSource === "final"
      ? selectedJob?.final_video_url || selectedJob?.raw_video_url || undefined
      : selectedJob?.raw_video_url || selectedJob?.final_video_url || undefined;

  const showingBurnedFinal = videoSource === "final" && Boolean(selectedJob?.final_video_url);

  const activeSubtitleText = useMemo(() => {
    const raw =
      activeCueIndex >= 0 && activeCueIndex < segments.length
        ? segments[activeCueIndex].text
        : segments[0]?.text || "";
    return isUppercase ? raw.toUpperCase() : raw;
  }, [activeCueIndex, segments, isUppercase]);

  const maxChars = selectedJob?.target_language === "en" ? 40 : 34;

  const currentSubtitleStyle = (): SubtitleStyle => ({
    font_name: fontName,
    font_size: fontSize,
    pos_x_pct: Number(posX.toFixed(1)),
    pos_y_pct: Number(posY.toFixed(1)),
    box_opacity: boxOpacity,
    box_width_pct: Math.round(boxWidthPct),
    box_padding: boxPadding,
    line_height: Number(lineHeight.toFixed(2)),
    text_color: textColor,
    outline_color: outlineColor,
    outline_width: outlineWidth,
    box_color: boxColor,
    bold: isBold,
    italic: isItalic,
    uppercase: isUppercase,
    blur_visibility: blurVisibility,
    voiceover: {
      enabled: voEnabled,
      engine: voEngine,
      voice: voVoice,
      preset: voPreset,
      voice_fx: voFx,
      rate_pct: voRatePct,
      pitch_hz: voPitchHz,
      original_volume: voOriginalVol,
      voice_volume: voVoiceVol,
      normalize: voNormalize,
      denoise: voDenoise,
      fade_in: voFadeIn,
      fade_out: voFadeOut,
      offset_sec: voOffsetSec,
      auto_ducking: voAutoDucking,
    },
    video_edits: videoEdits,
    text_overlays: textOverlays,
  });

  // Live speed & original audio volume sync on <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!showingBurnedFinal) {
      video.playbackRate = Math.max(0.5, Math.min(2.0, videoSpeed));
      if (!voSyncActive) {
        video.muted = videoVolumePct <= 0;
        video.volume = Math.max(0, Math.min(1, videoVolumePct / 100));
      }
    } else {
      video.playbackRate = 1.0;
    }
  }, [videoSpeed, videoVolumePct, voSyncActive, showingBurnedFinal, activeVideoUrl]);

  // Blurred background canvas sync for CapCut "Nền mờ" aspect ratio mode
  useEffect(() => {
    if (showingBurnedFinal || outputAspect === "original" || aspectFit !== "blur_bg") return;
    let rafId = 0;
    const draw = () => {
      const video = videoRef.current;
      const canvas = blurCanvasRef.current;
      if (video && canvas && video.readyState >= 2) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          try {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          } catch {
            // cross-origin canvas taint safe ignore
          }
        }
      }
      if (isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };
    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [showingBurnedFinal, outputAspect, aspectFit, isPlaying, currentTime, activeVideoUrl]);

  // Debounced Undo/Redo history snapshots
  useEffect(() => {
    if (!selectedJob) return;
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      return;
    }
    const serialized = JSON.stringify({ segments, videoEdits, textOverlays });
    if (serialized === lastSnapJsonRef.current) return;
    if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      const prevRaw = lastSnapJsonRef.current;
      if (prevRaw) {
        try {
          const prevSnap = JSON.parse(prevRaw) as HistorySnapshot;
          setHistoryPast((p) => [...p.slice(-29), prevSnap]);
          setHistoryFuture([]);
        } catch {
          // ignore
        }
      }
      lastSnapJsonRef.current = serialized;
    }, 350);
    return () => {
      if (historyTimerRef.current) clearTimeout(historyTimerRef.current);
    };
  }, [segments, videoEdits, textOverlays, selectedJob]);

  const handleUndo = () => {
    if (!historyPast.length) return;
    const prev = historyPast[historyPast.length - 1];
    const current: HistorySnapshot = { segments, videoEdits, textOverlays };
    skipHistoryRef.current = true;
    lastSnapJsonRef.current = JSON.stringify(prev);
    setHistoryPast((p) => p.slice(0, -1));
    setHistoryFuture((f) => [current, ...f.slice(0, 29)]);
    setSegments(prev.segments);
    setVideoEdits(prev.videoEdits);
    setTextOverlays(prev.textOverlays);
  };

  const handleRedo = () => {
    if (!historyFuture.length) return;
    const next = historyFuture[0];
    const current: HistorySnapshot = { segments, videoEdits, textOverlays };
    skipHistoryRef.current = true;
    lastSnapJsonRef.current = JSON.stringify(next);
    setHistoryFuture((f) => f.slice(1));
    setHistoryPast((p) => [...p.slice(-29), current]);
    setSegments(next.segments);
    setVideoEdits(next.videoEdits);
    setTextOverlays(next.textOverlays);
  };

  const handleUpdateVideoEdits = (patch: Partial<VideoEditConfig>) => {
    setVideoEdits((prev) => ({ ...prev, ...patch }));
  };

  const handleAddOverlay = (preset: "title" | "watermark" | "cta") => {
    const id = `ov_${Date.now()}`;
    let item: TextOverlayItem;
    if (preset === "title") {
      item = {
        id,
        text: isVi ? "REVIEW PHIM HAY · TẬP 1" : "MOVIE RECAP · EP 1",
        pos_x_pct: 50,
        pos_y_pct: 12,
        font_size: 42,
        color: "#FFFFFF",
        bg_color: "#D94A27",
        bg_opacity: 85,
        bold: true,
        start: 0,
        end: 0,
      };
    } else if (preset === "watermark") {
      item = {
        id,
        text: "@SubPilot",
        pos_x_pct: 82,
        pos_y_pct: 8,
        font_size: 28,
        color: "#FFFFFF",
        bg_color: "#000000",
        bg_opacity: 0,
        bold: true,
        start: 0,
        end: 0,
      };
    } else {
      item = {
        id,
        text: isVi ? "Follow để xem tập tiếp theo!" : "Follow for Part 2!",
        pos_x_pct: 50,
        pos_y_pct: 20,
        font_size: 34,
        color: "#FFD400",
        bg_color: "#000000",
        bg_opacity: 70,
        bold: true,
        start: Number(Math.max(0, currentTime).toFixed(2)),
        end: Number(Math.min(videoDuration > 0 ? videoDuration : currentTime + 4, currentTime + 4).toFixed(2)),
      };
    }
    setTextOverlays((prev) => [...prev, item]);
    setActiveOverlayId(id);
    setStudioTab("overlay");
  };

  const handleUpdateOverlay = (id: string, patch: Partial<TextOverlayItem>) => {
    setTextOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const handleDuplicateOverlay = (id: string) => {
    const src = textOverlays.find((o) => o.id === id);
    if (!src) return;
    const copy: TextOverlayItem = {
      ...src,
      id: `ov_${Date.now()}`,
      pos_y_pct: Math.min(90, src.pos_y_pct + 8),
    };
    setTextOverlays((prev) => [...prev, copy]);
    setActiveOverlayId(copy.id);
  };

  const handleDeleteOverlay = (id: string) => {
    setTextOverlays((prev) => prev.filter((o) => o.id !== id));
    if (activeOverlayId === id) setActiveOverlayId(null);
  };

  const handleShiftAllSegments = (deltaSec: number) => {
    setSegments((prev) =>
      reindexSegments(
        prev.map((seg) => ({
          ...seg,
          start: Math.max(0, Number((seg.start + deltaSec).toFixed(2))),
          end: Math.max(0.2, Number((seg.end + deltaSec).toFixed(2))),
        }))
      )
    );
  };

  const handleReplaceAllInSubtitles = () => {
    if (!findQuery) return;
    const escaped = findQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "gi");
    let count = 0;
    setSegments((prev) =>
      prev.map((seg) => {
        if (!regex.test(seg.text)) return seg;
        regex.lastIndex = 0;
        const nextText = seg.text.replace(regex, () => {
          count += 1;
          return replaceQuery;
        });
        return { ...seg, text: nextText };
      })
    );
    showToast(
      isVi
        ? `Đã thay thế ${count} vị trí "${findQuery}".`
        : `Replaced ${count} occurrence(s) of "${findQuery}".`
    );
  };

  const handleExportSubtitles = (format: "srt" | "txt") => {
    if (!selectedJob || segments.length === 0) return;
    const content =
      format === "srt" ? serializeSegmentsToSrt(segments) : serializeSegmentsToTxt(segments);
    const filename = buildSafeSubtitleFilename(selectedJob.source_title, selectedJob.id, format);
    triggerTextDownload(
      filename,
      content,
      format === "srt" ? "application/x-subrip;charset=utf-8" : "text/plain;charset=utf-8"
    );
    showToast(
      isVi ? `Đã xuất ${segments.length} câu ra file ${filename}` : `Exported ${segments.length} cues to ${filename}`
    );
  };

  const handleImportSubtitleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const raw = await file.text();
      const lowerName = file.name.toLowerCase();
      const looksLikeSrt =
        lowerName.endsWith(".srt") || lowerName.endsWith(".vtt") || raw.includes("-->");
      const imported = looksLikeSrt
        ? parseSrtContent(raw)
        : parseTxtContent(raw, segments, videoDuration);

      if (imported.length === 0) {
        setErrorMsg(
          isVi
            ? "Không đọc được dòng phụ đề hợp lệ nào từ file vừa chọn."
            : "No valid subtitle cues were found in the selected file."
        );
        return;
      }

      if (segments.length > 0) {
        const ok = await confirm({
          title: isVi
            ? `Thay thế ${segments.length} phụ đề hiện tại bằng ${imported.length} câu mới?`
            : `Replace ${segments.length} current cues with ${imported.length} imported cues?`,
          description: isVi
            ? `Nguồn nhập: "${file.name}". Bạn vẫn có thể hoàn tác bằng Ctrl+Z.`
            : `Source: "${file.name}". You can still undo with Ctrl+Z.`,
          confirmLabel: isVi ? "Nhập & thay thế" : "Import & replace",
          tone: "accent",
        });
        if (!ok) return;
      }

      setErrorMsg(null);
      setSegments(imported);
      setActiveCueIndex(0);
      setBulkSelectMode(false);
      setSelectedCueIndices(new Set());
      showToast(
        isVi
          ? `Đã nhập ${imported.length} câu phụ đề từ "${file.name}".`
          : `Imported ${imported.length} cues from "${file.name}".`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không thể đọc file phụ đề."
            : "Failed to read subtitle file."
      );
    }
  };

  const toggleCueSelected = (idx: number) => {
    setSelectedCueIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleToggleSelectAllCues = () => {
    if (selectedCueIndices.size === segments.length) {
      setSelectedCueIndices(new Set());
    } else {
      setSelectedCueIndices(new Set(segments.map((_, i) => i)));
    }
  };

  const handleBulkDeleteCues = async () => {
    if (selectedCueIndices.size === 0) return;
    const count = selectedCueIndices.size;
    const ok = await confirm({
      title: isVi ? `Xóa ${count} câu phụ đề đã chọn?` : `Delete ${count} selected cues?`,
      description: isVi
        ? "Bạn vẫn có thể hoàn tác bằng nút Hoàn tác (Ctrl+Z)."
        : "You can undo this action with Ctrl+Z.",
      confirmLabel: isVi ? `Xóa ${count} câu` : `Delete ${count}`,
      tone: "danger",
    });
    if (!ok) return;

    const remaining = segments
      .filter((_, idx) => !selectedCueIndices.has(idx))
      .map((seg, i) => ({ ...seg, id: i + 1 }));
    setSegments(remaining);
    setSelectedCueIndices(new Set());
    setBulkSelectMode(false);
    setActiveCueIndex(remaining.length > 0 ? Math.min(activeCueIndex, remaining.length - 1) : -1);
    showToast(isVi ? `Đã xóa ${count} câu phụ đề.` : `Deleted ${count} cues.`);
  };

  const handleClearAllCues = async () => {
    if (segments.length === 0) return;
    const count = segments.length;
    const ok = await confirm({
      title: isVi ? `Xóa toàn bộ ${count} câu phụ đề?` : `Clear all ${count} subtitle cues?`,
      description: isVi
        ? "Danh sách phụ đề sẽ trống hoàn toàn. Bạn vẫn có thể hoàn tác bằng Ctrl+Z."
        : "All subtitle cues will be removed. You can undo with Ctrl+Z.",
      confirmLabel: isVi ? "Xóa hết" : "Clear all",
      tone: "danger",
    });
    if (!ok) return;

    setSegments([]);
    setSelectedCueIndices(new Set());
    setBulkSelectMode(false);
    setActiveCueIndex(-1);
    showToast(isVi ? "Đã xóa hết phụ đề." : "Cleared all subtitles.");
  };

  const filteredTtsVoices = useMemo(() => {
    const lang = selectedJob?.target_language || "vi";
    const byEngine = ttsVoices.filter((v) => (v.engine || "edge") === voEngine);
    const pool = byEngine.length > 0 ? byEngine : ttsVoices;
    const matched = pool.filter((v) => v.languages.includes(lang));
    return matched.length > 0 ? matched : pool;
  }, [ttsVoices, selectedJob?.target_language, voEngine]);

  const currentVoPreviewSig = useMemo(
    () =>
      JSON.stringify({
        engine: voEngine,
        voice: voVoice,
        rate: voRatePct,
        pitch: voPitchHz,
        segs: segments.map((s) => `${s.start.toFixed(2)}:${s.end.toFixed(2)}:${s.text.trim()}`).join("|"),
      }),
    [voEngine, voVoice, voRatePct, voPitchHz, segments]
  );

  const handleChangeVoEngine = (next: TTSEngine) => {
    if (next === voEngine) return;
    stopVoicePreview();
    stopSyncCueAudio();
    setVoSyncActive(false);
    setVoEngine(next);
    const lang = selectedJob?.target_language || "vi";
    const match = ttsVoices.find((v) => (v.engine || "edge") === next && v.languages.includes(lang));
    if (match) {
      setVoVoice(match.id);
    } else if (next === "vieneu") {
      setVoVoice("vieneu:Trúc Ly");
    } else {
      setVoVoice(lang === "en" ? "en-US-AndrewMultilingualNeural" : "vi-VN-NamMinhNeural");
    }
    if (next === "vieneu") {
      setVoRatePct(0);
      setVoPreset("natural");
    }
  };

  const handleResetAudioFx = () => {
    setVoFx("none");
    setVoRatePct(-4);
    setVoPitchHz(0);
    setVoVoiceVol(100);
    setVoOriginalVol(18);
    setVoOffsetSec(0);
    setVoFadeIn(0);
    setVoFadeOut(0);
    setVoAutoDucking(true);
    setVoNormalize(false);
    setVoDenoise(false);
  };

  const handleRequestFullVoPreview = async () => {
    if (!selectedJob || !segments.length) return;
    setVoPreviewRequesting(true);
    setErrorMsg(null);
    try {
      const stylePayload = currentSubtitleStyle();
      const updated = await api.requestVoiceoverPreview(selectedJob.id, {
        vi_segments_json: segments,
        subtitle_style: stylePayload,
        mode: "full",
      });
      setVoLastPreviewSig(currentVoPreviewSig);
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      setPollResetTick((n) => n + 1);
      showToast(
        isVi
          ? "Đang tạo giọng cho toàn bộ phụ đề (~45–90 giây)..."
          : "Generating full AI voiceover track (~45–90s)..."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không thể tạo bản giọng đọc."
            : "Failed to request voiceover track."
      );
    } finally {
      setVoPreviewRequesting(false);
    }
  };

  const toVieneuSampleSlug = (voiceId: string): string => {
    const raw = voiceId.includes(":") ? voiceId.split(":", 2)[1] : voiceId;
    return raw
      .replace(/đ/g, "d")
      .replace(/Đ/g, "d")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const selectedVoiceSampleUrl = useMemo(() => {
    if (voEngine !== "vieneu") return null;
    const matched = ttsVoices.find((v) => v.id === voVoice);
    if (matched?.sample_url) return matched.sample_url;
    const slug = toVieneuSampleSlug(voVoice);
    return slug ? `/voice-samples/${slug}.mp3` : null;
  }, [voEngine, voVoice, ttsVoices]);

  const handlePreviewVieneuVoiceSample = async () => {
    if (vieneuSamplePlaying) {
      stopVoicePreview();
      return;
    }
    const url = selectedVoiceSampleUrl;
    if (!url) return;
    stopVoicePreview();
    setErrorMsg(null);
    const audio = new Audio(url);
    previewAudioRef.current = audio;
    audio.onended = () => stopVoicePreview();
    audio.onerror = () => {
      stopVoicePreview();
      showToast(
        isVi
          ? "Mẫu giọng nhanh chưa sẵn sàng. Bạn có thể bấm \"Thử câu đang chọn\" bên dưới."
          : "Quick sample unavailable. Try \"Audition selected cue\" below."
      );
    };
    setVieneuSamplePlaying(true);
    try {
      await audio.play();
    } catch {
      stopVoicePreview();
      showToast(
        isVi
          ? "Không phát được mẫu giọng nhanh. Bạn hãy bấm \"Thử câu đang chọn\"."
          : "Could not play quick sample. Try \"Audition selected cue\"."
      );
    }
  };

  const handleRequestSingleCuePreview = async () => {
    if (!selectedJob || !segments.length) return;
    const targetText = activeSubtitleText.trim() || segments[0]?.text?.trim() || "";
    if (!targetText) return;
    stopVoicePreview();
    setVoSampleRequesting(true);
    setErrorMsg(null);
    try {
      const stylePayload = currentSubtitleStyle();
      const updated = await api.requestVoiceoverPreview(selectedJob.id, {
        vi_segments_json: segments,
        subtitle_style: stylePayload,
        mode: "single_cue",
        sample_text: targetText.slice(0, 400),
      });
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      setPollResetTick((n) => n + 1);
      showToast(
        isVi
          ? "Đang tạo giọng nghe thử cho 1 câu đang chọn (~30–45 giây)..."
          : "Generating audition for the selected cue (~30–45s)..."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không thể tạo câu nghe thử."
            : "Failed to audition selected cue."
      );
    } finally {
      setVoSampleRequesting(false);
    }
  };

  const handleApplyVoicePreset = (preset: TTSPresetOption) => {
    setVoPreset(preset.id);
    setVoRatePct(preset.rate_pct);
    setVoPitchHz(preset.pitch_hz);
  };

  const handlePreviewVoice = async () => {
    if (voPreviewPlaying) {
      stopVoicePreview();
      return;
    }
    const sampleText =
      activeSubtitleText.trim() ||
      (selectedJob?.target_language === "en"
        ? "In a world where silence speaks louder than words, one moment changes everything."
        : "Giữa thế giới đầy biến động, chỉ một khoảnh khắc thôi đã làm thay đổi tất cả.");
    setVoPreviewLoading(true);
    setErrorMsg(null);
    try {
      stopVoicePreview();
      const blob = await api.previewTTSVoice({
        text: sampleText.slice(0, 300),
        voice: voVoice,
        rate_pct: voRatePct,
        pitch_hz: voPitchHz,
      });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      previewAudioUrlRef.current = url;
      previewAudioRef.current = audio;
      audio.onended = () => stopVoicePreview();
      audio.onerror = () => stopVoicePreview();
      setVoPreviewPlaying(true);
      await audio.play();
    } catch (err) {
      stopVoicePreview();
      setErrorMsg(err instanceof Error ? err.message : "Failed to preview voice");
    } finally {
      setVoPreviewLoading(false);
    }
  };

  const makeVoCacheKey = (text: string, voice: string, rate: number, pitch: number): string =>
    `${voice}|${rate}|${pitch}|${text.trim()}`;

  const recountCachedForCurrentSettings = () => {
    const voice = voVoiceRef.current;
    const rate = voRatePctRef.current;
    const pitch = voPitchHzRef.current;
    let count = 0;
    for (const seg of segmentsRef.current) {
      const txt = seg.text.trim();
      if (txt && voCacheRef.current.has(makeVoCacheKey(txt, voice, rate, pitch))) {
        count += 1;
      }
    }
    setVoCachedCount(count);
  };

  const measureAudioDuration = (url: string): Promise<number> =>
    new Promise((resolve) => {
      const probe = new Audio(url);
      let settled = false;
      const done = (val: number) => {
        if (settled) return;
        settled = true;
        probe.removeEventListener("loadedmetadata", onLoaded);
        probe.removeEventListener("error", onErr);
        resolve(Number.isFinite(val) && val > 0 ? val : 0);
      };
      const onLoaded = () => done(probe.duration);
      const onErr = () => done(0);
      probe.addEventListener("loadedmetadata", onLoaded);
      probe.addEventListener("error", onErr);
      setTimeout(() => done(0), 3000);
    });

  const ensureCueAudio = async (segIdx: number): Promise<CachedCueAudio | null> => {
    const seg = segmentsRef.current[segIdx];
    const txt = seg?.text?.trim();
    if (!txt) return null;

    const voice = voVoiceRef.current;
    const rate = voRatePctRef.current;
    const pitch = voPitchHzRef.current;
    const key = makeVoCacheKey(txt, voice, rate, pitch);

    const existing = voCacheRef.current.get(key);
    if (existing) return existing;

    const pending = voInFlightRef.current.get(key);
    if (pending) return pending;

    const job = (async (): Promise<CachedCueAudio | null> => {
      try {
        const blob = await api.previewTTSVoice({
          text: txt.slice(0, 300),
          voice,
          rate_pct: rate,
          pitch_hz: pitch,
        });
        const url = URL.createObjectURL(blob);
        const duration = await measureAudioDuration(url);
        const entry = { url, duration };
        voCacheRef.current.set(key, entry);
        recountCachedForCurrentSettings();
        return entry;
      } catch {
        return null;
      } finally {
        voInFlightRef.current.delete(key);
      }
    })();

    voInFlightRef.current.set(key, job);
    return job;
  };

  const prefetchCuesFrom = async (startIdx: number, count = 3): Promise<void> => {
    const segs = segmentsRef.current;
    if (!segs.length || startIdx >= segs.length) return;
    const endIdx = Math.min(segs.length - 1, Math.max(0, startIdx) + count - 1);
    const indices: number[] = [];
    for (let i = Math.max(0, startIdx); i <= endIdx; i += 1) {
      if (segs[i]?.text?.trim()) indices.push(i);
    }
    if (!indices.length) return;

    // Bounded concurrency of 2 to keep initial buffering fast without tripping Edge-TTS limits
    let cursor = 0;
    const worker = async () => {
      while (cursor < indices.length) {
        const idx = indices[cursor];
        cursor += 1;
        await ensureCueAudio(idx);
      }
    };
    await Promise.all([worker(), ...(indices.length > 1 ? [worker()] : [])]);
  };

  const startAudioFromEntry = (idx: number, entry: CachedCueAudio, videoTimeSec: number) => {
    const video = videoRef.current;
    const segs = segmentsRef.current;
    const seg = segs[idx];
    if (!seg || !video || video.paused || !voSyncActiveRef.current) return;

    const availableSec =
      idx + 1 < segs.length
        ? Math.max(0.35, segs[idx + 1].start - seg.start - 0.04)
        : Math.max(entry.duration || 1, seg.end - seg.start + 1.5);
    const playbackRate =
      entry.duration > availableSec && availableSec > 0
        ? Math.min(1.35, entry.duration / availableSec)
        : 1.0;
    const offsetSec = Math.max(0, (videoTimeSec - seg.start) * playbackRate);
    if (entry.duration > 0 && offsetSec >= entry.duration - 0.06) return;

    stopSyncCueAudio();
    const audio = new Audio(entry.url);
    audio.playbackRate = playbackRate;
    audio.volume = Math.max(0.2, Math.min(1.0, voVoiceVolRef.current / 100));
    if (offsetSec > 0.04) {
      try {
        audio.currentTime = offsetSec;
      } catch {
        // ignore seek error before metadata ready
      }
    }
    voCueAudioRef.current = audio;
    audio.onended = () => {
      if (voCueAudioRef.current === audio) voCueAudioRef.current = null;
    };
    void audio.play().catch(() => {});
  };

  const playSyncCue = (idx: number, videoTimeSec: number) => {
    const seg = segmentsRef.current[idx];
    const video = videoRef.current;
    if (!seg || !video || video.paused || !voSyncActiveRef.current) return;
    const txt = seg.text.trim();
    if (!txt) return;

    const key = makeVoCacheKey(txt, voVoiceRef.current, voRatePctRef.current, voPitchHzRef.current);
    const cached = voCacheRef.current.get(key);
    if (cached) {
      startAudioFromEntry(idx, cached, videoTimeSec);
      return;
    }

    void ensureCueAudio(idx).then((ready) => {
      if (!ready || !voSyncActiveRef.current) return;
      const v = videoRef.current;
      if (!v || v.paused) return;
      const tNow = v.currentTime;
      if (tNow >= seg.start - 0.1 && tNow <= seg.end + 0.15) {
        startAudioFromEntry(idx, ready, tNow);
      }
    });
  };

  // Dynamic Audio Ducking on <video> during live voiceover preview
  useEffect(() => {
    const video = videoRef.current;
    if (voSyncActive && !showingBurnedFinal && video) {
      if (!voSavedVideoVolRef.current) {
        voSavedVideoVolRef.current = { volume: video.volume, muted: video.muted };
      }
      const speakingNow = liveCueIndex >= 0;
      const targetVolPct =
        voAutoDucking && !speakingNow && voOriginalVol > 0
          ? Math.min(100, Math.max(voOriginalVol, 65))
          : voOriginalVol;
      video.muted = targetVolPct <= 0;
      video.volume = Math.max(0, Math.min(1, targetVolPct / 100));
    } else if (!voSyncActive || showingBurnedFinal) {
      stopSyncCueAudio();
      voLastPlayedIdxRef.current = -1;
      if (voSavedVideoVolRef.current && video) {
        video.volume = voSavedVideoVolRef.current.volume;
        video.muted = voSavedVideoVolRef.current.muted;
        voSavedVideoVolRef.current = null;
      }
    }
  }, [voSyncActive, voOriginalVol, voAutoDucking, liveCueIndex, showingBurnedFinal, activeVideoUrl]);

  // Apply live Gain & EQ preview on full-track VieNeu-TTS audio element
  useEffect(() => {
    const gain = voGainNodeRef.current;
    const filters = voFilterNodesRef.current;
    if (gain) {
      gain.gain.value = Math.max(0.2, Math.min(2.0, voVoiceVol / 100));
    } else if (voFullAudioRef.current) {
      voFullAudioRef.current.volume = Math.max(0, Math.min(1, voVoiceVol / 100));
    }
    if (filters.length === 3) {
      const [hp, lowShelf, highShelf] = filters;
      hp.frequency.value = voFx === "telephone" ? 300 : voDenoise || voFx === "broadcast" ? 85 : 20;
      lowShelf.gain.value =
        voFx === "studio_warm" || voFx === "deep_narrator" ? 5 : voFx === "telephone" ? -10 : 0;
      highShelf.gain.value =
        voFx === "studio_warm" ? 2.5 : voFx === "broadcast" ? 4 : voFx === "telephone" ? -14 : 0;
    }
  }, [voVoiceVol, voFx, voDenoise]);

  // Auto-exit sync preview if voiceover is disabled or user switches to burned final video
  useEffect(() => {
    if ((!voEnabled || showingBurnedFinal) && voSyncActive) {
      setVoSyncActive(false);
    }
  }, [voEnabled, showingBurnedFinal, voSyncActive]);

  // Recount cache & re-prefetch when voice/speed/pitch changes while sync preview is active
  useEffect(() => {
    recountCachedForCurrentSettings();
    if (voSyncActive && !showingBurnedFinal) {
      stopSyncCueAudio();
      voLastPlayedIdxRef.current = -1;
      const tNow = videoRef.current?.currentTime ?? currentTime;
      const startIdx = Math.max(0, segmentsRef.current.findIndex((s) => s.end >= tNow));
      void prefetchCuesFrom(startIdx, 3);
    }
  }, [voVoice, voRatePct, voPitchHz, selectedJobId]);

  // Drive synchronized cue playback + lookahead prefetch as video advances (Edge live cue mode)
  useEffect(() => {
    if (voEngine === "vieneu") return;
    if (voSyncActive && isPlaying && !showingBurnedFinal && liveCueIndex >= 0) {
      if (liveCueIndex !== voLastPlayedIdxRef.current) {
        voLastPlayedIdxRef.current = liveCueIndex;
        playSyncCue(liveCueIndex, videoRef.current?.currentTime ?? currentTime);
        void prefetchCuesFrom(liveCueIndex + 1, 3);
      }
    }
  }, [voSyncActive, isPlaying, liveCueIndex, showingBurnedFinal, voEngine]);

  const ensureFullPreviewAudio = (url: string): HTMLAudioElement => {
    if (voFullAudioRef.current && voFullAudioRef.current.src === url) {
      return voFullAudioRef.current;
    }
    if (voFullAudioRef.current) {
      voFullAudioRef.current.pause();
    }
    const audio = new Audio(url);
    audio.preload = "auto";
    audio.crossOrigin = "anonymous";
    audio.volume = Math.max(0, Math.min(1, voVoiceVol / 100));
    voFullAudioRef.current = audio;
    voGainNodeRef.current = null;
    voFilterNodesRef.current = [];
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = voAudioCtxRef.current || new AudioCtx();
        voAudioCtxRef.current = ctx;
        const src = ctx.createMediaElementSource(audio);
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = voFx === "telephone" ? 300 : voDenoise || voFx === "broadcast" ? 85 : 20;
        const lowShelf = ctx.createBiquadFilter();
        lowShelf.type = "lowshelf";
        lowShelf.frequency.value = 180;
        lowShelf.gain.value = voFx === "studio_warm" || voFx === "deep_narrator" ? 5 : voFx === "telephone" ? -10 : 0;
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = "highshelf";
        highShelf.frequency.value = 3500;
        highShelf.gain.value = voFx === "studio_warm" ? 2.5 : voFx === "broadcast" ? 4 : voFx === "telephone" ? -14 : 0;
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0.2, Math.min(2.0, voVoiceVol / 100));
        src.connect(hp);
        hp.connect(lowShelf);
        lowShelf.connect(highShelf);
        highShelf.connect(gain);
        gain.connect(ctx.destination);
        voGainNodeRef.current = gain;
        voFilterNodesRef.current = [hp, lowShelf, highShelf];
      }
    } catch {
      // Fallback to plain HTMLAudioElement if CORS blocks Web Audio graph
    }
    return audio;
  };

  const computeTargetVoAudioTime = (videoTime: number): number => {
    const speed = Math.max(0.5, Math.min(2.0, videoSpeedRef.current || 1));
    const editedTime = Math.max(0, (videoTime - (trimStartRef.current || 0)) / speed);
    return Math.max(0, editedTime - voOffsetSecRef.current);
  };

  const waitForAudioReady = (audio: HTMLAudioElement, timeoutMs = 8000): Promise<void> => {
    if (audio.readyState >= 2) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        audio.removeEventListener("canplay", done);
        audio.removeEventListener("loadeddata", done);
        audio.removeEventListener("error", done);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      audio.addEventListener("canplay", done);
      audio.addEventListener("loadeddata", done);
      audio.addEventListener("error", done);
      audio.load();
    });
  };

  const syncFullPreviewToVideoTime = (videoTime: number, shouldPlay: boolean) => {
    const url = selectedJob?.voiceover_preview_url;
    if (!url) return;
    const audio = ensureFullPreviewAudio(url);
    audio.playbackRate = Math.max(0.5, Math.min(2.0, videoSpeedRef.current || 1));
    const targetAudioTime = computeTargetVoAudioTime(videoTime);
    if (audio.readyState >= 1) {
      if (Number.isFinite(audio.duration) && targetAudioTime >= audio.duration - 0.05) {
        if (!audio.paused) audio.pause();
        return;
      }
      if (Math.abs(audio.currentTime - targetAudioTime) > 0.12) {
        try {
          audio.currentTime = targetAudioTime;
        } catch {
          // ignore transient seek errors
        }
      }
    }
    if (shouldPlay) {
      void voAudioCtxRef.current?.resume().catch(() => {});
      if (audio.paused) {
        void audio.play().catch(() => {});
      }
    } else if (!audio.paused) {
      audio.pause();
    }
  };

  // Live re-sync when user adjusts sync offset, speed, or trim start during active preview
  useEffect(() => {
    if (
      voSyncActive &&
      !showingBurnedFinal &&
      voEngine === "vieneu" &&
      selectedJob?.voiceover_preview_url &&
      videoRef.current
    ) {
      syncFullPreviewToVideoTime(videoRef.current.currentTime, !videoRef.current.paused);
    }
  }, [voOffsetSec, videoSpeed, trimStart]);

  const handleToggleVoSync = async () => {
    if (voSyncActive) {
      setVoSyncActive(false);
      stopSyncCueAudio();
      videoRef.current?.pause();
      return;
    }
    if (!segments.length || !activeVideoUrl) return;

    stopVoicePreview();
    setErrorMsg(null);
    if (videoSource === "final") {
      setVideoSource("raw");
      setShowSubOverlay(true);
    }

    // Full-track VieNeu-TTS preview sync mode (wait for audio buffer before starting clock)
    if (voEngine === "vieneu" && selectedJob?.voiceover_preview_url) {
      const video = videoRef.current;
      const audio = ensureFullPreviewAudio(selectedJob.voiceover_preview_url);
      setVoSyncBuffering(true);
      await waitForAudioReady(audio);
      setVoSyncBuffering(false);

      voSyncActiveRef.current = true;
      setVoSyncActive(true);
      if (video) {
        if (!voSavedVideoVolRef.current) {
          voSavedVideoVolRef.current = { volume: video.volume, muted: video.muted };
        }
        video.muted = voOriginalVol <= 0;
        video.volume = Math.max(0, Math.min(1, voOriginalVol / 100));
        audio.playbackRate = Math.max(0.5, Math.min(2.0, videoSpeedRef.current || 1));
        const target = computeTargetVoAudioTime(video.currentTime);
        if (audio.readyState >= 1) {
          try {
            audio.currentTime = target;
          } catch {
            // ignore
          }
        }
        void voAudioCtxRef.current?.resume().catch(() => {});
        try {
          await Promise.all([
            video.play(),
            Number.isFinite(audio.duration) && target >= audio.duration - 0.05
              ? Promise.resolve()
              : audio.play(),
          ]);
        } catch {
          // autoplay or abort
        }
      }
      return;
    }

    const startTime = videoRef.current?.currentTime ?? 0;
    const foundIdx = segments.findIndex((s) => s.end >= startTime);
    const startIdx = foundIdx >= 0 ? foundIdx : 0;

    setVoSyncBuffering(true);
    await prefetchCuesFrom(startIdx, 3);
    setVoSyncBuffering(false);

    voSyncActiveRef.current = true;
    voLastPlayedIdxRef.current = -1;
    setVoSyncActive(true);

    const video = videoRef.current;
    if (video) {
      if (!voSavedVideoVolRef.current) {
        voSavedVideoVolRef.current = { volume: video.volume, muted: video.muted };
      }
      video.muted = voOriginalVol <= 0;
      video.volume = Math.max(0, Math.min(1, voOriginalVol / 100));
      try {
        await video.play();
      } catch {
        // autoplay blocked or aborted
      }
      const activeAtStart = segments.findIndex(
        (s) => video.currentTime >= s.start && video.currentTime <= s.end
      );
      if (activeAtStart >= 0) {
        voLastPlayedIdxRef.current = activeAtStart;
        playSyncCue(activeAtStart, video.currentTime);
        void prefetchCuesFrom(activeAtStart + 1, 3);
      }
    }
  };

  const handleResizePointerDown = (
    side: "left" | "right",
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setResizingSide(side);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingSide) return;
    const targetEl = stageRef.current || frameRef.current;
    if (!targetEl) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = targetEl.getBoundingClientRect();
    const pointerXPct = ((e.clientX - rect.left) / rect.width) * 100;
    const halfWidth = Math.abs(pointerXPct - posX);
    const nextWidth = Math.max(35, Math.min(96, halfWidth * 2));
    setBoxWidthPct(Math.round(nextWidth));
  };

  const handleResizePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizingSide) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setResizingSide(null);
  };

  // Pointer Drag-and-Drop Handlers for Subtitle Overlay (with CapCut-style X=50% magnetic snap)
  const updatePositionFromPointer = (clientX: number, clientY: number) => {
    const targetEl = stageRef.current || frameRef.current;
    if (!targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    const rawXPct = ((clientX - rect.left) / rect.width) * 100;
    const rawYPct = ((clientY - rect.top) / rect.height) * 100;
    const xPct = Math.max(8, Math.min(92, rawXPct));
    const yPct = Math.max(8, Math.min(92, rawYPct));

    if (Math.abs(xPct - 50) <= CENTER_SNAP_THRESHOLD_PCT) {
      setPosX(50);
      setIsSnappedCenterX(true);
    } else {
      setPosX(xPct);
      setIsSnappedCenterX(false);
    }
    setPosY(yPct);
  };

  const handleOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updatePositionFromPointer(e.clientX, e.clientY);
  };

  const handleOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.preventDefault();
    updatePositionFromPointer(e.clientX, e.clientY);
  };

  const handleOverlayPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
    setIsSnappedCenterX(false);
  };

  // Drag-and-drop handlers for pinned Text Overlays (titles, watermarks, CTAs)
  const updateTextOverlayPosition = (id: string, clientX: number, clientY: number) => {
    const targetEl = stageRef.current || frameRef.current;
    if (!targetEl) return;
    const rect = targetEl.getBoundingClientRect();
    const rawXPct = ((clientX - rect.left) / rect.width) * 100;
    const rawYPct = ((clientY - rect.top) / rect.height) * 100;
    const xPct = Math.max(5, Math.min(95, rawXPct));
    const yPct = Math.max(5, Math.min(95, rawYPct));
    if (Math.abs(xPct - 50) <= CENTER_SNAP_THRESHOLD_PCT) {
      handleUpdateOverlay(id, { pos_x_pct: 50, pos_y_pct: Number(yPct.toFixed(1)) });
      setIsSnappedCenterX(true);
    } else {
      handleUpdateOverlay(id, { pos_x_pct: Number(xPct.toFixed(1)), pos_y_pct: Number(yPct.toFixed(1)) });
      setIsSnappedCenterX(false);
    }
  };

  const handleTextOverlayPointerDown = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveOverlayId(id);
    setDraggingOverlayId(id);
    setStudioTab("overlay");
    updateTextOverlayPosition(id, e.clientX, e.clientY);
  };

  const handleTextOverlayPointerMove = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingOverlayId !== id) return;
    e.preventDefault();
    updateTextOverlayPosition(id, e.clientX, e.clientY);
  };

  const handleTextOverlayPointerUp = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingOverlayId !== id) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDraggingOverlayId(null);
    setIsSnappedCenterX(false);
  };

  // CapCut-grade global keyboard shortcuts (ignored when typing inside inputs/textareas)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          if (v.paused) void v.play().catch(() => {});
          else v.pause();
        }
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeekTime(currentTime - (e.shiftKey ? 1 : 0.1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeekTime(currentTime + (e.shiftKey ? 1 : 0.1));
      } else if (e.key.toLowerCase() === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSplitActiveCue();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const updateSegmentText = (idx: number, text: string) => {
    setSegments((prev) => prev.map((seg, i) => (i === idx ? { ...seg, text } : seg)));
  };

  const handleSeekTime = (targetSec: number) => {
    const maxT = videoDuration > 0 ? videoDuration : Math.max(targetSec, 0);
    const clamped = Math.max(0, Math.min(maxT, targetSec));
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
    }
    setCurrentTime(clamped);
  };

  const seekToSegment = (idx: number) => {
    setActiveCueIndex(idx);
    const seg = segments[idx];
    if (seg) {
      handleSeekTime(Math.max(0, seg.start + 0.02));
    }
  };

  const handleUpdateCueTime = (idx: number, nextStart: number, nextEnd: number) => {
    setSegments((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const maxDur = videoDuration > 0 ? videoDuration : Math.max(nextEnd, 99999);
      const s = Math.max(0, Math.min(maxDur - 0.2, Number(nextStart.toFixed(2))));
      const e = Math.max(s + 0.2, Math.min(maxDur, Number(nextEnd.toFixed(2))));
      return prev.map((seg, i) => (i === idx ? { ...seg, start: s, end: e } : seg));
    });
  };

  const handleCommitCueTime = (idx: number, nextStart: number, nextEnd: number) => {
    setSegments((prev) => {
      if (idx < 0 || idx >= prev.length) return prev;
      const maxDur = videoDuration > 0 ? videoDuration : Math.max(nextEnd, 99999);
      const s = Math.max(0, Math.min(maxDur - 0.2, Number(nextStart.toFixed(2))));
      const e = Math.max(s + 0.2, Math.min(maxDur, Number(nextEnd.toFixed(2))));
      const updated = prev.map((seg, i) => (i === idx ? { ...seg, start: s, end: e } : seg));
      const reindexed = reindexSegments(updated);
      const newIdx = reindexed.findIndex((seg) => seg.start === s && seg.end === e);
      if (newIdx >= 0) setActiveCueIndex(newIdx);
      return reindexed;
    });
  };

  const handleAddCueAt = (targetStart?: number) => {
    const rawStart = Math.max(0, Number((targetStart ?? currentTime).toFixed(2)));
    const nextCue = segments.find((s) => s.start > rawStart + 0.15);
    let end = Number((rawStart + 2.0).toFixed(2));
    if (nextCue && nextCue.start - rawStart > 0.55) {
      end = Number(Math.min(end, nextCue.start - 0.04).toFixed(2));
    }
    if (videoDuration > 0) {
      end = Number(Math.min(end, Math.max(rawStart + 0.2, videoDuration)).toFixed(2));
    }
    const newText = isVi ? "Phụ đề mới" : "New subtitle";
    const next = reindexSegments([...segments, { id: segments.length + 1, start: rawStart, end, text: newText }]);
    const newIdx = next.findIndex((s) => s.start === rawStart && s.text === newText);
    setSegments(next);
    if (newIdx >= 0) setActiveCueIndex(newIdx);
    handleSeekTime(rawStart + 0.02);
  };

  const handleInsertCueAfter = (idx: number) => {
    const seg = segments[idx];
    if (!seg) return;
    handleAddCueAt(seg.end + 0.05);
  };

  const handleDeleteCue = (idx: number) => {
    if (idx < 0 || idx >= segments.length) return;
    const next = reindexSegments(segments.filter((_, i) => i !== idx));
    setSegments(next);
    if (next.length === 0) {
      setActiveCueIndex(-1);
    } else if (activeCueIndex >= next.length) {
      setActiveCueIndex(next.length - 1);
    } else if (idx < activeCueIndex) {
      setActiveCueIndex(activeCueIndex - 1);
    }
  };

  const handleSplitActiveCue = () => {
    if (activeCueIndex < 0 || activeCueIndex >= segments.length) return;
    const seg = segments[activeCueIndex];
    const tSplit = Number(currentTime.toFixed(2));
    if (tSplit < seg.start + 0.25 || tSplit > seg.end - 0.25) return;

    const words = seg.text.trim().split(/\s+/).filter(Boolean);
    let leftText = seg.text;
    let rightText = "";
    if (words.length >= 2) {
      const ratio = (tSplit - seg.start) / Math.max(0.1, seg.end - seg.start);
      const splitIdx = Math.max(1, Math.min(words.length - 1, Math.round(words.length * ratio)));
      leftText = words.slice(0, splitIdx).join(" ");
      rightText = words.slice(splitIdx).join(" ");
    }

    const leftSeg: SubtitleSegment = {
      id: seg.id,
      start: seg.start,
      end: Number((tSplit - 0.02).toFixed(2)),
      text: leftText,
    };
    const rightSeg: SubtitleSegment = {
      id: seg.id + 1,
      start: tSplit,
      end: seg.end,
      text: rightText || (isVi ? "Phụ đề mới" : "New subtitle"),
    };

    const next = reindexSegments([
      ...segments.slice(0, activeCueIndex),
      leftSeg,
      rightSeg,
      ...segments.slice(activeCueIndex + 1),
    ]);
    setSegments(next);
    setActiveCueIndex(Math.min(next.length - 1, activeCueIndex + 1));
  };

  const handleSetEdgeToCurrentTime = (idx: number, edge: "start" | "end") => {
    const seg = segments[idx];
    if (!seg) return;
    const tNow = Number(currentTime.toFixed(2));
    if (edge === "start") {
      handleCommitCueTime(idx, Math.min(tNow, seg.end - 0.2), seg.end);
    } else {
      handleCommitCueTime(idx, seg.start, Math.max(tNow, seg.start + 0.2));
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const voPreviewGenerating =
    selectedJob?.subtitle_style?.voiceover_preview_status === "GENERATING";
  const voSampleGenerating =
    selectedJob?.subtitle_style?.voiceover_sample_status === "GENERATING";

  const { intervalSec } = useAdaptivePoll({
    enabled:
      Boolean(selectedJob?.id) &&
      (selectedJobIsActive || voPreviewGenerating || voSampleGenerating) &&
      Boolean(backendOnline),
    resetKey: pollResetTick,
    onPoll: async () => {
      if (!selectedJob?.id) return false;
      const detail = await api.getJob(selectedJob.id);
      const prevPreviewStatus = selectedJob.subtitle_style?.voiceover_preview_status;
      const nextPreviewStatus = detail.subtitle_style?.voiceover_preview_status;
      const prevSampleStatus = selectedJob.subtitle_style?.voiceover_sample_status;
      const nextSampleStatus = detail.subtitle_style?.voiceover_sample_status;
      const changed =
        detail.status !== selectedJob.status ||
        detail.final_video_r2_key !== selectedJob.final_video_r2_key ||
        nextPreviewStatus !== prevPreviewStatus ||
        nextSampleStatus !== prevSampleStatus ||
        detail.subtitle_style?.voiceover_preview_ts !== selectedJob.subtitle_style?.voiceover_preview_ts ||
        detail.subtitle_style?.voiceover_sample_ts !== selectedJob.subtitle_style?.voiceover_sample_ts ||
        detail.voiceover_preview_url !== selectedJob.voiceover_preview_url ||
        detail.voiceover_sample_url !== selectedJob.voiceover_sample_url;
      setJobs((prev) => prev.map((j) => (j.id === detail.id ? detail : j)));
      if (detail.status === "READY" && selectedJob.status !== "READY") {
        showToast(
          isVi
            ? "Render hoàn tất! Bạn có thể xem bản thành phẩm hoặc tải về."
            : "Render complete! You can now preview or download the final MP4."
        );
      } else if (nextSampleStatus === "READY" && prevSampleStatus === "GENERATING") {
        showToast(
          isVi
            ? "Đã tạo xong câu nghe thử! Bấm phát ngay bên dưới để kiểm tra."
            : "Selected cue audition is ready! Play it below."
        );
      } else if (nextSampleStatus === "FAILED" && prevSampleStatus === "GENERATING") {
        const rawErr = detail.subtitle_style?.voiceover_sample_error || "";
        const isTechErr = /\/home\/|\/usr\/|backend\.|traceback|cannot import|github|modal|render|worker|supabase|http\s*5\d\d/i.test(rawErr);
        setErrorMsg(
          !rawErr || isTechErr
            ? isVi
              ? "Không thể tạo câu nghe thử lúc này. Vui lòng thử lại sau ít phút."
              : "Could not generate cue audition right now. Please try again shortly."
            : rawErr
        );
      } else if (nextPreviewStatus === "READY" && prevPreviewStatus === "GENERATING") {
        showToast(
          isVi
            ? "Đã tạo xong giọng đọc toàn bộ phụ đề! Bấm \"Ghép thử video\" để nghe khớp hình."
            : "Full AI voiceover is ready! Click \"Sync video\" to audition."
        );
      } else if (nextPreviewStatus === "FAILED" && prevPreviewStatus === "GENERATING") {
        const rawErr = detail.subtitle_style?.voiceover_preview_error || "";
        const isTechErr = /\/home\/|\/usr\/|backend\.|traceback|cannot import|github|modal|render|worker|supabase|http\s*5\d\d/i.test(rawErr);
        setErrorMsg(
          !rawErr || isTechErr
            ? isVi
              ? "Không thể tạo bản nghe thử giọng đọc lúc này. Vui lòng thử lại sau ít phút."
              : "Could not generate voiceover preview right now. Please try again shortly."
            : rawErr
        );
      } else if (detail.status === "FAILED" && detail.error_message) {
        setErrorMsg(detail.error_message);
      }
      return changed;
    },
  });

  const handleSaveDraft = async () => {
    if (!selectedJob) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await api.updateJob(selectedJob.id, {
        vi_segments_json: segments,
        selected_caption: selectedCaption,
        hardsub_mode: hardsubMode,
        subtitle_style: currentSubtitleStyle(),
      });
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      showToast(t.review.savedToast);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save edits");
    } finally {
      setSaving(false);
    }
  };

  const handleApproveRender = async () => {
    if (!selectedJob) return;
    const ok = await confirm({
      title: isVi ? "Duyệt & bắt đầu render video?" : "Approve & start final render?",
      description: isVi
        ? "Hệ thống sẽ đốt cứng phụ đề và caption đã chọn vào video bằng FFmpeg (CRF 18, BT.709). Quá trình này có thể mất vài chục giây đến vài phút."
        : "FFmpeg will burn subtitles into the video using your current style settings (CRF 18, BT.709).",
      confirmLabel: isVi ? "Duyệt & Render" : "Approve & Render",
      tone: "accent",
    });
    if (!ok) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      const updated = await api.approveJob(selectedJob.id, {
        vi_segments_json: segments,
        selected_caption: selectedCaption,
        hardsub_mode: hardsubMode,
        subtitle_style: currentSubtitleStyle(),
      });
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      setPollResetTick((n) => n + 1);
      showToast(t.review.approvedToast);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to approve job");
    } finally {
      setSaving(false);
    }
  };

  const shouldRenderOverlay =
    showSubOverlay &&
    !showingBurnedFinal &&
    Boolean(activeSubtitleText) &&
    (isDragging || resizingSide !== null || !isPlaying || liveCueIndex !== -1);

  return (
    <div className="space-y-6">
      {/* Header + Job Picker */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
            {t.review.title}
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t.review.subtitle}</p>
        </div>

        <div className="w-full md:w-80">
          <label className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {t.review.selectJob}
          </label>
          <select
            value={selectedJobId}
            onChange={(e) => setSelectedJobId(e.target.value)}
            className="input-field"
          >
            {jobs.map((job) => (
              <option key={job.id} value={job.id}>
                [{job.status}] {(job.source_title || job.source_url).slice(0, 46)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {toast && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {!selectedJob ? (
        <div className="surface-card p-12 text-center text-sm text-zinc-500">
          {t.review.noJobs}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Real-time Video + Draggable Subtitle Preview + Typography Controls */}
          <div className={effectiveLandscape ? "lg:col-span-6 space-y-3" : "lg:col-span-5 space-y-3"}>
            <div className="surface-card p-4 space-y-3.5">
              {/* Top Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selectedJob.status} />
                  {selectedJobIsActive && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      {isVi ? `Tự cập nhật · ${intervalSec}s` : `Auto-sync · ${intervalSec}s`}
                    </span>
                  )}
                  {voSyncActive && !showingBurnedFinal && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D94A27]/30 bg-[#D94A27]/10 px-2 py-0.5 text-[10px] font-medium text-[#D94A27] dark:border-[#F06441]/30 dark:bg-[#F06441]/15 dark:text-[#F06441]">
                      <Clapperboard className="h-3 w-3" />
                      {isVi ? "Ghép thử giọng đọc" : "Live VO Sync"}
                    </span>
                  )}
                  <span className="font-mono text-[11px] text-zinc-500">
                    {formatTimestamp(currentTime)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5 text-[11px] font-medium dark:border-zinc-800 dark:bg-zinc-900">
                    <button
                      type="button"
                      onClick={() => setAspectMode("auto")}
                      className={`rounded px-2 py-0.5 transition ${
                        aspectMode === "auto"
                          ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                          : "text-zinc-500"
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => setAspectMode("9:16")}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
                        aspectMode === "9:16"
                          ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                          : "text-zinc-500"
                      }`}
                    >
                      <Smartphone className="h-3 w-3" />
                      9:16
                    </button>
                    <button
                      type="button"
                      onClick={() => setAspectMode("16:9")}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 transition ${
                        aspectMode === "16:9"
                          ? "bg-white text-zinc-900 shadow-subtle dark:bg-zinc-800 dark:text-zinc-100"
                          : "text-zinc-500"
                      }`}
                    >
                      <Monitor className="h-3 w-3" />
                      16:9
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowSubOverlay((v) => !v)}
                    title={showSubOverlay ? "Hide subtitle overlay" : "Show subtitle overlay"}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#0F1115] dark:text-zinc-300"
                  >
                    {showSubOverlay ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* Raw vs Final Rendered Switch */}
              {selectedJob.raw_video_url && selectedJob.final_video_url && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSource("raw");
                      setShowSubOverlay(true);
                    }}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                      videoSource === "raw"
                        ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                        : "border-[var(--border)] text-[var(--muted)]"
                    }`}
                  >
                    Raw + Live Sub
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setVideoSource("final");
                      setShowSubOverlay(false);
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      videoSource === "final"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-200"
                        : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    Rendered Final (Burned)
                  </button>
                </div>
              )}

              {/* Video Frame with Draggable Subtitle */}
              <div
                ref={frameRef}
                style={
                  outputAspect === "1:1"
                    ? { aspectRatio: "1 / 1" }
                    : outputAspect === "9:16"
                    ? { aspectRatio: "9 / 16" }
                    : outputAspect === "16:9"
                    ? { aspectRatio: "16 / 9" }
                    : aspectMode === "auto" && videoMeta
                    ? {
                        aspectRatio:
                          videoRotate === 90 || videoRotate === 270
                            ? `${videoMeta.height} / ${videoMeta.width}`
                            : `${videoMeta.width} / ${videoMeta.height}`,
                      }
                    : undefined
                }
                className={`relative mx-auto select-none overflow-hidden rounded-xl border border-zinc-200 bg-black shadow-card dark:border-zinc-700 ${
                  outputAspect === "1:1"
                    ? "w-full max-w-[380px]"
                    : outputAspect === "9:16"
                    ? "w-full max-w-[300px]"
                    : outputAspect === "16:9"
                    ? "w-full"
                    : aspectMode === "auto" && videoMeta
                    ? effectiveLandscape
                      ? "w-full"
                      : "w-full max-w-[300px]"
                    : effectiveLandscape
                    ? "aspect-video w-full"
                    : "aspect-[9/16] w-full max-w-[300px]"
                }`}
              >
                {/* Blurred background canvas (matches FFmpeg blur_bg framing) */}
                {!showingBurnedFinal && outputAspect !== "original" && aspectFit === "blur_bg" && (
                  <canvas
                    ref={blurCanvasRef}
                    width={160}
                    height={160}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-90"
                  />
                )}

                {activeVideoUrl ? (
                  <video
                    ref={videoRef}
                    key={activeVideoUrl}
                    src={activeVideoUrl}
                    controls
                    playsInline
                    style={
                      !showingBurnedFinal
                        ? {
                            filter: videoCssFilter,
                            transform: videoCssTransform || undefined,
                          }
                        : undefined
                    }
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      if (v.videoWidth > 0 && v.videoHeight > 0) {
                        setVideoMeta({ width: v.videoWidth, height: v.videoHeight });
                        setDetectedLandscape(v.videoWidth > v.videoHeight);
                      }
                      if (Number.isFinite(v.duration) && v.duration > 0) {
                        setVideoDuration(v.duration);
                      }
                      if (!showingBurnedFinal) {
                        v.playbackRate = Math.max(0.5, Math.min(2.0, videoSpeed));
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const tNow = e.currentTarget.currentTime;
                      setCurrentTime(tNow);
                      if (
                        voSyncActiveRef.current &&
                        !showingBurnedFinal &&
                        voEngineRef.current === "vieneu" &&
                        selectedJob?.voiceover_preview_url
                      ) {
                        syncFullPreviewToVideoTime(tNow, !e.currentTarget.paused);
                      }
                      if (
                        !showingBurnedFinal &&
                        trimEnd !== null &&
                        trimEnd > trimStart &&
                        tNow >= trimEnd &&
                        !e.currentTarget.paused
                      ) {
                        e.currentTarget.pause();
                      }
                    }}
                    onWaiting={() => {
                      if (voFullAudioRef.current && !voFullAudioRef.current.paused) {
                        voFullAudioRef.current.pause();
                      }
                    }}
                    onPlaying={(e) => {
                      if (
                        voSyncActiveRef.current &&
                        !showingBurnedFinal &&
                        voEngineRef.current === "vieneu" &&
                        selectedJob?.voiceover_preview_url
                      ) {
                        syncFullPreviewToVideoTime(e.currentTarget.currentTime, true);
                      }
                    }}
                    onSeeked={(e) => {
                      const tNow = e.currentTarget.currentTime;
                      setCurrentTime(tNow);
                      stopSyncCueAudio();
                      voLastPlayedIdxRef.current = -1;
                      if (voSyncActiveRef.current && !showingBurnedFinal) {
                        if (voEngineRef.current === "vieneu" && selectedJob?.voiceover_preview_url) {
                          syncFullPreviewToVideoTime(tNow, !e.currentTarget.paused);
                        } else {
                          const seekIdx = segmentsRef.current.findIndex((s) => s.end >= tNow);
                          if (seekIdx >= 0) {
                            void prefetchCuesFrom(seekIdx, 3);
                            if (!e.currentTarget.paused && tNow >= segmentsRef.current[seekIdx].start) {
                              voLastPlayedIdxRef.current = seekIdx;
                              playSyncCue(seekIdx, tNow);
                            }
                          }
                        }
                      }
                    }}
                    onPlay={(e) => {
                      const v = e.currentTarget;
                      if (!showingBurnedFinal && (trimStart > 0.01 || (trimEnd !== null && trimEnd > trimStart))) {
                        const maxPlayEnd = trimEnd !== null && trimEnd > trimStart ? trimEnd : videoDuration || Infinity;
                        if (v.currentTime < trimStart - 0.05 || v.currentTime >= maxPlayEnd - 0.05) {
                          v.currentTime = trimStart;
                        }
                      }
                      setIsPlaying(true);
                      if (voSyncActiveRef.current && !showingBurnedFinal) {
                        if (voEngineRef.current === "vieneu" && selectedJob?.voiceover_preview_url) {
                          syncFullPreviewToVideoTime(v.currentTime, true);
                        } else {
                          const a = voCueAudioRef.current;
                          if (a && !a.ended && voLastPlayedIdxRef.current === liveCueIndex) {
                            void a.play().catch(() => {});
                          } else {
                            voLastPlayedIdxRef.current = -1;
                          }
                        }
                      }
                    }}
                    onPause={() => {
                      setIsPlaying(false);
                      voCueAudioRef.current?.pause();
                      voFullAudioRef.current?.pause();
                    }}
                    className={`relative z-[1] h-full w-full transition-[filter] duration-100 ${
                      !showingBurnedFinal && outputAspect !== "original" && aspectFit === "crop"
                        ? "object-cover"
                        : !showingBurnedFinal && outputAspect !== "original" && aspectFit === "blur_bg"
                        ? "object-contain bg-transparent"
                        : "object-contain bg-black"
                    }`}
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center text-zinc-400">
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white">
                      <Play className="h-5 w-5 translate-x-0.5" />
                    </div>
                    <p className="text-xs font-medium text-zinc-300 line-clamp-2">
                      {selectedJob.source_title || selectedJob.source_url}
                    </p>
                  </div>
                )}

                {/* Painted Video Stage: overlays strictly match actual rendered video frame */}
                <div
                  ref={stageRef}
                  className="pointer-events-none absolute z-10 overflow-hidden"
                  style={
                    stageRect.width > 0
                      ? {
                          left: `${stageRect.left}px`,
                          top: `${stageRect.top}px`,
                          width: `${stageRect.width}px`,
                          height: `${stageRect.height}px`,
                        }
                      : { inset: 0 }
                  }
                >
                  {/* Blur Band Preview (follows dragged Y position & visibility mode) */}
                  {showSubOverlay &&
                    !showingBurnedFinal &&
                    hardsubMode === "blur" &&
                    (blurVisibility === "always" || shouldRenderOverlay) && (
                      <div
                        className="pointer-events-none absolute inset-x-0 h-[14%] bg-black/25 backdrop-blur-md"
                        style={{ top: `${Math.max(0, Math.min(86, posY - 7))}%` }}
                      />
                    )}

                  {/* CapCut-style Vertical Center Snap Crosshair Guide (auto-hides outside snap zone) */}
                  {(isDragging || draggingOverlayId !== null) && isSnappedCenterX && (
                    <div className="pointer-events-none absolute inset-0 z-10">
                      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[#38BDF8] shadow-[0_0_6px_rgba(56,189,248,0.95)]" />
                      <div
                        className="absolute inset-x-0 h-px -translate-y-1/2 border-t border-dashed border-[#38BDF8]/75"
                        style={{
                          top: `${
                            draggingOverlayId
                              ? textOverlays.find((o) => o.id === draggingOverlayId)?.pos_y_pct ?? 50
                              : posY
                          }%`,
                        }}
                      />
                      <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#38BDF8] shadow">
                        Center X · 50%
                      </span>
                    </div>
                  )}

                  {/* Draggable Pinned Text Overlays (titles, watermarks, CTAs) */}
                  {!showingBurnedFinal &&
                    textOverlays.map((ov) => {
                      const ovStart = ov.start || 0;
                      const ovEnd = ov.end && ov.end > 0 ? ov.end : Infinity;
                      const visible = currentTime >= ovStart - 0.02 && currentTime <= ovEnd + 0.02;
                      if (!visible && activeOverlayId !== ov.id) return null;
                      const ovFontPx = Math.max(8, (ov.font_size / playResY) * stageHeight);
                      const isSel = activeOverlayId === ov.id;
                      return (
                        <div
                          key={ov.id}
                          onPointerDown={(e) => handleTextOverlayPointerDown(ov.id, e)}
                          onPointerMove={(e) => handleTextOverlayPointerMove(ov.id, e)}
                          onPointerUp={(e) => handleTextOverlayPointerUp(ov.id, e)}
                          onPointerCancel={(e) => handleTextOverlayPointerUp(ov.id, e)}
                          style={{
                            left: `${ov.pos_x_pct}%`,
                            top: `${ov.pos_y_pct}%`,
                            transform: "translate(-50%, -50%)",
                            touchAction: "none",
                            fontFamily: `"${fontName}", sans-serif`,
                            fontSize: `${ovFontPx.toFixed(1)}px`,
                            color: ov.color,
                            fontWeight: ov.bold ? 700 : 400,
                            backgroundColor:
                              ov.bg_opacity > 0 ? hexToRgba(ov.bg_color, ov.bg_opacity / 100) : "transparent",
                            padding: ov.bg_opacity > 0 ? "3px 8px" : "1px 3px",
                            textShadow: ov.bg_opacity === 0 ? buildOutlineShadow(1.5, "#000000") : "none",
                          }}
                          className={`pointer-events-auto absolute z-20 max-w-[92%] whitespace-pre-wrap break-words rounded text-center leading-tight cursor-grab active:cursor-grabbing ${
                            isSel
                              ? "ring-2 ring-indigo-400 ring-offset-1 ring-offset-black/30"
                              : "hover:ring-1 hover:ring-white/60"
                          }`}
                        >
                          {ov.text}
                        </div>
                      );
                    })}

                  {/* Draggable & Resizable Real-Time Subtitle Box */}
                  {shouldRenderOverlay && (
                    <div
                      onPointerDown={handleOverlayPointerDown}
                      onPointerMove={handleOverlayPointerMove}
                      onPointerUp={handleOverlayPointerUp}
                      onPointerCancel={handleOverlayPointerUp}
                      style={{
                        left: `${posX}%`,
                        top: `${posY}%`,
                        width: `${boxWidthPct}%`,
                        transform: "translate(-50%, -50%)",
                        touchAction: "none",
                      }}
                      title="Kéo giữa để di chuyển · Kéo 2 cạnh trái/phải để đổi độ rộng box"
                      className={`pointer-events-auto group absolute z-20 cursor-grab active:cursor-grabbing rounded transition-shadow ${
                        isDragging || resizingSide
                          ? isSnappedCenterX
                            ? "ring-2 ring-[#38BDF8] ring-offset-1 ring-offset-black/40"
                            : "ring-2 ring-[#D94A27] ring-offset-1 ring-offset-black/40"
                          : "hover:ring-1 hover:ring-white/70"
                      }`}
                    >
                      {/* Left Resize Handle */}
                      <div
                        onPointerDown={(e) => handleResizePointerDown("left", e)}
                        onPointerMove={handleResizePointerMove}
                        onPointerUp={handleResizePointerUp}
                        onPointerCancel={handleResizePointerUp}
                        className="absolute -left-1.5 top-1/2 z-30 h-6 w-2.5 -translate-y-1/2 cursor-ew-resize rounded-full bg-white/80 opacity-0 shadow transition group-hover:opacity-100"
                      />
                      {/* Right Resize Handle */}
                      <div
                        onPointerDown={(e) => handleResizePointerDown("right", e)}
                        onPointerMove={handleResizePointerMove}
                        onPointerUp={handleResizePointerUp}
                        onPointerCancel={handleResizePointerUp}
                        className="absolute -right-1.5 top-1/2 z-30 h-6 w-2.5 -translate-y-1/2 cursor-ew-resize rounded-full bg-white/80 opacity-0 shadow transition group-hover:opacity-100"
                      />

                      <div
                        style={{
                          fontFamily: `"${fontName}", sans-serif`,
                          fontSize: `${previewFontPx.toFixed(1)}px`,
                          lineHeight: lineHeight,
                          padding: `${previewPaddingY}px ${previewPaddingX}px`,
                          color: textColor,
                          fontWeight: isBold ? 700 : 400,
                          fontStyle: isItalic ? "italic" : "normal",
                          backgroundColor:
                            hardsubMode === "box_overlay"
                              ? hexToRgba(boxColor, boxOpacity / 100)
                              : "transparent",
                          textShadow:
                            hardsubMode === "box_overlay"
                              ? "none"
                              : buildOutlineShadow(previewOutlinePx, outlineColor),
                        }}
                        className="w-full whitespace-pre-wrap break-words rounded text-center"
                      >
                        {activeSubtitleText}
                      </div>
                    </div>
                  )}

                  {/* Safe Zone Guide (9:16 vertical mode) */}
                  {!effectiveLandscape && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[15%] border-t border-dashed border-white/20 bg-black/15 px-2 py-1 text-center text-[9px] text-white/55">
                      TikTok / Reels UI Zone
                    </div>
                  )}
                </div>
              </div>

              {/* Compact CapCut Transport Bar (Undo/Redo, Frame Step, Play/Pause, Speed) */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-[#0F1115]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={historyPast.length === 0}
                    onClick={handleUndo}
                    title={isVi ? "Hoàn tác (Ctrl+Z)" : "Undo (Ctrl+Z)"}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-35 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Undo2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={historyFuture.length === 0}
                    onClick={handleRedo}
                    title={isVi ? "Làm lại (Ctrl+Y)" : "Redo (Ctrl+Y)"}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 disabled:opacity-35 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <Redo2 className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSeekTime(currentTime - 1)}
                    className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    title={isVi ? "Lùi 1s (Shift+←)" : "Back 1s"}
                  >
                    -1s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSeekTime(currentTime - 0.1)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    title={isVi ? "Lùi 0.1s (←)" : "Step back 0.1s"}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      if (v.paused) void v.play().catch(() => {});
                      else v.pause();
                    }}
                    title={isVi ? "Phát / Tạm dừng (Space)" : "Play / Pause (Space)"}
                    className="inline-flex h-6 w-8 items-center justify-center rounded bg-[#121212] text-white hover:bg-zinc-800 dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  >
                    {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 translate-x-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSeekTime(currentTime + 0.1)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    title={isVi ? "Tiến 0.1s (→)" : "Step forward 0.1s"}
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSeekTime(currentTime + 1)}
                    className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                    title={isVi ? "Tiến 1s (Shift+→)" : "Forward 1s"}
                  >
                    +1s
                  </button>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                  {Math.abs(videoSpeed - 1) > 0.01 && (
                    <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {videoSpeed.toFixed(2).replace(/\.?0+$/, "")}x
                    </span>
                  )}
                  <span className="hidden sm:inline" title="Space: Play/Pause · ←/→: ±0.1s · S: Split · Ctrl+Z: Undo">
                    Space · ←/→ · S
                  </span>
                </div>
              </div>

              {/* CapCut-style Multi-track Timeline (Video Trim + Subtitles + Text Overlays) */}
              <SubtitleTimeline
                segments={segments}
                activeCueIndex={activeCueIndex}
                currentTime={currentTime}
                duration={videoDuration}
                isVi={isVi}
                onSeek={handleSeekTime}
                onSelectCue={setActiveCueIndex}
                onUpdateCueTime={handleUpdateCueTime}
                onAddAtPlayhead={() => handleAddCueAt()}
                onSplitActive={handleSplitActiveCue}
                onDeleteActive={() => handleDeleteCue(activeCueIndex)}
                trimStart={trimStart}
                trimEnd={trimEnd}
                onUpdateTrim={(s, e) => handleUpdateVideoEdits({ trim_start: s, trim_end: e })}
                textOverlays={textOverlays}
                activeOverlayId={activeOverlayId}
                onSelectOverlay={(id) => {
                  setActiveOverlayId(id);
                  if (id) setStudioTab("overlay");
                }}
              />

              {/* 4-Tab CapCut Inspector */}
              <div className="grid grid-cols-4 gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 text-[11px] font-medium">
                {(
                  [
                    { id: "subtitle", labelVi: "Phụ đề", labelEn: "Style", icon: Type },
                    { id: "video", labelVi: "Video", labelEn: "Video", icon: Film },
                    { id: "overlay", labelVi: "Chữ nổi", labelEn: "Text", icon: Sparkles },
                    { id: "voiceover", labelVi: "Giọng đọc", labelEn: "Voice", icon: Volume2 },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = studioTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStudioTab(tab.id)}
                      className={`inline-flex min-w-0 flex-col items-center justify-center gap-0.5 rounded px-1 py-1.5 transition-colors duration-150 sm:flex-row sm:gap-1 sm:px-1.5 ${
                        active
                          ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                          : "text-[var(--muted)] hover:text-[var(--text)]"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 sm:h-3 sm:w-3" />
                      <span className="w-full truncate text-center sm:w-auto">{isVi ? tab.labelVi : tab.labelEn}</span>
                    </button>
                  );
                })}
              </div>

              {/* TAB: Subtitle Style & Presets */}
              {studioTab === "subtitle" && (
                <>
                  {/* Quick CapCut Subtitle Style Presets */}
                  <div className="flex flex-wrap gap-1">
                    {SUB_STYLE_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setHardsubMode(preset.mode);
                          setTextColor(preset.textColor);
                          setOutlineColor(preset.outlineColor);
                          setOutlineWidth(preset.outlineWidth);
                          setBoxColor(preset.boxColor);
                          setBoxOpacity(preset.boxOpacity);
                          setIsBold(preset.bold);
                          setIsItalic(preset.italic);
                          setIsUppercase(preset.uppercase);
                        }}
                        className="rounded-md border border-zinc-200 bg-white px-2 py-1 text-[10px] font-medium text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                      >
                        {isVi ? preset.labelVi : preset.labelEn}
                      </button>
                    ))}
                  </div>

                  {/* Drag Hint + Position Controls */}
                  <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 space-y-3 dark:border-zinc-800 dark:bg-[#0F1115]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                        <Move className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        X: <span className="font-mono">{posX.toFixed(0)}%</span> · Y:{" "}
                        <span className="font-mono">{posY.toFixed(0)}%</span>
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setIsBold((v) => !v)}
                          title={isVi ? "In đậm" : "Bold"}
                          className={`rounded border px-1.5 py-0.5 text-[11px] font-bold ${
                            isBold
                              ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                              : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                          }`}
                        >
                          B
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsItalic((v) => !v)}
                          title={isVi ? "In nghiêng" : "Italic"}
                          className={`rounded border px-1.5 py-0.5 text-[11px] italic font-serif ${
                            isItalic
                              ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                              : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                          }`}
                        >
                          I
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsUppercase((v) => !v)}
                          title={isVi ? "IN HOA toàn bộ" : "Uppercase"}
                          className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            isUppercase
                              ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                              : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                          }`}
                        >
                          AA
                        </button>
                        <button
                          type="button"
                          onClick={() => setPosX(50)}
                          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          <AlignCenterHorizontal className="h-3 w-3" />
                          X=50%
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPosX(50);
                            setPosY(effectiveLandscape ? 86 : 82);
                            setFontName("Be Vietnam Pro");
                            setFontSize(48);
                            setBoxOpacity(70);
                            setBoxWidthPct(86);
                            setBoxPadding(10);
                            setLineHeight(1.4);
                            setTextColor("#FFFFFF");
                            setOutlineColor("#000000");
                            setOutlineWidth(3);
                            setBoxColor("#000000");
                            setIsBold(true);
                            setIsItalic(false);
                            setIsUppercase(false);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {/* Text & Outline / Box Colors */}
                    <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                      <div className="space-y-1">
                        <span className="text-zinc-600 dark:text-zinc-400">
                          {isVi ? "Màu chữ" : "Text Color"}
                        </span>
                        <div className="flex items-center gap-1">
                          {SUB_TEXT_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setTextColor(hex)}
                              style={{ backgroundColor: hex }}
                              className={`h-5 w-5 rounded border ${
                                textColor.toUpperCase() === hex ? "ring-2 ring-[#D94A27] border-white" : "border-zinc-300"
                              }`}
                            />
                          ))}
                          <input
                            type="color"
                            value={textColor}
                            onChange={(e) => setTextColor(e.target.value)}
                            className="h-5 w-6 cursor-pointer rounded border border-zinc-300 bg-transparent p-0"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-zinc-600 dark:text-zinc-400">
                          {hardsubMode === "box_overlay"
                            ? isVi
                              ? "Màu hộp nền"
                              : "Box Color"
                            : isVi
                            ? "Màu viền chữ"
                            : "Outline Color"}
                        </span>
                        <div className="flex items-center gap-1">
                          {SUB_OUTLINE_SWATCHES.map((hex) => {
                            const currentHex = hardsubMode === "box_overlay" ? boxColor : outlineColor;
                            return (
                              <button
                                key={hex}
                                type="button"
                                onClick={() =>
                                  hardsubMode === "box_overlay" ? setBoxColor(hex) : setOutlineColor(hex)
                                }
                                style={{ backgroundColor: hex }}
                                className={`h-5 w-5 rounded border ${
                                  currentHex.toUpperCase() === hex ? "ring-2 ring-[#D94A27] border-white" : "border-zinc-300"
                                }`}
                              />
                            );
                          })}
                          <input
                            type="color"
                            value={hardsubMode === "box_overlay" ? boxColor : outlineColor}
                            onChange={(e) =>
                              hardsubMode === "box_overlay"
                                ? setBoxColor(e.target.value)
                                : setOutlineColor(e.target.value)
                            }
                            className="h-5 w-6 cursor-pointer rounded border border-zinc-300 bg-transparent p-0"
                          />
                        </div>
                      </div>
                    </div>

                    {hardsubMode !== "box_overlay" && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-zinc-600 dark:text-zinc-400">
                            {isVi ? "Độ dày viền chữ" : "Outline Width"}
                          </span>
                          <span className="font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            {outlineWidth.toFixed(1)}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={6}
                          step={0.5}
                          value={outlineWidth}
                          onChange={(e) => setOutlineWidth(Number(e.target.value))}
                          className="w-full accent-[#D94A27]"
                        />
                      </div>
                    )}

                {/* Font Family Selector (loaded dynamically from presets/fonts/) */}
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Font chữ / Font Family ({availableFonts.length || 2})
                  </label>
                  <select
                    value={fontName}
                    onChange={(e) => setFontName(e.target.value)}
                    style={{ fontFamily: `"${fontName}", sans-serif` }}
                    className="input-field py-1.5 text-xs"
                  >
                    {availableFonts.length > 0 ? (
                      availableFonts.map((f) => (
                        <option
                          key={f.family}
                          value={f.family}
                          style={{ fontFamily: `"${f.family}", sans-serif` }}
                        >
                          {f.family} ({f.file_count} files)
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="Be Vietnam Pro">Be Vietnam Pro</option>
                        <option value="Montserrat">Montserrat</option>
                      </>
                    )}
                  </select>
                </div>

                {/* Font Size Slider + Stepper */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                      <Type className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      Cỡ chữ / Font Size
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFontSize((s) => Math.max(24, s - 2))}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-12 text-center font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {fontSize}px
                      </span>
                      <button
                        type="button"
                        onClick={() => setFontSize((s) => Math.min(96, s + 2))}
                        className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={96}
                    step={2}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-[#D94A27]"
                  />
                </div>

                {/* Box Width, Padding & Line Spacing */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Độ rộng box / Width
                      </span>
                      <span className="font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {boxWidthPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={35}
                      max={96}
                      step={1}
                      value={boxWidthPct}
                      onChange={(e) => setBoxWidthPct(Number(e.target.value))}
                      className="w-full accent-[#D94A27]"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-zinc-600 dark:text-zinc-400">
                        Giãn dòng / Line Height
                      </span>
                      <span className="font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                        {lineHeight.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.15}
                      max={1.85}
                      step={0.05}
                      value={lineHeight}
                      onChange={(e) => setLineHeight(Number(e.target.value))}
                      className="w-full accent-[#D94A27]"
                    />
                  </div>
                </div>

                {/* Box Padding & Opacity (when box_overlay mode) */}
                {hardsubMode === "box_overlay" && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-600 dark:text-zinc-400">
                          Đệm lề box / Padding
                        </span>
                        <span className="font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          {boxPadding}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={4}
                        max={24}
                        step={1}
                        value={boxPadding}
                        onChange={(e) => setBoxPadding(Number(e.target.value))}
                        className="w-full accent-[#D94A27]"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-zinc-600 dark:text-zinc-400">
                          Độ đậm nền / Opacity
                        </span>
                        <span className="font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          {boxOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={100}
                        step={5}
                        value={boxOpacity}
                        onChange={(e) => setBoxOpacity(Number(e.target.value))}
                        className="w-full accent-[#D94A27]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Hardsub Mode Selector (shown inside Style tab) */}
              <div className="grid grid-cols-3 rounded-md border border-[var(--border)] bg-[var(--surface)] p-0.5 gap-0.5">
                {(["box_overlay", "blur", "clean"] as HardsubMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setHardsubMode(m)}
                    className={`rounded px-2 py-1.5 text-xs font-medium transition-colors duration-150 ${
                      hardsubMode === m
                        ? "bg-[#121212] text-white dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                        : "text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    {t.hardsub[m]}
                  </button>
                ))}
              </div>

              {hardsubMode === "blur" && (
                <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2.5 space-y-2">
                  <div className="text-[11px] font-medium text-[var(--text)]">
                    {isVi ? "Hiển thị vùng làm mờ" : "Blur band visibility"}
                  </div>
                  <div className="grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5 gap-0.5">
                    {(
                      [
                        {
                          id: "with_subtitle" as BlurVisibilityMode,
                          label: isVi ? "Theo phụ đề" : "With subtitles",
                        },
                        {
                          id: "always" as BlurVisibilityMode,
                          label: isVi ? "Xuyên suốt video" : "Always on",
                        },
                      ]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBlurVisibility(opt.id)}
                        className={`rounded px-2 py-1.5 text-xs font-medium transition-colors duration-150 ${
                          blurVisibility === opt.id
                            ? "bg-[#D94A27] text-white"
                            : "text-[var(--muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] leading-snug text-[var(--muted)]">
                    {blurVisibility === "with_subtitle"
                      ? isVi
                        ? "Chỉ làm mờ khi có dòng phụ đề hiển thị, tránh che video ở đoạn không có chữ."
                        : "Only blurs while subtitles are visible, leaving empty scenes unobstructed."
                      : isVi
                        ? "Giữ dải làm mờ liên tục từ đầu đến cuối video."
                        : "Keeps the blur band visible throughout the entire video."}
                  </p>
                </div>
              )}
              </>
              )}

              {/* TAB: CapCut Video Editing (Trim, Speed, Flip, Rotate, Zoom, Aspect, Color, Volume) */}
              {studioTab === "video" && (
                <ReviewVideoControls
                  edits={videoEdits}
                  duration={videoDuration}
                  currentTime={currentTime}
                  isVi={isVi}
                  onChange={handleUpdateVideoEdits}
                  onResetAll={() => setVideoEdits(DEFAULT_VIDEO_EDITS)}
                />
              )}

              {/* TAB: Pinned Text Overlays (Titles, Watermarks, CTAs) */}
              {studioTab === "overlay" && (
                <ReviewOverlayControls
                  overlays={textOverlays}
                  activeOverlayId={activeOverlayId}
                  currentTime={currentTime}
                  duration={videoDuration}
                  isVi={isVi}
                  onSelectOverlay={setActiveOverlayId}
                  onAddOverlay={handleAddOverlay}
                  onUpdateOverlay={handleUpdateOverlay}
                  onDuplicateOverlay={handleDuplicateOverlay}
                  onDeleteOverlay={handleDeleteOverlay}
                />
              )}

              {/* TAB: Pro AI Voiceover & Audio Studio (Edge Neural + VieNeu-TTS) */}
              {studioTab === "voiceover" && (
                <ReviewVoiceoverControls
                  isVi={isVi}
                  targetLanguage={selectedJob.target_language}
                  hasSegments={segments.length > 0}
                  segmentCount={segments.length}
                  hasVideo={Boolean(activeVideoUrl)}
                  enabled={voEnabled}
                  onToggleEnabled={setVoEnabled}
                  engine={voEngine}
                  onChangeEngine={handleChangeVoEngine}
                  voices={filteredTtsVoices}
                  presets={ttsPresets}
                  fxPresets={ttsFxPresets}
                  voice={voVoice}
                  onChangeVoice={(next) => {
                    stopVoicePreview();
                    setVoVoice(next);
                  }}
                  preset={voPreset}
                  onApplyPreset={handleApplyVoicePreset}
                  voiceFx={voFx}
                  onChangeVoiceFx={setVoFx}
                  ratePct={voRatePct}
                  onChangeRatePct={(v) => {
                    setVoRatePct(v);
                    setVoPreset("custom");
                  }}
                  pitchHz={voPitchHz}
                  onChangePitchHz={(v) => {
                    setVoPitchHz(v);
                    setVoPreset("custom");
                  }}
                  voiceVol={voVoiceVol}
                  onChangeVoiceVol={setVoVoiceVol}
                  originalVol={voOriginalVol}
                  onChangeOriginalVol={setVoOriginalVol}
                  offsetSec={voOffsetSec}
                  onChangeOffsetSec={setVoOffsetSec}
                  fadeIn={voFadeIn}
                  onChangeFadeIn={setVoFadeIn}
                  fadeOut={voFadeOut}
                  onChangeFadeOut={setVoFadeOut}
                  autoDucking={voAutoDucking}
                  onToggleAutoDucking={setVoAutoDucking}
                  normalize={voNormalize}
                  onToggleNormalize={setVoNormalize}
                  denoise={voDenoise}
                  onToggleDenoise={setVoDenoise}
                  edgePreviewLoading={voPreviewLoading}
                  edgePreviewPlaying={voPreviewPlaying}
                  onPreviewEdgeSample={() => void handlePreviewVoice()}
                  voSyncActive={voSyncActive}
                  voSyncBuffering={voSyncBuffering}
                  voCachedCount={voCachedCount}
                  onToggleVoSync={() => void handleToggleVoSync()}
                  previewStatus={selectedJob.subtitle_style?.voiceover_preview_status}
                  previewError={selectedJob.subtitle_style?.voiceover_preview_error}
                  previewUrl={selectedJob.voiceover_preview_url}
                  previewRequesting={voPreviewRequesting}
                  previewIsStale={Boolean(voLastPreviewSig) && voLastPreviewSig !== currentVoPreviewSig}
                  onRequestFullPreview={() => void handleRequestFullVoPreview()}
                  activeSubtitleText={activeSubtitleText}
                  activeCueNumber={activeCueIndex >= 0 ? activeCueIndex + 1 : segments.length > 0 ? 1 : 0}
                  selectedVoiceSampleUrl={selectedVoiceSampleUrl}
                  vieneuSamplePlaying={vieneuSamplePlaying}
                  onPreviewVieneuSample={() => void handlePreviewVieneuVoiceSample()}
                  sampleStatus={selectedJob.subtitle_style?.voiceover_sample_status}
                  sampleError={selectedJob.subtitle_style?.voiceover_sample_error}
                  sampleUrl={selectedJob.voiceover_sample_url}
                  sampleText={selectedJob.subtitle_style?.voiceover_sample_text}
                  sampleVoice={selectedJob.subtitle_style?.voiceover_sample_voice}
                  sampleRequesting={voSampleRequesting}
                  onRequestSingleCuePreview={() => void handleRequestSingleCuePreview()}
                  onInlineAudioPlay={() => {
                    if (voSyncActive) setVoSyncActive(false);
                    videoRef.current?.pause();
                  }}
                  onResetAudioFx={handleResetAudioFx}
                />
              )}
            </div>
          </div>

          {/* Right: Subtitle Cues + 3 AI Caption Options */}
          <div className={effectiveLandscape ? "lg:col-span-6 space-y-6" : "lg:col-span-7 space-y-6"}>
            {/* Editable Subtitle Segments */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {t.review.subtitlesTab} ({segments.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleAddCueAt()}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--text)] hover:border-[#D94A27] hover:text-[#D94A27] transition-colors"
                  >
                    <Plus className="h-3 w-3" />
                    {isVi ? "Thêm câu" : "Add cue"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFindReplace((v) => !v)}
                    title={isVi ? "Tìm & thay thế trong phụ đề" : "Find & Replace"}
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      showFindReplace
                        ? "border-[#D94A27] bg-[#D94A27]/10 text-[#D94A27]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]"
                    }`}
                  >
                    <Replace className="h-3 w-3" />
                    {isVi ? "Tìm/Thay" : "Replace"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShiftAllSegments(-0.2)}
                    title={isVi ? "Dịch toàn bộ phụ đề sớm hơn 0.2s" : "Shift all cues -0.2s"}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    All -0.2s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShiftAllSegments(0.2)}
                    title={isVi ? "Dịch toàn bộ phụ đề trễ hơn 0.2s" : "Shift all cues +0.2s"}
                    className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)] hover:text-[var(--text)]"
                  >
                    All +0.2s
                  </button>
                </div>
                <span className="font-mono text-xs text-zinc-500">
                  {selectedJob.target_language.toUpperCase()} · max {maxChars} {t.review.chars}/line
                </span>
              </div>

              {/* Hidden file input for SRT / VTT / TXT import */}
              <input
                ref={subFileInputRef}
                type="file"
                accept=".srt,.vtt,.txt,text/plain"
                onChange={(e) => void handleImportSubtitleFile(e)}
                className="hidden"
              />

              {/* Import / Export / Bulk Delete / Clear All Toolbar */}
              <div className="flex flex-wrap items-center gap-1.5 border-y border-[var(--border)] py-2 text-[11px]">
                <button
                  type="button"
                  disabled={segments.length === 0}
                  onClick={() => handleExportSubtitles("srt")}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] transition-colors duration-150 hover:border-[#D94A27] hover:text-[#D94A27] disabled:opacity-40"
                >
                  <Download className="h-3 w-3" />
                  {isVi ? "Xuất .SRT" : "Export .SRT"}
                </button>
                <button
                  type="button"
                  disabled={segments.length === 0}
                  onClick={() => handleExportSubtitles("txt")}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] transition-colors duration-150 hover:border-[#D94A27] hover:text-[#D94A27] disabled:opacity-40"
                >
                  <FileText className="h-3 w-3" />
                  {isVi ? "Xuất .TXT" : "Export .TXT"}
                </button>
                <button
                  type="button"
                  onClick={() => subFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 font-medium text-[var(--text)] transition-colors duration-150 hover:border-[#D94A27] hover:text-[#D94A27]"
                >
                  <Upload className="h-3 w-3" />
                  {isVi ? "Nhập .SRT / .TXT" : "Import .SRT / .TXT"}
                </button>
                <button
                  type="button"
                  disabled={segments.length === 0}
                  onClick={() => {
                    setBulkSelectMode((v) => !v);
                    setSelectedCueIndices(new Set());
                  }}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors duration-150 disabled:opacity-40 ${
                    bulkSelectMode
                      ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                      : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:border-neutral-400"
                  }`}
                >
                  <CheckSquare className="h-3 w-3" />
                  {isVi ? "Chọn xóa" : "Bulk delete"}
                </button>
                <button
                  type="button"
                  disabled={segments.length === 0}
                  onClick={() => void handleClearAllCues()}
                  className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50/70 px-2 py-1 font-medium text-rose-700 transition-colors duration-150 hover:bg-rose-100 disabled:opacity-40 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300 dark:hover:bg-rose-950/50"
                >
                  <Trash2 className="h-3 w-3" />
                  {isVi ? "Xóa hết" : "Clear all"}
                </button>
              </div>

              {/* Bulk Selection Action Bar */}
              {bulkSelectMode && segments.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-rose-200 bg-rose-50/60 px-3 py-2 text-xs dark:border-rose-900/60 dark:bg-rose-950/25">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleToggleSelectAllCues}
                      className="font-medium text-[var(--text)] underline underline-offset-2"
                    >
                      {selectedCueIndices.size === segments.length
                        ? isVi
                          ? "Bỏ chọn tất cả"
                          : "Deselect all"
                        : isVi
                          ? `Chọn tất cả (${segments.length})`
                          : `Select all (${segments.length})`}
                    </button>
                    <span className="tabular-nums text-[var(--muted)]">
                      {isVi
                        ? `Đã chọn ${selectedCueIndices.size}`
                        : `${selectedCueIndices.size} selected`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={selectedCueIndices.size === 0}
                      onClick={() => void handleBulkDeleteCues()}
                      className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white transition-colors duration-150 hover:bg-rose-700 disabled:opacity-40"
                    >
                      <Trash2 className="h-3 w-3" />
                      {isVi
                        ? `Xóa đã chọn (${selectedCueIndices.size})`
                        : `Delete (${selectedCueIndices.size})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBulkSelectMode(false);
                        setSelectedCueIndices(new Set());
                      }}
                      className="btn-secondary py-1 text-xs"
                    >
                      {isVi ? "Xong" : "Done"}
                    </button>
                  </div>
                </div>
              )}

              {showFindReplace && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-zinc-200/80 bg-zinc-50 p-2 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <input
                    type="text"
                    value={findQuery}
                    onChange={(e) => setFindQuery(e.target.value)}
                    placeholder={isVi ? "Từ cần tìm..." : "Find..."}
                    className="input-field py-1 text-xs flex-1 min-w-[110px]"
                  />
                  <input
                    type="text"
                    value={replaceQuery}
                    onChange={(e) => setReplaceQuery(e.target.value)}
                    placeholder={isVi ? "Thay bằng..." : "Replace with..."}
                    className="input-field py-1 text-xs flex-1 min-w-[110px]"
                  />
                  <button
                    type="button"
                    disabled={!findQuery}
                    onClick={handleReplaceAllInSubtitles}
                    className="btn-secondary py-1 text-xs shrink-0 disabled:opacity-40"
                  >
                    {isVi ? "Thay tất cả" : "Replace all"}
                  </button>
                </div>
              )}

              {segments.length === 0 ? (
                <div className="rounded-md border border-dashed border-[var(--border)] p-8 text-center space-y-3">
                  <p className="text-xs text-[var(--muted)]">
                    {isVi ? "Chưa có câu phụ đề nào." : "No subtitle cues yet."}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAddCueAt(0)}
                      className="btn-secondary text-xs py-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {isVi ? "Thêm phụ đề đầu tiên" : "Add first subtitle"}
                    </button>
                    <button
                      type="button"
                      onClick={() => subFileInputRef.current?.click()}
                      className="btn-secondary text-xs py-1.5"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {isVi ? "Nhập file .SRT / .TXT" : "Import .SRT / .TXT"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
                  {segments.map((seg, idx) => {
                    const lines = seg.text.split(/\r?\n/);
                    const lineCount = lines.length;
                    const maxLineLen = Math.max(0, ...lines.map((ln) => ln.length));
                    const isLong = maxLineLen > maxChars;
                    const isActive = idx === activeCueIndex;
                    const isChecked = selectedCueIndices.has(idx);
                    return (
                      <div
                        key={`${seg.id}-${idx}`}
                        onClick={() =>
                          bulkSelectMode ? toggleCueSelected(idx) : seekToSegment(idx)
                        }
                        className={`cursor-pointer rounded-md border p-3 transition-colors duration-150 space-y-2 ${
                          bulkSelectMode && isChecked
                            ? "border-rose-500 bg-rose-50/70 dark:border-rose-700 dark:bg-rose-950/30"
                            : isActive
                              ? "border-[#D94A27] bg-[#D94A27]/[0.05] dark:border-[#F06441] dark:bg-[#F06441]/[0.08]"
                              : "border-[var(--border)] bg-[var(--surface)] hover:border-neutral-400 dark:hover:border-neutral-600"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {bulkSelectMode && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleCueSelected(idx)}
                                onClick={(e) => e.stopPropagation()}
                                className="h-3.5 w-3.5 accent-rose-600"
                                aria-label={isVi ? `Chọn câu #${seg.id}` : `Select cue #${seg.id}`}
                              />
                            )}
                            <span className="font-mono font-semibold text-zinc-500 dark:text-zinc-400">
                              #{seg.id}
                            </span>
                            <TimestampInput
                              value={seg.start}
                              title={isVi ? "Thời điểm bắt đầu (MM:SS.cc)" : "Start time (MM:SS.cc)"}
                              onCommit={(val) => handleCommitCueTime(idx, val, Math.max(val + 0.2, seg.end))}
                            />
                            <span className="text-zinc-400">→</span>
                            <TimestampInput
                              value={seg.end}
                              title={isVi ? "Thời điểm kết thúc (MM:SS.cc)" : "End time (MM:SS.cc)"}
                              onCommit={(val) => handleCommitCueTime(idx, Math.min(seg.start, val - 0.2), val)}
                            />
                            <span className="font-mono text-[10px] text-zinc-400">
                              ({Math.max(0, seg.end - seg.start).toFixed(1)}s)
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-mono text-[10px] ${
                                isLong ? "text-amber-600 dark:text-amber-400" : "text-zinc-400"
                              }`}
                            >
                              {lineCount > 1
                                ? `${lineCount} ${isVi ? "dòng" : "lines"} · ${seg.text.length} ${t.review.chars}`
                                : `${seg.text.length} ${t.review.chars}`}
                              {isLong ? ` · ${t.review.overLimit}` : ""}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleInsertCueAfter(idx);
                              }}
                              title={isVi ? "Chèn thêm câu ngay sau câu này" : "Insert cue after"}
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border)] bg-white text-zinc-600 hover:border-[#D94A27] hover:text-[#D94A27] dark:bg-zinc-900 dark:text-zinc-300"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCue(idx);
                              }}
                              title={isVi ? "Xóa câu phụ đề này" : "Delete cue"}
                              className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border)] bg-white text-zinc-500 hover:border-rose-300 hover:text-rose-600 dark:bg-zinc-900 dark:text-zinc-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>

                        <AutoResizeTextarea
                          value={seg.text}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!isActive) seekToSegment(idx);
                          }}
                          onFocus={() => {
                            if (!isActive) seekToSegment(idx);
                          }}
                          onChange={(nextVal) => updateSegmentText(idx, nextVal)}
                          className="input-field py-1.5 text-sm"
                        />

                        {isActive && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetEdgeToCurrentTime(idx, "start");
                              }}
                              className="rounded border border-[var(--border)] bg-white px-2 py-0.5 font-mono text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:bg-zinc-900 dark:text-zinc-200"
                            >
                              {isVi ? "Đặt đầu =" : "Set start ="} {formatTimestamp(currentTime)}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSetEdgeToCurrentTime(idx, "end");
                              }}
                              className="rounded border border-[var(--border)] bg-white px-2 py-0.5 font-mono text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:bg-zinc-900 dark:text-zinc-200"
                            >
                              {isVi ? "Đặt cuối =" : "Set end ="} {formatTimestamp(currentTime)}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCommitCueTime(idx, seg.start - 0.1, seg.end - 0.1);
                              }}
                              className="rounded border border-[var(--border)] bg-white px-1.5 py-0.5 font-mono text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300"
                              title={isVi ? "Dịch cả câu sớm hơn 0.1 giây" : "Shift earlier 0.1s"}
                            >
                              -0.1s
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCommitCueTime(idx, seg.start + 0.1, seg.end + 0.1);
                              }}
                              className="rounded border border-[var(--border)] bg-white px-1.5 py-0.5 font-mono text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300"
                              title={isVi ? "Dịch cả câu trễ hơn 0.1 giây" : "Shift later 0.1s"}
                            >
                              +0.1s
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3 AI Caption Options */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#D94A27] dark:text-[#F06441]" />
                <h2 className="text-sm font-semibold text-[var(--text)]">
                  {t.review.captionsTab}
                </h2>
              </div>

              {selectedJob.caption_options_json && selectedJob.caption_options_json.length > 0 && (
                <div className="grid grid-cols-1 gap-2">
                  {selectedJob.caption_options_json.map((cap, idx) => {
                    const chosen = selectedCaption === cap;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedCaption(cap)}
                        className={`flex items-start justify-between gap-3 rounded-md border p-3 text-left text-sm transition-colors duration-150 ${
                          chosen
                            ? "border-[#121212] bg-[var(--surface)] text-[var(--text)] dark:border-[#F3F3F1]"
                            : "border-[var(--border)] bg-[var(--bg)] text-[var(--muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        <span className="leading-relaxed">{cap}</span>
                        {chosen && (
                          <Check className="h-4 w-4 shrink-0 text-[#D94A27] dark:text-[#F06441] mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.review.customCaption}
                </label>
                <textarea
                  rows={3}
                  value={selectedCaption}
                  onChange={(e) => setSelectedCaption(e.target.value)}
                  className="input-field resize-y"
                />
              </div>

              {/* Action Bar */}
              <div className="flex flex-col-reverse gap-2.5 pt-2 border-t border-zinc-100 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
                <div>
                  {selectedJob.final_video_url && (
                    <a
                      href={selectedJob.final_video_url}
                      download={
                        selectedJob.final_video_r2_key?.split("/").pop() ||
                        `subpilot_${selectedJob.id.slice(0, 8)}_final.mp4`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary w-full sm:w-auto"
                    >
                      <Download className="h-4 w-4" />
                      Download Final MP4
                    </a>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveDraft()}
                    className="btn-secondary"
                  >
                    <Save className="h-4 w-4" />
                    {t.review.saveDraft}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleApproveRender()}
                    className="btn-accent"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {t.review.approveRender}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<div className="text-sm text-zinc-500">Loading...</div>}>
      <ReviewStudioContent />
    </Suspense>
  );
}
