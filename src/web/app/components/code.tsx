// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useRef } from "preact/hooks";
import { loadHighlighter } from "../../client/lib/highlight.js";
import css from "./code.module.css";

type Highlighter = {
  getLanguage(name: string): unknown;
  highlight(text: string, options: { language: string }): { value: string };
};
const MAX_CHARACTERS = 60_000;

/** A text of a format, plain until the colors arrive. */
export const Code = ({ text, extension }: { text: string; extension: string }) => {
  const code = useRef<HTMLElement>(null);
  useEffect(() => {
    let gone = false;
    if (text.length > MAX_CHARACTERS) return;
    loadHighlighter().then(
      (hljs: Highlighter) => {
        const language = extension.toLowerCase();
        if (gone || !code.current || !hljs.getLanguage(language)) return;
        // highlight.js escapes the text; its own tags are all there is.
        code.current.innerHTML = hljs.highlight(text, { language }).value;
      },
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [text, extension]);
  return (
    <pre class={css.code}>
      <code ref={code} key={text}>
        {text}
      </code>
    </pre>
  );
};
