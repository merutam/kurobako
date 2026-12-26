// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useLayoutEffect } from "preact/hooks";

const isField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.matches("input, textarea, select");

/** Takes files by itself, as the restore on the admin page. */
const takesFiles = (target: EventTarget | null) =>
  target instanceof HTMLInputElement && target.type === "file";

/** Ctrl V anywhere but in a field, and files dropped on the page. */
export const usePaste = (
  onText: (text: string) => void,
  onFiles: (files: File[]) => void,
  enabled: boolean,
) => {
  // Before the next paint: a paste right after the box shows must not be lost.
  useLayoutEffect(() => {
    const take = (event: Event, data: DataTransfer | null) => {
      const text = data?.getData("text/plain");
      const files = [...(data?.files ?? [])];
      if (!text && !files.length) return;
      event.preventDefault();
      // A spreadsheet's cells come as a picture too: their text wins.
      if (text) onText(text);
      else onFiles(files);
    };
    const pasted = (event: ClipboardEvent) => {
      if (enabled && !isField(event.target)) take(event, event.clipboardData);
    };
    const dropped = (event: DragEvent) => {
      if (takesFiles(event.target)) return;
      // Always, or the browser would open the file in place of the page.
      event.preventDefault();
      if (enabled) take(event, event.dataTransfer);
    };
    const over = (event: DragEvent) => {
      if (!takesFiles(event.target)) event.preventDefault();
    };
    document.addEventListener("paste", pasted);
    document.addEventListener("drop", dropped);
    document.addEventListener("dragover", over);
    return () => {
      document.removeEventListener("paste", pasted);
      document.removeEventListener("drop", dropped);
      document.removeEventListener("dragover", over);
    };
  }, [onText, onFiles, enabled]);
};
