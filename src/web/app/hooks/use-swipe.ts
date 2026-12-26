// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { TargetedPointerEvent } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

/** How far a finger goes, in pixels, for it to count. */
const ENOUGH = 56;
/** The strip at a video's foot where a finger moves its time bar. */
const CONTROLS = 80;

/** Whether the page is zoomed in: a finger then moves around the picture. */
const useZoomed = () => {
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    const view = window.visualViewport;
    const look = () => setZoomed((view?.scale ?? 1) > 1.01);
    look();
    view?.addEventListener("resize", look);
    return () => view?.removeEventListener("resize", look);
  }, []);
  return zoomed;
};

/** A finger drawn sideways: what is under it follows, and `onGo` hears 1 (leftwards) or -1. */
export const useSwipe = (onGo: (way: 1 | -1) => void, can: (way: 1 | -1) => boolean) => {
  const zoomed = useZoomed();
  const from = useRef<{ id: number; x: number; y: number } | null>(null);
  type Touch = TargetedPointerEvent<HTMLElement>;
  const end = (node: HTMLElement) => {
    from.current = null;
    node.style.transform = "";
  };
  return {
    // Zoomed in, the browser moves the picture; otherwise only pinching is its own.
    style: { touchAction: zoomed ? "auto" : "pinch-zoom" },
    onPointerDown: (event: Touch) => {
      // A second finger is a pinch.
      if (!event.isPrimary) return end(event.currentTarget);
      if (event.pointerType === "mouse" || zoomed) return;
      const { target, clientX: x, clientY: y, pointerId: id } = event;
      if (target instanceof HTMLVideoElement) {
        if (y > target.getBoundingClientRect().bottom - CONTROLS) return;
      }
      from.current = { id, x, y };
    },
    onPointerMove: (event: Touch) => {
      if (from.current?.id !== event.pointerId) return;
      const far = event.clientX - from.current.x;
      // Heavier where there is nothing more.
      const shown = can(far < 0 ? 1 : -1) ? far : far / 4;
      event.currentTarget.style.transform = `translateX(${shown}px)`;
    },
    onPointerUp: (event: Touch) => {
      const start = from.current;
      if (start?.id !== event.pointerId) return;
      end(event.currentTarget);
      const far = event.clientX - start.x;
      const way = far < 0 ? 1 : -1;
      const sideways = Math.abs(far) > Math.abs(event.clientY - start.y);
      if (Math.abs(far) >= ENOUGH && sideways && can(way)) onGo(way);
    },
    onPointerCancel: (event: Touch) => end(event.currentTarget),
  };
};
