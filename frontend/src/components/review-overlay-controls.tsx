"use client";

import React from "react";
import {
  AlignCenterHorizontal,
  Copy,
  Plus,
  Trash2,
  Type,
} from "lucide-react";
import type { TextOverlayItem } from "@/lib/types";

interface ReviewOverlayControlsProps {
  overlays: TextOverlayItem[];
  activeOverlayId: string | null;
  currentTime: number;
  duration: number;
  isVi: boolean;
  onSelectOverlay: (id: string | null) => void;
  onAddOverlay: (preset: "title" | "watermark" | "cta") => void;
  onUpdateOverlay: (id: string, patch: Partial<TextOverlayItem>) => void;
  onDuplicateOverlay: (id: string) => void;
  onDeleteOverlay: (id: string) => void;
}

const TEXT_SWATCHES = ["#FFFFFF", "#FFD400", "#00F5D4", "#FF5A5F", "#000000"];
const BG_SWATCHES = ["#000000", "#D94A27", "#1D4ED8", "#059669", "#7C3AED"];

function fmtSec(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(2).padStart(5, "0");
  return `${String(mins).padStart(2, "0")}:${rem}`;
}

export function ReviewOverlayControls({
  overlays,
  activeOverlayId,
  currentTime,
  duration,
  isVi,
  onSelectOverlay,
  onAddOverlay,
  onUpdateOverlay,
  onDuplicateOverlay,
  onDeleteOverlay,
}: ReviewOverlayControlsProps) {
  const active = overlays.find((o) => o.id === activeOverlayId) || null;
  const isFullVideo = active ? !active.end || active.end <= 0 : true;

  return (
    <div className="space-y-3 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-[#0F1115]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          <Type className="h-3.5 w-3.5 text-[#D94A27] dark:text-[#F06441]" />
          {isVi ? `Chữ nổi / Logo / CTA (${overlays.length})` : `Text Overlays (${overlays.length})`}
        </span>
      </div>

      {/* Quick-add templates */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onAddOverlay("title")}
          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          <Plus className="h-3 w-3" />
          {isVi ? "Tiêu đề phim" : "Title"}
        </button>
        <button
          type="button"
          onClick={() => onAddOverlay("watermark")}
          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          <Plus className="h-3 w-3" />
          Watermark
        </button>
        <button
          type="button"
          onClick={() => onAddOverlay("cta")}
          className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:border-[#D94A27] hover:text-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
        >
          <Plus className="h-3 w-3" />
          {isVi ? "Kêu gọi CTA" : "CTA Badge"}
        </button>
      </div>

      {/* Overlay list */}
      {overlays.length === 0 ? (
        <div className="rounded-md border border-dashed border-zinc-300 bg-white/60 p-4 text-center text-[11px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/40">
          {isVi
            ? "Thêm tiêu đề phim, watermark kênh hoặc nút kêu gọi Follow. Bạn có thể kéo thả trực tiếp trên màn hình video!"
            : "Add a title, channel watermark, or CTA badge. Drag it directly over the video frame!"}
        </div>
      ) : (
        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
          {overlays.map((ov) => {
            const selected = ov.id === activeOverlayId;
            return (
              <div
                key={ov.id}
                onClick={() => onSelectOverlay(ov.id)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors ${
                  selected
                    ? "border-[#D94A27] bg-[#D94A27]/[0.07] dark:border-[#F06441] dark:bg-[#F06441]/10"
                    : "border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-zinc-800 dark:text-zinc-100">
                    {ov.text.replace(/\s*\r?\n\s*/g, " · ") || (isVi ? "(Trống)" : "(Empty)")}
                  </div>
                  <div className="font-mono text-[10px] text-zinc-400">
                    {!ov.end || ov.end <= 0
                      ? isVi
                        ? "Toàn video"
                        : "Full video"
                      : `${fmtSec(ov.start)} → ${fmtSec(ov.end)}`}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateOverlay(ov.id);
                    }}
                    title={isVi ? "Nhân bản" : "Duplicate"}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteOverlay(ov.id);
                    }}
                    title={isVi ? "Xóa" : "Delete"}
                    className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-500 hover:border-rose-300 hover:text-rose-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected overlay inspector */}
      {active && (
        <div className="space-y-2.5 rounded-md border border-zinc-200/80 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-zinc-700 dark:text-zinc-200">
              {isVi ? "Đang chỉnh sửa lớp chữ" : "Editing Overlay"}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onUpdateOverlay(active.id, { bold: !active.bold })}
                className={`rounded border px-2 py-0.5 text-[10px] font-bold ${
                  active.bold
                    ? "border-[#121212] bg-[#121212] text-white dark:border-[#F3F3F1] dark:bg-[#F3F3F1] dark:text-[#0B0C0E]"
                    : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                }`}
              >
                B
              </button>
              <button
                type="button"
                onClick={() => onUpdateOverlay(active.id, { pos_x_pct: 50 })}
                className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[10px] text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
              >
                <AlignCenterHorizontal className="h-3 w-3" />
                Center X
              </button>
            </div>
          </div>

          <textarea
            rows={2}
            value={active.text}
            onChange={(e) => onUpdateOverlay(active.id, { text: e.target.value })}
            placeholder={isVi ? "Nhập nội dung chữ nổi (Enter xuống dòng)..." : "Overlay text (Enter for new line)..."}
            className="input-field py-1.5 text-xs resize-y"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-zinc-600 dark:text-zinc-400">
                <span>{isVi ? "Cỡ chữ" : "Font Size"}</span>
                <span className="font-mono font-semibold">{active.font_size}px</span>
              </div>
              <input
                type="range"
                min={20}
                max={96}
                step={2}
                value={active.font_size}
                onChange={(e) => onUpdateOverlay(active.id, { font_size: Number(e.target.value) })}
                className="w-full accent-[#D94A27]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] text-zinc-600 dark:text-zinc-400">
                <span>{isVi ? "Độ đậm nền" : "BG Opacity"}</span>
                <span className="font-mono font-semibold">{active.bg_opacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={active.bg_opacity}
                onChange={(e) => onUpdateOverlay(active.id, { bg_opacity: Number(e.target.value) })}
                className="w-full accent-[#D94A27]"
              />
            </div>
          </div>

          {/* Colors */}
          <div className="grid grid-cols-2 gap-2.5 text-[10px]">
            <div className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">{isVi ? "Màu chữ" : "Text Color"}</span>
              <div className="flex items-center gap-1">
                {TEXT_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => onUpdateOverlay(active.id, { color: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-5 w-5 rounded border ${
                      active.color.toUpperCase() === hex ? "ring-2 ring-[#D94A27] border-white" : "border-zinc-300"
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={active.color}
                  onChange={(e) => onUpdateOverlay(active.id, { color: e.target.value })}
                  className="h-5 w-6 cursor-pointer rounded border border-zinc-300 bg-transparent p-0"
                />
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-zinc-600 dark:text-zinc-400">{isVi ? "Màu nền" : "BG Color"}</span>
              <div className="flex items-center gap-1">
                {BG_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() =>
                      onUpdateOverlay(active.id, {
                        bg_color: hex,
                        bg_opacity: active.bg_opacity === 0 ? 75 : active.bg_opacity,
                      })
                    }
                    style={{ backgroundColor: hex }}
                    className={`h-5 w-5 rounded border ${
                      active.bg_color.toUpperCase() === hex ? "ring-2 ring-[#D94A27] border-white" : "border-zinc-300"
                    }`}
                  />
                ))}
                <input
                  type="color"
                  value={active.bg_color}
                  onChange={(e) => onUpdateOverlay(active.id, { bg_color: e.target.value })}
                  className="h-5 w-6 cursor-pointer rounded border border-zinc-300 bg-transparent p-0"
                />
              </div>
            </div>
          </div>

          {/* Timing */}
          <div className="space-y-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-medium text-zinc-600 dark:text-zinc-400">
                {isVi ? "Thời gian hiển thị" : "Display Timing"}
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-700 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={isFullVideo}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onUpdateOverlay(active.id, { start: 0, end: 0 });
                    } else {
                      const s = Number(Math.max(0, currentTime).toFixed(2));
                      const end = Number(Math.min(duration > 0 ? duration : s + 5, s + 5).toFixed(2));
                      onUpdateOverlay(active.id, { start: s, end: Math.max(s + 0.5, end) });
                    }
                  }}
                  className="rounded accent-[#D94A27]"
                />
                {isVi ? "Toàn video" : "Full video"}
              </label>
            </div>
            {!isFullVideo && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlay(active.id, {
                      start: Math.min(Number(currentTime.toFixed(2)), Math.max(0, active.end - 0.3)),
                    })
                  }
                  className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 hover:border-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {isVi ? "Đầu =" : "In ="} {fmtSec(active.start)}
                </button>
                <span className="text-zinc-400">→</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverlay(active.id, {
                      end: Math.max(Number(currentTime.toFixed(2)), active.start + 0.3),
                    })
                  }
                  className="rounded border border-zinc-200 bg-zinc-50 px-2 py-0.5 hover:border-[#D94A27] dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {isVi ? "Cuối =" : "Out ="} {fmtSec(active.end)}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
