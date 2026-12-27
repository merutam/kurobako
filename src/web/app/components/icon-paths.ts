// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/** Thin strokes on a grid of 24, as in mado and yami (their ui/Icon.tsx). */
export const PATHS = {
  more: "M5 12h.01M12 12h.01M19 12h.01",
  edit: "M4 20l1-4.5L16.2 4.3a1.8 1.8 0 0 1 2.5 0l1 1a1.8 1.8 0 0 1 0 2.5L8.5 19 4 20zM14 6.5l3.5 3.5",
  photo:
    "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 16l5-5 4 4 3-3 6 6M16 9h.01",
  play: "M8 5.5v13l10.5-6.5z",
  pause: "M8.5 6v12M15.5 6v12",
  paste: "M9 5H6v16h12V5h-3M9 3h6v4H9zM12 11v6M9 14l3 3 3-3",
  file: "M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.4a1.6 1.6 0 0 1-2.3-2.3L14.5 7.3",
  share: "M12 3v12M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6",
  log: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2",
  look: "M12 4a8 8 0 1 0 0 16c1.5 0 2-1 1.5-2-.7-1.5.3-3 2-3H18c1.3 0 2-1 2-2.5C20 7.5 16.5 4 12 4zM8 11h.01M11 8h.01M15 8.5h.01",
  settings:
    "M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1M15 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM9 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM17 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v4h-4",
  out: "M14 5h5v5M19 5l-8 8M17 14v5H5V7h5",
  down: "M12 4v12M7 11l5 5 5-5M5 20h14",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  box: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  bookmark: "M7 4h10v16l-5-4-5 4z",
  bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  dice: "M5 5h14v14H5zM9 9h.01M15 9h.01M9 15h.01M15 15h.01M12 12h.01",
  copy: "M9 9h11v11H9zM15 9V4H4v11h5",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  x: "M6 6l12 12M18 6 6 18",
  back: "M15 5l-7 7 7 7",
  // What formats a text (text-tools.tsx).
  bold: "M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z",
  italic: "M10 5h8M6 19h8M14 5l-4 14",
  strike:
    "M5 12h14M16 7.5C15.4 6 14 5 12 5c-2.5 0-4 1.3-4 3 0 3.5 8 2.5 8 7 0 2-1.8 4-4.5 4-2.2 0-3.8-1-4.5-2.8",
  heading: "M6 5v14M18 5v14M6 12h12",
  link: "M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1",
  list: "M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1",
  ordered:
    "M10 6h10M10 12h10M10 18h10M4 4.5h1.5V9M4 9h3M4 14.5c0-1 .8-1.5 1.5-1.5S7 13.5 7 14.2c0 1.3-3 2.3-3 3.8h3",
  task: "M5 12.5l4.5 4.5L19 7.5",
  quote: "M6 7h5v5c0 3-1.5 5-4 5.5M14 7h5v5c0 3-1.5 5-4 5.5",
  code: "M8 7l-5 5 5 5M16 7l5 5-5 5",
  block:
    "M5 4.5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM9 10l-2.5 2.5L9 15M15 10l2.5 2.5L15 15",
} as const;
