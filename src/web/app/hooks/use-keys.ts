// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useLayoutEffect, useRef } from "preact/hooks";

const WRITTEN_IN = "input:not([type=file], [type=checkbox]), textarea, select, [contenteditable]";

/** Letters that do something from anywhere on the page, but where one writes. */
export const useKeys = (keys: Record<string, () => void>, listens: boolean) => {
  const now = useRef(keys);
  now.current = keys;
  // Before the next paint: a key right after a window closes must not be lost.
  useLayoutEffect(() => {
    if (!listens) return;
    const pressed = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (event.isComposing || event.defaultPrevented) return;
      if ((event.target as Element).closest?.(WRITTEN_IN)) return;
      const act = now.current[event.key.toLowerCase()];
      if (!act) return;
      // Or the letter would also be written in the field that opens.
      event.preventDefault();
      act();
    };
    document.addEventListener("keydown", pressed);
    return () => document.removeEventListener("keydown", pressed);
  }, [listens]);
};
