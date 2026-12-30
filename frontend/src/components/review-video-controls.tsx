"use client";

import React from "react";
import {
  Crop,
  FlipHorizontal2,
  Gauge,
  Palette,
  RotateCcw,
  RotateCw,
  Scissors,
  Volume2,
  VolumeX,
  ZoomIn,
} from "lucide-react";
import type { AspectFitMode, OutputAspectRatio, VideoEditConfig } from "@/lib/types";

interface ReviewVideoControlsProps {
  edits: VideoEditConfig;
  duration: number;
  currentTime: number;
  isVi: boolean;
  onChange: (patch: Partial<VideoEditConfig>) => void;
  onResetAll: () => void;
}

const SPEED_PRESETS = [0.5, 0.75, 1, 1.1, 1.25, 1.5, 2];

const COLOR_PRESETS: Array<{
  id: string;
  labelVi: string;
  labelEn: string;
  brightness: number;
  contrast: number;
  saturation: number;
}> = [
  { id: "normal", labelVi: "Gốc", labelEn: "Normal", brightness: 0, contrast: 1, saturation: 1 },
  { id: "cinema", labelVi: "Điện ảnh", labelEn: "Cinema", brightness: -0.04, contrast: 1.16, saturation: 0.9 },
  { id: "vivid", labelVi: "Sống động", labelEn: "Vivid", brightness: 0.03, contrast: 1.12, saturation: 1.32 },
  { id: "warm", labelVi: "Ấm áp", labelEn: "Warm", brightness: 0.05, contrast: 1.06, saturation: 1.18 },
  { id: "bw", labelVi: "Đen trắng", labelEn: "B&W", brightness: 0.0, contrast: 1.2, saturation: 0.0 },
];

const ASPECT_OPTIONS: Array<{ id: OutputAspectRatio; labelVi: string; labelEn: string }> = [
  { id: "original", labelVi: "Gốc", labelEn: "Original" },
  { id: "9:16", labelVi: "9:16", labelEn: "9:16" },
  { id: "16:9", labelVi: "16:9", labelEn: "16:9" },
  { id: "1:1", labelVi: "1:1", labelEn: "1:1" },
];

const FIT_OPTIONS: Array<{ id: AspectFitMode; labelVi: string; labelEn: string }> = [
  { id: "blur_bg", labelVi: "Nền mờ CapCut", labelEn: "Blur BG" },
  { id: "crop", labelVi: "Cắt đầy", labelEn: "Fill / Crop" },
  { id: "black", labelVi: "Viền đen", labelEn: "Black Bars" },
];

function fmtSec(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(2).padStart(5, "0");
  return `${String(mins).padStart(2, "0")}:${rem}`;
}

export function ReviewVideoControls({
  edits,
  duration,
  currentTime,
  isVi,
  onChange,
  onResetAll,
}: ReviewVideoControlsProps) {
  const trimStart = Number(edits.trim_start ?? 0);
  const trimEnd = edits.trim_end ?? null;
  const speed = Number(edits.speed ?? 1);
  const flipH = Boolean(edits.flip_h);
  const rotate = (edits.rotate ?? 0) as 0 | 90 | 180 | 270;
  const zoom = Number(edits.zoom ?? 1);
  const brightness = Number(edits.brightness ?? 0);
  const contrast = Number(edits.contrast ?? 1);
  const saturation = Number(edits.saturation ?? 1);
  const outputAspect: OutputAspectRatio = edits.output_aspect ?? "original";
  const aspectFit: AspectFitMode = edits.aspect_fit ?? "blur_bg";
  const videoVol = Number(edits.video_volume ?? 100);

  const effectiveEnd = trimEnd !== null && trimEnd > trimStart ? trimEnd : duration;
  const trimmedDuration = Math.max(0, effectiveEnd - trimStart);
  const outputDuration = trimmedDuration > 0 ? trimmedDuration / Math.max(0.5, speed) : 0;
  const isTrimmed = trimStart > 0.01 || (trimEnd !== null && duration > 0 && trimEnd < duration - 0.05);

  const handleSetTrimStart = () => {
    const t = Number(Math.max(0, currentTime).toFixed(2));
    const maxEnd = trimEnd !== null ? trimEnd : duration || 99999;
    onChange({ trim_start: Math.min(t, Math.max(0, maxEnd - 0.5)) });
  };

  const handleSetTrimEnd = () => {
    const t = Number(Math.max(0, currentTime).toFixed(2));
    onChange({ trim_end: Math.max(trimStart + 0.5, t) });
  };

  const handleRotate90 = () => {
    const next = ((rotate + 90) % 360) as 0 | 90 | 180 | 270;
    onChange({ rotate: next });
  };

  const activeColorPreset = edits.color_preset ?? "normal";

  return (
    <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-[#0F1115]">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          {isVi ? "Chỉnh sửa video (CapCut)" : "Video Editor (CapCut)"}
        </span>
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          <RotateCcw className="h-3 w-3" />
          {isVi ? "Đặt lại tất cả" : "Reset all"}
        </button>
      </div>

      {/* 1. Video Trim */}
      <div className="space-y-2 rounded-md border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-200">
            <Scissors className="h-3.5 w-3.5 text-[#D94A27] dark:text-[#F06441]" />
            {isVi ? "Cắt đầu / cuối video" : "Trim Start / End"}
          </span>
          <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            {fmtSec(trimStart)} → {trimEnd !== null ? fmtSec(trimEnd) : duration > 0 ? fmtSec(duration) : "--:--"}
            {outputDuration > 0 ? ` (${outputDuration.toFixed(1)}s)` : ""}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleSetTrimStart}
            className="rounded border border-zinc-200 bg-white px-2 py-1 font-mono text-[10px] font-medium text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            {isVi ? "Đặt đầu cắt =" : "In ="} {fmtSec(currentTime)}
          </button>
          <button
            type="button"
            onClick={handleSetTrimEnd}
            className="rounded border border-zinc-200 bg-white px-2 py-1 font-mono text-[10px] font-medium text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            {isVi ? "Đặt cuối cắt =" : "Out ="} {fmtSec(currentTime)}
          </button>
          {isTrimmed && (
            <button
              type="button"
              onClick={() => onChange({ trim_start: 0, trim_end: null })}
              className="rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-600 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {isVi ? "Bỏ cắt" : "Clear trim"}
            </button>
          )}
        </div>
      </div>

      {/* 2. Speed */}
      <div className="space-y-1.5 rounded-md border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-200">
            <Gauge className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            {isVi ? "Tốc độ phát" : "Playback Speed"}
          </span>
          <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
            {speed.toFixed(2).replace(/\.?0+$/, "")}x
          </span>
        </div>
        <div className="flex flex-wrap gap-1">
          {SPEED_PRESETS.map((sp) => (
            <button
              key={sp}
              type="button"
              onClick={() => onChange({ speed: sp })}
              className={`rounded border px-2 py-0.5 font-mono text-[10px] font-medium transition-colors ${
                Math.abs(speed - sp) < 0.01
                  ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>
        <input
          type="range"
          min={0.5}
          max={2.0}
          step={0.05}
          value={speed}
          onChange={(e) => onChange({ speed: Number(e.target.value) })}
          className="w-full accent-[#D94A27]"
        />
      </div>

      {/* 3. Transform (Flip, Rotate, Zoom) */}
      <div className="space-y-2 rounded-md border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ flip_h: !flipH })}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                flipH
                  ? "border-[#D94A27] bg-[#D94A27]/10 text-[#D94A27] dark:border-[#F06441] dark:text-[#F06441]"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              }`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              {isVi ? "Lật ngang" : "Mirror"}
            </button>
            <button
              type="button"
              onClick={handleRotate90}
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                rotate !== 0
                  ? "border-[#D94A27] bg-[#D94A27]/10 text-[#D94A27] dark:border-[#F06441] dark:text-[#F06441]"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
              }`}
            >
              <RotateCw className="h-3.5 w-3.5" />
              {isVi ? `Xoay 90° (${rotate}°)` : `Rotate (${rotate}°)`}
            </button>
          </div>
          <span className="inline-flex items-center gap-1 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
            <ZoomIn className="h-3 w-3" />
            {Math.round(zoom * 100)}%
          </span>
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
            <span>{isVi ? "Phóng to / Crop giữa" : "Center Zoom"}</span>
            <span className="font-mono">{Math.round(zoom * 100)}%</span>
          </div>
          <input
            type="range"
            min={1.0}
            max={1.6}
            step={0.02}
            value={zoom}
            onChange={(e) => onChange({ zoom: Number(e.target.value) })}
            className="w-full accent-[#D94A27]"
          />
        </div>
      </div>

      {/* 4. Output Aspect Ratio & Canvas Fit */}
      <div className="space-y-2 rounded-md border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
          <Crop className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          {isVi ? "Tỷ lệ khung hình xuất file" : "Output Aspect Ratio"}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {ASPECT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange({ output_aspect: opt.id })}
              className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                outputAspect === opt.id
                  ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              {isVi ? opt.labelVi : opt.labelEn}
            </button>
          ))}
        </div>
        {outputAspect !== "original" && (
          <div className="grid grid-cols-3 gap-1 pt-1">
            {FIT_OPTIONS.map((fit) => (
              <button
                key={fit.id}
                type="button"
                onClick={() => onChange({ aspect_fit: fit.id })}
                className={`rounded border px-1.5 py-1 text-[10px] font-medium transition-colors ${
                  aspectFit === fit.id
                    ? "border-[#D94A27] bg-[#D94A27]/10 text-[#D94A27] dark:border-[#F06441] dark:text-[#F06441]"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                {isVi ? fit.labelVi : fit.labelEn}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 5. Color Grading */}
      <div className="space-y-2 rounded-md border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200">
          <Palette className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
          {isVi ? "Bộ lọc & chỉnh màu" : "Color Filter & Grading"}
        </div>
        <div className="flex flex-wrap gap-1">
          {COLOR_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() =>
                onChange({
                  color_preset: preset.id,
                  brightness: preset.brightness,
                  contrast: preset.contrast,
                  saturation: preset.saturation,
                })
              }
              className={`rounded border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                activeColorPreset === preset.id
                  ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                  : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              }`}
            >
              {isVi ? preset.labelVi : preset.labelEn}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-600 dark:text-zinc-400">
              <span>{isVi ? "Sáng" : "Bright"}</span>
              <span className="font-mono">{brightness >= 0 ? `+${Math.round(brightness * 100)}` : Math.round(brightness * 100)}</span>
            </div>
            <input
              type="range"
              min={-0.35}
              max={0.35}
              step={0.01}
              value={brightness}
              onChange={(e) => onChange({ brightness: Number(e.target.value), color_preset: "custom" })}
              className="w-full accent-[#D94A27]"
            />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-600 dark:text-zinc-400">
              <span>{isVi ? "Tương phản" : "Contrast"}</span>
              <span className="font-mono">{Math.round(contrast * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={1.6}
              step={0.02}
              value={contrast}
              onChange={(e) => onChange({ contrast: Number(e.target.value), color_preset: "custom" })}
              className="w-full accent-[#D94A27]"
            />
          </div>

          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10px] text-zinc-600 dark:text-zinc-400">
              <span>{isVi ? "Bão hòa" : "Sat"}</span>
              <span className="font-mono">{Math.round(saturation * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.8}
              step={0.02}
              value={saturation}
              onChange={(e) => onChange({ saturation: Number(e.target.value), color_preset: "custom" })}
              className="w-full accent-[#D94A27]"
            />
          </div>
        </div>
      </div>

      {/* 6. Original Video Audio Volume */}
      <div className="space-y-1.5 rounded-md border border-zinc-200/70 bg-white/80 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-200">
            {videoVol === 0 ? (
              <VolumeX className="h-3.5 w-3.5 text-rose-500" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 text-zinc-600 dark:text-zinc-300" />
            )}
            {isVi ? "Âm lượng gốc của video" : "Original Audio Volume"}
          </span>
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
              {videoVol}%
            </span>
            <button
              type="button"
              onClick={() => onChange({ video_volume: videoVol === 0 ? 100 : 0 })}
              className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
            >
              {videoVol === 0 ? (isVi ? "Bật tiếng" : "Unmute") : isVi ? "Tắt tiếng" : "Mute"}
            </button>
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={200}
          step={5}
          value={videoVol}
          onChange={(e) => onChange({ video_volume: Number(e.target.value) })}
          className="w-full accent-[#D94A27]"
        />
      </div>
    </div>
  );
}
