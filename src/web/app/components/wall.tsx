// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import type { Reader } from "../hooks/use-box";
import { useNarrow } from "../hooks/use-narrow";
import { moves } from "../lib/windows";
import type { Item } from "../sources/source";
import { Tile } from "./tile";
import css from "./wall.module.css";

/** The newest first; on a phone last, by the bar and the thumb. */
export const inWallOrder = (items: Item[], narrow: boolean) =>
  narrow ? [...items].reverse() : items;

const TIME = { duration: 250, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" };

/** When one comes or goes, the others move to their new places instead of being there at once. */
const useMoves = (items: Item[]) => {
  const list = useRef<HTMLUListElement>(null);
  const order = items.map(({ id }) => id).join();
  // While it is drawn again, they are still where they were.
  const before = useMemo(
    () =>
      new Map(Array.from(list.current?.children ?? [], (it) => [it, it.getBoundingClientRect()])),
    [order],
  );
  useLayoutEffect(() => {
    if (!before.size || !list.current || !moves()) return;
    for (const tile of list.current.children) {
      const from = before.get(tile);
      const to = tile.getBoundingClientRect();
      if (!from) tile.animate([{ opacity: 0, transform: "scale(0.94)" }, {}], TIME);
      else if (from.x !== to.x || from.y !== to.y) {
        const transform = `translate(${from.x - to.x}px, ${from.y - to.y}px)`;
        tile.animate([{ transform }, { transform: "none" }], TIME);
      }
    }
  }, [order]);
  return list;
};

export const Wall = ({
  items,
  copied,
  read,
  near,
  onCopy,
  onOpen,
  onMore,
}: {
  items: Item[];
  /** The ID of the item just copied. */
  copied: string | null;
  /** null from a server that cannot show images. */
  read: Reader | null;
  near: boolean;
  onCopy: (item: Item, text: string | null) => void;
  onOpen: (item: Item) => void;
  /** What can be done with it. */
  onMore: (item: Item) => void;
}) => {
  const narrow = useNarrow();
  const shown = inWallOrder(items, narrow);
  const list = useMoves(shown);
  return items.length ? (
    <ul class="wall" ref={list}>
      {shown.map((item) => (
        <Tile
          key={item.id}
          item={item}
          said={copied === item.id ? "Copied" : null}
          read={read}
          near={near}
          onCopy={onCopy}
          onOpen={onOpen}
          onMore={onMore}
        />
      ))}
    </ul>
  ) : (
    <p class={css.empty}>
      An empty box. What you put here shows up on every device that has it open.
    </p>
  );
};
