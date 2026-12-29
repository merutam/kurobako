// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useRef } from "preact/hooks";
import { formatAge } from "../../client/shared/format.js";
import type { Reader } from "../hooks/use-box";
import { useHold } from "../hooks/use-hold";
import { isFile, show } from "../lib/item";
import { isMarkdown } from "../lib/markdown";
import { openLink } from "../lib/new-tab";
import type { Item } from "../sources/source";
import { Code } from "./code";
import { Icon } from "./icon";
import { MOD } from "./keys";
import { Linked } from "./linked";
import { Markdown } from "./markdown";
import { Photo } from "./photo";
import css from "./tile.module.css";

/** A larger photo shows once it is opened; from near, sooner. */
const MAX_THUMBNAIL_BYTES = 1_200_000;
const MAX_NEAR_THUMBNAIL_BYTES = 10_000_000;
/** More of a text than any tile has room for. */
const MAX_PREVIEW = 1_200;

export const Tile = ({
  item,
  said,
  read,
  near,
  chosen,
  onChoose,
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
  /** Whether it is one of those chosen; null while none are being. */
  chosen: boolean | null;
  onChoose: ((item: Item) => void) | null;
  /** null: the text is not all here yet. */
  onCopy: (item: Item, text: string | null) => void;
  onOpen: (item: Item) => void;
  /** What can be done with it. */
  onMore: (item: Item) => void;
}) => {
  const { kind, label, copy, extension } = show(item);
  const file = isFile(kind);
  const copies = copy !== null || (near && !file && kind !== "once");
  const name = label.slice(0, 80);
  const beginning = label.trimStart().slice(0, MAX_PREVIEW);
  const fits = item.size <= (near ? MAX_NEAR_THUMBNAIL_BYTES : MAX_THUMBNAIL_BYTES);
  const { held, on } = useHold(onChoose && chosen === null ? () => onChoose(item) : null);
  const byTouch = useRef(false);
  /** The address under the pointer; of a link, all of its tile. */
  const addressAt = (target: EventTarget | null) => {
    if (kind === "link") return label.trim();
    const address = (target as Element | null)?.closest<HTMLElement>("[data-href]")?.dataset.href;
    // Of a long text there is only the beginning here, which may end inside of it.
    return address && (copy !== null || !label.endsWith(address)) ? address : null;
  };
  return (
    <li
      class={`kind ${css.tile} ${chosen ? css.chosen : ""}`}
      data-kind={kind}
      onPointerDownCapture={({ pointerType }) => {
        byTouch.current = pointerType !== "mouse";
      }}
      // A phone's own menu, which would open over the choosing a moment after it began. Here and not
      // in useHold, which is over by then. A mouse keeps its right button's, and a picture opened on
      // the whole screen keeps both.
      onContextMenu={(event) => {
        if (onChoose && byTouch.current) event.preventDefault();
      }}
    >
      {kind === "image" && <Photo item={item} read={fits ? read : null} />}
      <button
        type="button"
        class={css.act}
        {...on}
        aria-pressed={chosen ?? undefined}
        aria-label={`${chosen !== null ? "Select" : copies ? "Copy" : "Open"} ${name}`}
        title={
          /^(text|link)$/.test(kind) && /https?:\/\/\S/.test(beginning)
            ? `${MOD} click opens the link`
            : undefined
        }
        onClick={(event) => {
          if (held()) return;
          if (chosen !== null) return onChoose?.(item);
          const address = event.ctrlKey || event.metaKey ? addressAt(event.target) : null;
          if (address) openLink(address);
          else if (copies) onCopy(item, copy);
          else onOpen(item);
        }}
      >
        {file && <span class={css.extension}>{extension}</span>}
        {kind === "text" && isMarkdown(extension) ? (
          <Markdown className={css.formatted} text={beginning} />
        ) : kind === "text" && extension && extension !== "txt" ? (
          <Code className={css.formatted} text={beginning} extension={extension} />
        ) : (
          <span class={css.label}>
            {kind === "link" ? (
              label.replace(/^https?:\/\/(www\.)?/, "")
            ) : kind === "text" ? (
              <Linked text={label.slice(0, MAX_PREVIEW)} />
            ) : (
              label
            )}
          </span>
        )}
      </button>
      <span class={said ? css.said : css.age}>
        {said ??
          `${formatAge(item.updatedAt ?? item.createdAt)}${!file && extension ? ` · ${extension}` : ""}`}
      </span>
      {chosen === null ? (
        <button
          type="button"
          class={css.more}
          aria-label={`More about ${name}`}
          onClick={() => onMore(item)}
        >
          <Icon name="more" />
        </button>
      ) : (
        <span class={css.choice}>{chosen && <Icon name="task" size={16} />}</span>
      )}
    </li>
  );
};
