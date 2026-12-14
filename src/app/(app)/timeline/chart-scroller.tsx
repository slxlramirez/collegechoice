"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The chart's horizontal scroll box. On a screen too narrow for the whole season, it opens scrolled
 * so today sits about a third of the way in, with a little of the past still showing to its left.
 */
export function ChartScroller({ todayAt, labelSelector, children }: { todayAt: number; labelSelector: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const label = (el.querySelector(labelSelector) as HTMLElement | null)?.offsetWidth ?? 0;
    const track = el.scrollWidth - label;
    const visible = el.clientWidth - label;
    el.scrollLeft = Math.max(0, track * todayAt - visible * 0.3);
  }, [todayAt, labelSelector]);
  return (
    <div ref={ref} className="overflow-x-auto">
      {children}
    </div>
  );
}
