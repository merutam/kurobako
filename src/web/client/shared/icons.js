// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Drawn here, so pages need no icon font. Controls are known by their words
// (docs/development.md, "Design"); icons are hidden from screen readers.

import { h } from "./dom.js";

const ICONS = {
  resize: [["path", { d: "M13 5L5 13M13 9l-4 4M13 12l-1 1" }]],
};

export const iconTree = (h, name, size = 16) =>
  h(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 16 16",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "1.4",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      focusable: "false",
    },
    ICONS[name].map(([tag, attributes]) => h(tag, attributes)),
  );

export const icon = (name, size = 16) => iconTree(h, name, size);
