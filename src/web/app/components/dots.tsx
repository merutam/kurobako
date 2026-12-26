// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useLayoutEffect, useRef } from "preact/hooks";
import type { Item } from "../sources/source";
import css from "./dots.module.css";

/**
 * One for each picture, with the one that shows lit. Those that do not fit are past the edges,
 * which fade there: the strip moves to keep the lit one in its middle.
 */
export const Dots = ({
  item,
  all,
  onGo,
}: {
  item: Item;
  all: Item[];
  onGo: (item: Item) => void;
}) => {
  const strip = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  const at = all.findIndex(({ id }) => id === item.id);
  useLayoutEffect(() => {
    const place = () => {
      const node = strip.current;
      const lit = node?.children[at] as HTMLElement | undefined;
      if (!node || !lit) return;
      const most = node.scrollWidth - node.clientWidth;
      const left = lit.offsetLeft - (node.clientWidth - lit.offsetWidth) / 2;
      const to = Math.max(0, Math.min(most, left));
      node.toggleAttribute("data-before", to > 1);
      node.toggleAttribute("data-after", to < most - 1);
      node.scrollTo({ left: to, behavior: first.current ? "instant" : "auto" });
      first.current = false;
      // By key, from one to the next: the ring goes along.
      if (node.contains(document.activeElement)) lit.focus({ preventScroll: true });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [at, all.length]);
  return (
    <div class={css.dots} ref={strip}>
      {all.map((other, index) => (
        <button
          key={other.id}
          type="button"
          aria-label={`${index + 1} of ${all.length}: ${other.filename ?? "File"}`}
          aria-current={other.id === item.id || undefined}
          onClick={() => onGo(other)}
        />
      ))}
    </div>
  );
};
