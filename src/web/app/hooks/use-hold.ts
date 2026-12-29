// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useRef } from "preact/hooks";

const HOLD_MS = 450;
/** A finger is never quite still; farther than this, it scrolls. */
const STILL_PX = 10;

type At = { clientX: number; clientY: number };

/** Holding something down. The click that comes as it is let go is not one: `held` says so, once. */
export const useHold = (onHold: (() => void) | null) => {
  const timer = useRef(0);
  const from = useRef<At | null>(null);
  const holding = useRef(false);
  const cancel = () => {
    clearTimeout(timer.current);
    from.current = null;
  };
  useEffect(() => cancel, []);
  return {
    held: () => {
      const was = holding.current;
      holding.current = false;
      return was;
    },
    on: {
      onPointerDown: (event: PointerEvent) => {
        cancel();
        // Even with nothing to hold for: after a long touch no click comes, and the next one counts.
        holding.current = false;
        if (!onHold || !event.isPrimary || event.button) return;
        from.current = { clientX: event.clientX, clientY: event.clientY };
        timer.current = window.setTimeout(() => {
          from.current = null;
          holding.current = true;
          navigator.vibrate?.(10);
          onHold();
        }, HOLD_MS);
      },
      onPointerMove: ({ clientX, clientY }: PointerEvent) => {
        const start = from.current;
        if (!start) return;
        if (Math.hypot(clientX - start.clientX, clientY - start.clientY) > STILL_PX) cancel();
      },
      onPointerUp: cancel,
      onPointerLeave: cancel,
      onPointerCancel: cancel,
    },
  };
};
