// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { formatAge } from "../../client/shared/format.js";
import type { Reader } from "../hooks/use-box";
import { useLoaded } from "../hooks/use-loaded";
import { show } from "../lib/item";
import type { Item } from "../sources/source";
import { Icon } from "./icon";
import css from "./tile.module.css";

/** A larger photo shows once it is opened; from near, sooner. */
const MAX_THUMBNAIL_BYTES = 1_200_000;
const MAX_NEAR_THUMBNAIL_BYTES = 10_000_000;

const Photo = ({ item, read }: { item: Item; read: Reader }) => {
  const { value } = useLoaded(() => read(item));
  // Some kinds, as a phone's HEIC, no other browser draws: the tile then keeps its name.
  const [broken, setBroken] = useState(false);
  return value?.image && !broken ? (
    <img
      class={css.photo}
      src={value.image}
      alt=""
      loading="lazy"
      onError={() => setBroken(true)}
    />
  ) : null;
};

export const Tile = ({
  item,
  said,
  read,
  near,
  onCopy,
  onOpen,
  onMore,
}: {
  item: Item;
  /** "Copied", for a moment, in the place of its age. */
  said: string | null;
  read: Reader | null;
  /** Whether a tap may wait for a long text. */
  near: boolean;
  /** null: the text is not all here yet. */
  onCopy: (item: Item, text: string | null) => void;
  onOpen: (item: Item) => void;
  /** What can be done with it. */
  onMore: (item: Item) => void;
}) => {
  const { kind, label, copy, extension } = show(item);
  const file = kind === "image" || kind === "file";
  const copies = copy !== null || (near && !file && kind !== "once");
  const name = label.slice(0, 80);
  return (
    <li class={`${css.tile} ${css[kind]}`}>
      {kind === "image" &&
        read &&
        item.size <= (near ? MAX_NEAR_THUMBNAIL_BYTES : MAX_THUMBNAIL_BYTES) && (
          <Photo item={item} read={read} />
        )}
      <button
        type="button"
        class={css.act}
        aria-label={`${copies ? "Copy" : "Open"} ${name}`}
        onClick={() => (copies ? onCopy(item, copy) : onOpen(item))}
      >
        {file && <span class={css.extension}>{extension}</span>}
        <span class={css.label}>
          {kind === "link" ? label.replace(/^https?:\/\/(www\.)?/, "") : label}
        </span>
      </button>
      <span class={said ? css.said : css.age}>
        {said ??
          `${formatAge(item.updatedAt ?? item.createdAt)}${!file && extension ? ` · ${extension}` : ""}`}
      </span>
      <button
        type="button"
        class={css.more}
        aria-label={`More about ${name}`}
        onClick={() => onMore(item)}
      >
        <Icon name="more" />
      </button>
    </li>
  );
};
