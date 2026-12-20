// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { raw } from "hono/html";
import type { HtmlEscapedString } from "hono/utils/html";
import {
  describePlain,
  isMedia,
  itemRow,
  limitedItem,
  rowHash,
  rowState,
} from "../../client/shared/item-row.js";
import { Choices } from "./choices";
import { h } from "./html";
import { Heading } from "./layout";

export type ListedItem = {
  kind: "text" | "image" | "file" | "sealed";
  createdAt: string;
  size: number;
  name?: string;
  filename?: string;
  mime?: string;
  text?: string;
  preview?: string;
  burn?: boolean;
  readsLeft?: number;
};

export const titleOf = (item: ListedItem) => describePlain(item).title ?? "file";

type Row = { item: ListedItem & { id: string }; info: object; downloadUrl: string | null };

/** Hashed, so the browser keeps the server's rows instead of rebuilding them. */
const itemRows = (rows: readonly Row[], canWrite: boolean) =>
  raw(
    rows
      .map(({ item, info, downloadUrl }, index) =>
        itemRow(h, {
          item,
          info,
          position: index + 1,
          canWrite,
          // Unknown here: a browser that cannot drops the button.
          canCopyImages: true,
          downloadUrl,
          made: rowHash(rowState(item, info, false, canWrite)),
        }),
      )
      .join(""),
  );

/** A plain address writes, so its rows get write actions. */
export const namespaceRows = (path: string, items: ReadonlyArray<ListedItem & { id: string }>) =>
  itemRows(
    items.map((item) => ({
      item,
      info: describePlain(item),
      downloadUrl: `${path}/${item.id}/d`,
    })),
    true,
  );

/** Its items carry no IDs; the browser names them by their link's token, and so does this. */
export const viewRows = (entries: ReadonlyArray<{ url: string; item: ListedItem }>) =>
  itemRows(
    entries.map(({ url, item }) => ({
      item: { ...item, id: url.split("/").pop() ?? "" },
      info: { ...describePlain(item), itemUrl: url },
      downloadUrl: `${url}/d`,
    })),
    false,
  );

/**
 * The shared item page's one row: named by its link's token, as the browser
 * names it, and open with `content` so it reads without JavaScript.
 */
export const sharedItemRow = (
  item: ListedItem & { id: string },
  url: string,
  content: HtmlEscapedString | null,
) => {
  const info = describePlain(item);
  return raw(
    itemRow(h, {
      item,
      info,
      // One item: no position to show.
      position: 0,
      canWrite: false,
      canCopyImages: true,
      downloadUrl: `${url}/d`,
      made: rowHash(rowState(item, info, false, false)),
      open: true,
      // item-row.js is plain JavaScript: its default (null) is all TypeScript infers.
      content: content as unknown as null,
    }),
  );
};

/** The media feed's link opens at this item. */
export const firstMediaId = (entries: ReadonlyArray<{ id: string; item: ListedItem }>) =>
  entries.find(({ item }) => {
    const info = describePlain(item);
    return isMedia(info) && !limitedItem(item);
  })?.id;

export const ItemsSection = ({
  rows,
  size,
  count,
  mediaId,
  live = false,
  known = true,
  single = false,
}: {
  rows: HtmlEscapedString | null;
  size: number;
  count: string;
  mediaId?: string;
  live?: boolean;
  known?: boolean;
  /** One item (a shared item): no count, no choice of how many open. */
  single?: boolean;
}) => (
  <section id="items-section" class="page-section stack" aria-labelledby="queue-title">
    <div class="section-heading">
      <Heading id="queue-title">
        {single ? "Item" : "Items"}{" "}
        <small id="item-count" hidden={single}>
          {count}
        </small>{" "}
        {live ? (
          <>
            <small id="live-status" class="live-status" />{" "}
            <small id="viewers" title="Pages open on this namespace right now, this one included" />
          </>
        ) : null}
      </Heading>
      <span class="actions" hidden={single}>
        <a
          class="tertiary"
          id="open-media"
          href={mediaId ? `?media=${mediaId}` : "?media"}
          hidden={!mediaId}
        >
          media
        </a>
        <Choices
          id="expand-mode"
          label="open"
          name="Open items"
          choices={[
            ["one", "one"],
            ["several", "several"],
            ["all", "all"],
          ]}
          current="one"
        />
      </span>
    </div>
    <ol id="items" class="items">
      {rows}
    </ol>
    <p id="empty" class="empty" hidden={!known || size > 0}>
      No items.
    </p>
  </section>
);
