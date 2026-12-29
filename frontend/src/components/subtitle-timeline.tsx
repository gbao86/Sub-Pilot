"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Scissors, Trash2 } from "lucide-react";
import type { SubtitleSegment } from "@/lib/types";

interface SubtitleTimelineProps {
  segments: SubtitleSegment[];
  activeCueIndex: number;
  currentTime: number;
  duration: number;
  isVi: boolean;
  onSeek: (timeSec: number) => void;
  onSelectCue: (idx: number) => void;
  onUpdateCueTime: (idx: number, start: number, end: number) => void;
  onAddAtPlayhead: () => void;
  onSplitActive: () => void;
  onDeleteActive: () => void;
}

type DragState =
  | { kind: "scrub" }
  | {
      kind: "move" | "trim-left" | "trim-right";
      idx: number;
      originX: number;
      originStart: number;
      originEnd: number;
      minStart: number;
      maxEnd: number;
    };

function fmtClock(sec: number, withMs = false): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  if (withMs) {
    return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(Math.floor(rem)).padStart(2, "0")}`;
}

export function SubtitleTimeline({
  segments,
  activeCueIndex,
  currentTime,
  duration,
  isVi,
  onSeek,
  onSelectCue,
  onUpdateCueTime,
  onAddAtPlayhead,
  onSplitActive,
  onDeleteActive,
}: SubtitleTimelineProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const [pxPerSec, setPxPerSec] = useState<number>(48);
  const [draggingIdx, setDraggingIdx] = useState<number>(-1);

  const lastSegEnd = segments.length > 0 ? segments[segments.length - 1].end : 0;
  const totalDuration = Math.max(duration || 0, lastSegEnd + 4, 15);
  const trackWidth = Math.max(600, Math.ceil(totalDuration * pxPerSec));

  const majorTickSec = useMemo(() => {
    if (pxPerSec >= 80) return 1;
    if (pxPerSec >= 40) return 2;
    if (pxPerSec >= 22) return 5;
    return 10;
  }, [pxPerSec]);

  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let t = 0; t <= Math.ceil(totalDuration); t += majorTickSec) {
      out.push(t);
    }
    return out;
  }, [totalDuration, majorTickSec]);

  const activeSeg =
    activeCueIndex >= 0 && activeCueIndex < segments.length ? segments[activeCueIndex] : null;
  const canSplit =
    activeSeg !== null &&
    currentTime >= activeSeg.start + 0.25 &&
    currentTime <= activeSeg.end - 0.25;

  // Keep playhead in view gently during playback / external seek (not while dragging a clip)
  useEffect(() => {
    if (dragRef.current) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const x = currentTime * pxPerSec;
    const viewLeft = scroller.scrollLeft;
    const viewWidth = scroller.clientWidth;
    if (viewWidth <= 0) return;
    if (x < viewLeft + 24 || x > viewLeft + viewWidth - 40) {
      scroller.scrollLeft = Math.max(0, x - viewWidth * 0.35);
    }
  }, [currentTime, pxPerSec]);

  const timeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    return Math.max(0, Math.min(totalDuration, x / pxPerSec));
  };

  useEffect(() => {
    const handleMove = (e: PointerEvent) => {
      const state = dragRef.current;
      if (!state) return;

      if (state.kind === "scrub") {
        onSeek(Number(timeFromClientX(e.clientX).toFixed(2)));
        return;
      }

      const dxSec = (e.clientX - state.originX) / pxPerSec;
      const minDur = 0.2;

      if (state.kind === "move") {
        const clipDur = state.originEnd - state.originStart;
        const clampedStart = Math.max(
          state.minStart,
          Math.min(state.maxEnd - clipDur, state.originStart + dxSec)
        );
        const s = Number(clampedStart.toFixed(2));
        const end = Number((s + clipDur).toFixed(2));
        onUpdateCueTime(state.idx, s, end);
      } else if (state.kind === "trim-left") {
        const clampedStart = Math.max(
          state.minStart,
          Math.min(state.originEnd - minDur, state.originStart + dxSec)
        );
        const s = Number(clampedStart.toFixed(2));
        onUpdateCueTime(state.idx, s, state.originEnd);
        onSeek(s);
      } else if (state.kind === "trim-right") {
        const clampedEnd = Math.max(
          state.originStart + minDur,
          Math.min(state.maxEnd, state.originEnd + dxSec)
        );
        const end = Number(clampedEnd.toFixed(2));
        onUpdateCueTime(state.idx, state.originStart, end);
        onSeek(end);
      }
    };

    const handleUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setDraggingIdx(-1);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
    return () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
    };
  }, [pxPerSec, totalDuration, onSeek, onUpdateCueTime]);

  const startScrub = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    dragRef.current = { kind: "scrub" };
    onSeek(Number(timeFromClientX(e.clientX).toFixed(2)));
  };

  const startClipDrag = (
    kind: "move" | "trim-left" | "trim-right",
    idx: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const seg = segments[idx];
    if (!seg) return;
    const prevEnd = idx > 0 ? segments[idx - 1].end + 0.02 : 0;
    const nextStart = idx + 1 < segments.length ? segments[idx + 1].start - 0.02 : totalDuration;
    onSelectCue(idx);
    setDraggingIdx(idx);
    dragRef.current = {
      kind,
      idx,
      originX: e.clientX,
      originStart: seg.start,
      originEnd: seg.end,
      minStart: Math.min(prevEnd, seg.start),
      maxEnd: Math.max(nextStart, seg.end),
    };
  };

  return (
    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/80 dark:border-zinc-800 dark:bg-[#0F1115] overflow-hidden">
      {/* Compact CapCut Timeline Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/80 px-2.5 py-1.5 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 pr-1">
            {fmtClock(currentTime, true)}
            <span className="text-zinc-400 font-normal"> / {fmtClock(totalDuration)}</span>
          </span>

          <button
            type="button"
            onClick={onAddAtPlayhead}
            title={isVi ? "Thêm phụ đề ngay tại mốc thời gian hiện tại" : "Add subtitle at playhead"}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <Plus className="h-3 w-3 text-[#D94A27] dark:text-[#F06441]" />
            {isVi ? "Thêm sub" : "Add"}
          </button>

          <button
            type="button"
            disabled={!canSplit}
            onClick={onSplitActive}
            title={
              isVi
                ? "Tách câu phụ đề đang chọn ngay tại vị trí vạch đỏ"
                : "Split active cue at playhead"
            }
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
          >
            <Scissors className="h-3 w-3" />
            {isVi ? "Tách" : "Split"}
          </button>

          <button
            type="button"
            disabled={!activeSeg}
            onClick={onDeleteActive}
            title={isVi ? "Xóa câu phụ đề đang chọn" : "Delete active cue"}
            className="inline-flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
            {isVi ? "Xoá" : "Del"}
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.max(16, z - 12))}
            title={isVi ? "Thu nhỏ timeline" : "Zoom out"}
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-9 text-center font-mono text-[10px] text-zinc-500">
            {pxPerSec}px
          </span>
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.min(160, z + 12))}
            title={isVi ? "Phóng to timeline" : "Zoom in"}
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Scrollable Timeline Viewport */}
      <div ref={scrollRef} className="overflow-x-auto select-none">
        <div
          ref={trackRef}
          className="relative"
          style={{ width: `${trackWidth}px`, height: "76px" }}
        >
          {/* Interactive Time Ruler */}
          <div
            onPointerDown={startScrub}
            title={isVi ? "Bấm hoặc kéo để tua video" : "Click or drag to scrub video"}
            className="absolute inset-x-0 top-0 h-6 cursor-ew-resize border-b border-zinc-200/80 bg-zinc-100/80 dark:border-zinc-800 dark:bg-zinc-900/70"
          >
            {ticks.map((t) => (
              <div
                key={t}
                className="pointer-events-none absolute top-0 bottom-0 flex flex-col justify-between"
                style={{ left: `${t * pxPerSec}px` }}
              >
                <span className="pl-1 font-mono text-[9px] leading-none pt-1 text-zinc-500">
                  {fmtClock(t)}
                </span>
                <span className="h-1.5 w-px bg-zinc-300 dark:bg-zinc-700" />
              </div>
            ))}
          </div>

          {/* Subtitle Clips Lane */}
          <div
            onPointerDown={startScrub}
            className="absolute inset-x-0 top-6 bottom-0 bg-zinc-50/40 dark:bg-[#0B0C0E]/60"
          >
            {segments.map((seg, idx) => {
              const left = seg.start * pxPerSec;
              const width = Math.max(18, (seg.end - seg.start) * pxPerSec);
              const isActive = idx === activeCueIndex;
              const isDraggingThis = idx === draggingIdx;
              const dur = Math.max(0, seg.end - seg.start);

              return (
                <div
                  key={`${seg.id}-${idx}`}
                  onPointerDown={(e) => startClipDrag("move", idx, e)}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectCue(idx);
                    onSeek(Math.max(0, seg.start + 0.02));
                  }}
                  style={{ left: `${left}px`, width: `${width}px` }}
                  title={`#${seg.id} · ${fmtClock(seg.start, true)} → ${fmtClock(seg.end, true)} (${dur.toFixed(1)}s) — ${seg.text.replace(/\s*\r?\n\s*/g, " / ")}`}
                  className={`group absolute top-2 bottom-2 flex items-center overflow-hidden rounded border text-left transition-shadow ${
                    isDraggingThis ? "z-20 cursor-grabbing shadow-md" : "z-10 cursor-grab"
                  } ${
                    isActive
                      ? "border-[#D94A27] bg-[#D94A27]/15 text-zinc-900 ring-1 ring-[#D94A27]/40 dark:border-[#F06441] dark:bg-[#F06441]/20 dark:text-zinc-50"
                      : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:border-zinc-500"
                  }`}
                >
                  {/* Left Trim Handle */}
                  <div
                    onPointerDown={(e) => startClipDrag("trim-left", idx, e)}
                    title={isVi ? "Kéo để chỉnh thời điểm bắt đầu" : "Drag to trim start"}
                    className={`absolute inset-y-0 left-0 z-30 flex w-2 cursor-ew-resize items-center justify-center transition-opacity ${
                      isActive ? "bg-[#D94A27]/85 opacity-100" : "bg-zinc-400/70 opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <span className="h-3 w-0.5 rounded-full bg-white" />
                  </div>

                  {/* Clip Content */}
                  <div className="min-w-0 flex-1 px-2.5">
                    <div className="truncate text-[10px] font-semibold leading-tight">
                      <span className="font-mono opacity-65 mr-1">#{seg.id}</span>
                      {seg.text ? seg.text.replace(/\s*\r?\n\s*/g, " · ") : isVi ? "(Trống)" : "(Empty)"}
                    </div>
                    <div className="truncate font-mono text-[9px] leading-tight text-zinc-500 dark:text-zinc-400">
                      {dur.toFixed(1)}s
                    </div>
                  </div>

                  {/* Right Trim Handle */}
                  <div
                    onPointerDown={(e) => startClipDrag("trim-right", idx, e)}
                    title={isVi ? "Kéo để chỉnh thời điểm kết thúc" : "Drag to trim end"}
                    className={`absolute inset-y-0 right-0 z-30 flex w-2 cursor-ew-resize items-center justify-center transition-opacity ${
                      isActive ? "bg-[#D94A27]/85 opacity-100" : "bg-zinc-400/70 opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <span className="h-3 w-0.5 rounded-full bg-white" />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Playhead Needle */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-30 w-px bg-[#D94A27] dark:bg-[#F06441]"
            style={{ left: `${currentTime * pxPerSec}px` }}
          >
            <div className="absolute -top-0 -left-1.5 h-2.5 w-3 rounded-b-sm bg-[#D94A27] dark:bg-[#F06441]" />
          </div>
        </div>
      </div>

      {/* Subtle Drag Hint */}
      <div className="border-t border-zinc-200/70 px-2.5 py-1 text-[10px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        {isVi
          ? "Kéo thân câu để dời vị trí · Kéo 2 mép trái/phải để kéo dài hoặc rút ngắn thời gian · Bấm thước để tua video"
          : "Drag clip body to move · Drag left/right edges to trim timing · Click ruler to scrub"}
      </div>
    </div>
  );
}
