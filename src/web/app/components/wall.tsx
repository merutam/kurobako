// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Reader } from "../hooks/use-box";
import { useNarrow } from "../hooks/use-narrow";
import type { Item } from "../sources/source";
import { Tile } from "./tile";
import css from "./wall.module.css";

/** The newest first; on a phone last, by the bar and the thumb. */
export const inWallOrder = (items: Item[], narrow: boolean) =>
  narrow ? [...items].reverse() : items;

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
  return items.length ? (
    <ul class="wall">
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
