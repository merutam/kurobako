// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import { loadHighlighter } from "../../client/lib/highlight.js";

type Highlighter = {
  getLanguage(name: string): unknown;
  highlight(text: string, options: { language: string }): { value: string };
};
/** Coloring more would hold up the page. */
const MAX_CHARACTERS = 60_000;

/**
 * What colors a text of a format, as HTML: null until highlight.js is here, and for what it does
 * not know. It escapes the text; its own tags are all there is.
 */
export const useColors = (extension: string) => {
  const [hljs, setHljs] = useState<Highlighter | null>(null);
  useEffect(() => {
    if (extension) {
      loadHighlighter().then(
        (loaded: Highlighter) => setHljs(loaded),
        () => {},
      );
    }
  }, [extension]);
  const language = extension.toLowerCase();
  if (!hljs || !language || !hljs.getLanguage(language)) return null;
  return (text: string) =>
    text.length > MAX_CHARACTERS ? null : hljs.highlight(text, { language }).value;
};
