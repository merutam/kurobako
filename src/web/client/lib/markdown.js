// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { h } from "../shared/dom.js";
import { isShownImage } from "./addresses.js";
import { highlightedCode } from "./items.js";

export const isMarkdown = (name) => /\.(?:md|markdown)$/i.test(name ?? "");

let loading = null;

/** renderMarkdown(source, { resolve }), loaded the first time a text shows rendered. */
export const loadMarkdown = () => {
  loading ??= import("./markdown-renderer.js").then(
    ({ setUp }) => setUp({ h, isShownImage, highlightedCode }),
    () => {
      // A deployment may have replaced the file: try again next time.
      loading = null;
      throw new Error("Could not load the preview. Reload the page.");
    },
  );
  return loading;
};
