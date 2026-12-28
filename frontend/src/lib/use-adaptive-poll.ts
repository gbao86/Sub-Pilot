"use client";

import { useEffect, useRef, useState } from "react";
import type { JobStatus } from "@/lib/types";

export const ACTIVE_JOB_STATUSES = new Set<JobStatus>([
  "QUEUED",
  "DOWNLOADING",
  "TRANSCRIBING",
  "TRANSLATING",
  "RENDERING",
]);

const DEFAULT_POLL_INTERVALS_MS = [10_000, 15_000, 20_000, 30_000];

export function isJobActive(status?: JobStatus | null): boolean {
  return Boolean(status && ACTIVE_JOB_STATUSES.has(status));
}

export function useAdaptivePoll(options: {
  enabled: boolean;
  onPoll: () => Promise<boolean>;
  intervalsMs?: number[];
  resetKey?: number;
}): { intervalSec: number } {
  const { enabled, onPoll, intervalsMs = DEFAULT_POLL_INTERVALS_MS, resetKey = 0 } = options;

  const onPollRef = useRef(onPoll);
  onPollRef.current = onPoll;

  const intervalsRef = useRef(intervalsMs);
  intervalsRef.current = intervalsMs;

  const stepRef = useRef(0);
  const inFlightRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const firstIntervalSec = Math.round((intervalsMs[0] ?? 10_000) / 1000);
  const [intervalSec, setIntervalSec] = useState(firstIntervalSec);

  useEffect(() => {
    const clearTimer = () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    if (!enabled) {
      clearTimer();
      stepRef.current = 0;
      setIntervalSec(Math.round((intervalsRef.current[0] ?? 10_000) / 1000));
      return;
    }

    let cancelled = false;
    stepRef.current = 0;
    setIntervalSec(Math.round((intervalsRef.current[0] ?? 10_000) / 1000));

    const scheduleNext = () => {
      clearTimer();
      if (cancelled || typeof document === "undefined" || document.hidden) return;
      const list = intervalsRef.current;
      const delay = list[Math.min(stepRef.current, list.length - 1)] ?? 30_000;
      setIntervalSec(Math.round(delay / 1000));
      timerRef.current = setTimeout(() => {
        void runPoll();
      }, delay);
    };

    const runPoll = async () => {
      if (cancelled || inFlightRef.current || (typeof document !== "undefined" && document.hidden)) {
        return;
      }
      inFlightRef.current = true;
      try {
        const changed = await onPollRef.current();
        if (!cancelled) {
          const lastIdx = intervalsRef.current.length - 1;
          stepRef.current = changed
            ? Math.min(1, lastIdx)
            : Math.min(stepRef.current + 1, lastIdx);
        }
      } catch {
        if (!cancelled) {
          const lastIdx = intervalsRef.current.length - 1;
          stepRef.current = Math.min(stepRef.current + 1, lastIdx);
        }
      } finally {
        inFlightRef.current = false;
        if (!cancelled) {
          scheduleNext();
        }
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        clearTimer();
      } else {
        clearTimer();
        void runPoll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    if (!document.hidden) {
      scheduleNext();
    }

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibility);
      clearTimer();
    };
  }, [enabled, resetKey]);

  return { intervalSec };
}
