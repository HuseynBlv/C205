"use client";

import { useEffect, useState } from "react";

/** Current time in ms, kept in state and refreshed every minute — for
 * render-time "has this already happened?" checks, which can't call
 * Date.now() directly (react-hooks/purity). Null until mounted. */
export function useNowMs(intervalMs = 60_000): number | null {
  const [nowMs, setNowMs] = useState<number | null>(null);
  useEffect(() => {
    void Promise.resolve().then(() => setNowMs(Date.now()));
    const id = setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return nowMs;
}
