// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { JSX, RefObject, TargetedClipboardEvent, TargetedKeyboardEvent } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { useColors } from "../hooks/use-colors";
import { isMarkdown, kindsOf, lineHtml } from "../lib/markdown";
import code from "./code.module.css";
import markdown from "./markdown.module.css";
import css from "./text-field.module.css";
import { type Editor, TextTools } from "./text-tools";

const language = { kindsOf, lineHtml };

/** Longer than this, and coloring waits for a pause in the typing. */
const SLOW_MS = 12;
const PAUSE_MS = 300;

/** The copy goes as far down as the field. */
const follow = (copy: HTMLElement, field: HTMLTextAreaElement) => {
  copy.style.transform = `translateY(${-field.scrollTop}px)`;
};

/** Longer than this, Markdown is colored like any other format: it would hold up the typing. */
const MAX_FORMATTED = 20_000;
let editor: Editor | null = null;
/** Ahead of its use, so that nothing changes on the screen once a format is chosen. */
export const loadEditor = async () => {
  editor ??= await import("../lib/markdown-editor");
  return editor;
};

/** Markdown shows as it will look: the editor takes the field's place while the text is of it. */
const useEditor = (area: { current: HTMLTextAreaElement | null }, on: boolean, value: string) => {
  const [here, setHere] = useState(editor);
  useEffect(() => {
    // Without it, the field is still one to write in.
    if (on && !here) loadEditor().then(setHere, () => {});
  }, [on, here]);
  // Before the next paint, and before whoever has the field puts the cursor in it.
  useLayoutEffect(() => {
    const node = area.current;
    if (!on || !here || !node) return;
    here.mountEditor(node, language);
    return () => here.unmountEditor(node);
  }, [on, here]);
  useLayoutEffect(() => {
    if (on && here && area.current) here.refreshEditor(area.current);
  }, [value]);
  return here;
};

/**
 * Where a text is written. Markdown is formatted as it is typed. Any other format is colored: the
 * letters of the field are transparent, and a copy under them, letter by letter in the same place,
 * has the colors.
 */
export const TextField = ({
  value,
  extension,
  className,
  field,
  onPaste,
  onKeyDown,
  ...rest
}: {
  value: string;
  /** Of its format; "" for plain text. */
  extension: string;
  /** How large it is. */
  className?: string;
  field: RefObject<HTMLTextAreaElement | null>;
  onPaste?: (event: TargetedClipboardEvent<HTMLElement>) => void;
  onKeyDown?: (event: TargetedKeyboardEvent<HTMLElement>) => void;
} & Omit<
  JSX.IntrinsicElements["textarea"],
  "value" | "class" | "ref" | "onPaste" | "onKeyDown"
>) => {
  const formatted = isMarkdown(extension) && value.length <= MAX_FORMATTED;
  const here = useEditor(field, formatted, value);
  const colors = useColors(formatted ? "" : extension);
  const copy = useRef<HTMLElement>(null);
  const slow = useRef(false);
  // Before the next paint: until then what was typed is not seen.
  useLayoutEffect(() => {
    const node = copy.current;
    if (!node || !colors) return;
    const show = (html: string | null) => {
      if (html === null) node.textContent = value;
      else node.innerHTML = html;
      // An empty last line would take no room.
      node.append(" ");
      // The field may have been scrolled before there was a copy: Firefox does not say so again.
      const area = node.parentElement?.nextElementSibling;
      if (area instanceof HTMLTextAreaElement) follow(node, area);
    };
    const color = () => {
      const start = performance.now();
      show(colors(value));
      slow.current = performance.now() - start > SLOW_MS;
    };
    if (!slow.current) return color();
    show(null);
    const timer = setTimeout(color, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [value, extension, Boolean(colors)]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: what it hears is the field's.
    <div
      class={[
        css.box,
        colors && css.colored,
        formatted && `${css.formatted} ${markdown.text}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      // Of the field or of the editor in its place.
      onPaste={onPaste}
      onKeyDown={onKeyDown}
    >
      {colors && (
        <pre class={`${css.copy} ${code.colors}`} aria-hidden="true">
          <code ref={copy} />
        </pre>
      )}
      <textarea
        key="field"
        {...rest}
        ref={field}
        value={value}
        onScroll={({ currentTarget }) => {
          if (copy.current) follow(copy.current, currentTarget);
        }}
      />
      {formatted && <TextTools key="tools" editor={here} field={() => field.current} />}
    </div>
  );
};
