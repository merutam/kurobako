// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { JSX, Ref } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { useColors } from "../hooks/use-colors";
import code from "./code.module.css";
import css from "./text-field.module.css";

/** Longer than this, and coloring waits for a pause in the typing. */
const SLOW_MS = 12;
const PAUSE_MS = 300;

/** The copy goes as far down as the field. */
const follow = (copy: HTMLElement, field: HTMLTextAreaElement) => {
  copy.style.transform = `translateY(${-field.scrollTop}px)`;
};

/**
 * Where a text is written. One of a format is colored as it is typed: the letters of the field are
 * transparent, and a copy under them, letter by letter in the same place, has the colors.
 */
export const TextField = ({
  value,
  extension,
  className,
  field,
  ...rest
}: {
  value: string;
  /** Of its format; "" for plain text. */
  extension: string;
  /** How large it is. */
  className?: string;
  field: Ref<HTMLTextAreaElement>;
} & Omit<JSX.IntrinsicElements["textarea"], "value" | "class" | "ref">) => {
  const colors = useColors(extension);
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
    <div class={[css.box, colors && css.colored, className].filter(Boolean).join(" ")}>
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
    </div>
  );
};
