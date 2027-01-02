import type { SubtitleSegment } from "./types";

function pad(n: number, width = 2): string {
  return String(Math.floor(Math.max(0, n))).padStart(width, "0");
}

export function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${pad(hours)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

function parseFlexibleTimestamp(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const match = cleaned.match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
  if (!match) return null;
  const h = match[1] ? Number(match[1]) : 0;
  const m = Number(match[2]);
  const s = Number(match[3]);
  const fracRaw = match[4] ? match[4].padEnd(3, "0") : "000";
  const ms = Number(fracRaw);
  if (![h, m, s, ms].every(Number.isFinite)) return null;
  return h * 3600 + m * 60 + s + ms / 1000;
}

export function serializeSegmentsToSrt(segments: SubtitleSegment[]): string {
  const ordered = [...segments].sort((a, b) => a.start - b.start);
  return ordered
    .map((seg, idx) => {
      const start = Math.max(0, seg.start || 0);
      const end = Math.max(start + 0.2, seg.end || start + 1.0);
      const text = (seg.text || "").replace(/\r\n/g, "\n").trim();
      return `${idx + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${text}`;
    })
    .join("\n\n")
    .concat("\n");
}

export function serializeSegmentsToTxt(segments: SubtitleSegment[]): string {
  const ordered = [...segments].sort((a, b) => a.start - b.start);
  const hasMultiline = ordered.some((s) => (s.text || "").includes("\n"));
  const separator = hasMultiline ? "\n\n" : "\n";
  return ordered
    .map((seg) => (seg.text || "").replace(/\r\n/g, "\n").trim())
    .filter(Boolean)
    .join(separator)
    .concat("\n");
}

export function parseSrtContent(raw: string): SubtitleSegment[] {
  const normalized = (raw || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const parsed: SubtitleSegment[] = [];

  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trimEnd());
    if (!lines.length) continue;
    if (lines[0].trim().toUpperCase().startsWith("WEBVTT")) continue;

    const timingIdx = lines.findIndex((l) => l.includes("-->"));
    if (timingIdx < 0) continue;

    const timingLine = lines[timingIdx].trim();
    const arrowParts = timingLine.split("-->");
    if (arrowParts.length < 2) continue;

    const start = parseFlexibleTimestamp(arrowParts[0].trim().split(/\s+/)[0]);
    const end = parseFlexibleTimestamp(arrowParts[1].trim().split(/\s+/)[0]);
    if (start === null || end === null) continue;

    const text = lines
      .slice(timingIdx + 1)
      .join("\n")
      .trim();
    if (!text) continue;

    const safeStart = Math.max(0, start);
    const safeEnd = Math.max(safeStart + 0.2, end);
    parsed.push({
      id: parsed.length + 1,
      start: Number(safeStart.toFixed(2)),
      end: Number(safeEnd.toFixed(2)),
      text,
    });
  }

  parsed.sort((a, b) => a.start - b.start);
  return parsed.map((seg, idx) => ({ ...seg, id: idx + 1 }));
}

export function parseTxtContent(
  raw: string,
  existingSegments: SubtitleSegment[] = [],
  videoDuration = 0
): SubtitleSegment[] {
  const normalized = (raw || "").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!normalized) return [];

  const rawLines = normalized
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (!rawLines.length) return [];

  // Format 1: Timestamped lines `[MM:SS.cc - MM:SS.cc] text` or `HH:MM:SS,mmm --> HH:MM:SS,mmm text`
  const timedSegments: SubtitleSegment[] = [];
  let matchedTimed = 0;
  for (const line of rawLines) {
    const bracketMatch = line.match(
      /^\[([\d:.,]+)\s*[-–—>to]+\s*([\d:.,]+)\]\s*(.+)$/i
    );
    const arrowMatch = line.match(
      /^([\d:.,]+)\s*-->\s*([\d:.,]+)\s+(.+)$/
    );
    const m = bracketMatch || arrowMatch;
    if (m) {
      const s = parseFlexibleTimestamp(m[1]);
      const e = parseFlexibleTimestamp(m[2]);
      const txt = m[3].trim();
      if (s !== null && e !== null && txt) {
        matchedTimed += 1;
        const safeStart = Math.max(0, s);
        const safeEnd = Math.max(safeStart + 0.2, e);
        timedSegments.push({
          id: timedSegments.length + 1,
          start: Number(safeStart.toFixed(2)),
          end: Number(safeEnd.toFixed(2)),
          text: txt,
        });
      }
    }
  }
  if (matchedTimed > 0 && matchedTimed >= Math.ceil(rawLines.length * 0.5)) {
    timedSegments.sort((a, b) => a.start - b.start);
    return timedSegments.map((seg, idx) => ({ ...seg, id: idx + 1 }));
  }

  // Group paragraphs if blank lines are used (matches exported multiline TXT)
  const blocks = normalized
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);
  const items =
    existingSegments.length > 0 && blocks.length === existingSegments.length
      ? blocks
      : rawLines;

  // Format 2: Plain text line count matches existing cues -> preserve exact timestamps
  if (existingSegments.length > 0 && items.length === existingSegments.length) {
    const orderedExisting = [...existingSegments].sort((a, b) => a.start - b.start);
    return items.map((text, idx) => ({
      id: idx + 1,
      start: Number(orderedExisting[idx].start.toFixed(2)),
      end: Number(Math.max(orderedExisting[idx].start + 0.2, orderedExisting[idx].end).toFixed(2)),
      text,
    }));
  }

  // Format 3: Plain text with new line count -> distribute proportionally by char length
  const effectiveDuration =
    videoDuration > 1 ? videoDuration : Math.max(items.length * 2.5, 4);
  const weights = items.map((txt) => Math.max(6, txt.replace(/\s+/g, "").length));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || items.length;
  const minCue = Math.min(0.6, effectiveDuration / items.length);

  let cursor = 0;
  return items.map((text, idx) => {
    const remainingCount = items.length - idx;
    const remainingTime = Math.max(minCue * remainingCount, effectiveDuration - cursor);
    const share = (weights[idx] / totalWeight) * effectiveDuration;
    const maxForThis = Math.max(minCue, remainingTime - minCue * (remainingCount - 1));
    const dur =
      idx === items.length - 1
        ? Math.max(0.2, effectiveDuration - cursor)
        : Math.max(minCue, Math.min(maxForThis, share));
    const start = cursor;
    const end = idx === items.length - 1 ? Math.max(start + 0.2, effectiveDuration) : start + dur;
    cursor = end;
    return {
      id: idx + 1,
      start: Number(start.toFixed(2)),
      end: Number(Math.max(start + 0.2, end).toFixed(2)),
      text,
    };
  });
}

export function buildSafeSubtitleFilename(title: string | null | undefined, fallbackId: string, ext: "srt" | "txt"): string {
  const base = (title || `sub-pilot-${fallbackId.slice(0, 8)}`)
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 64);
  return `${base || "subtitles"}.${ext}`;
}

export function triggerTextDownload(filename: string, content: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob([`\uFEFF${content}`], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
