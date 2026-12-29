// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// /.v/<token>: a read-only list the writer can rotate; each item has its own share link.
import { type NamespaceRef, objectName, type StoredItem, sharedItem } from "../domain/model";
import type { ViewEntry } from "../domain/namespace/views";
import { SHARED_PATH } from "../domain/routing";
import { readShareToken } from "../domain/tokens";
import type { AccessEvent } from "../domain/visits";
import type { Deps } from "./deps";

export type ViewRequest = { viewId: string; entries: ViewEntry[]; previousToken: string | null };

export const parseViewRequest = (body: unknown): ViewRequest | null => {
  if (
    !body ||
    typeof body !== "object" ||
    !("viewId" in body) ||
    typeof body.viewId !== "string" ||
    !("entries" in body) ||
    !Array.isArray(body.entries) ||
    !("previousToken" in body) ||
    (body.previousToken !== null && typeof body.previousToken !== "string") ||
    !body.entries.every(
      (entry: unknown) =>
        entry &&
        typeof entry === "object" &&
        "id" in entry &&
        typeof entry.id === "string" &&
        (!("envelope" in entry) || typeof entry.envelope === "string"),
    )
  ) {
    return null;
  }
  return {
    viewId: body.viewId,
    entries: body.entries as ViewEntry[],
    previousToken: body.previousToken as string | null,
  };
};

export const createViews = ({
  hub,
  namespace,
  config,
}: Pick<Deps, "hub" | "namespace" | "config">) => {
  /** A view by its link's token, and the box it is of. */
  const open = async (text: string, visitor: AccessEvent) => {
    const token = readShareToken(text);
    if (!token) return null;
    const ref = await hub().resolveView(token);
    if (!ref) return null;
    const view = await namespace(ref).viewContents(token, visitor);
    if (!view) return null;
    return { ref, view };
  };

  const describe = async (
    text: string,
    visitor: AccessEvent,
    { summary = false, limit }: { summary?: boolean; limit?: number } = {},
  ) => {
    const found = await open(text, visitor);
    if (!found) return null;
    const { ref, view } = found;
    const selected = limit === undefined ? view.entries : view.entries.slice(0, limit);
    const tokens = await hub().createShares(
      ref,
      selected.map(({ item }) => ({
        id: item.id,
        expiresAt: item.expiresAt,
      })),
    );
    const entries = selected.map(
      ({ item, envelope }: { item: StoredItem; envelope?: string }, index) => ({
        url: `${config.basePath}${SHARED_PATH}/${tokens[index]}`,
        item: sharedItem(item, summary),
        ...(envelope ? { envelope } : {}),
      }),
    );
    return { viewId: view.viewId, active: view.active, createdAt: view.createdAt, entries };
  };

  /**
   * One entry, by position (1 is the first, 0 the last) or by its link's token,
   * as a namespace finds its items. Only its own share link is made.
   */
  const entry = async (text: string, visitor: AccessEvent, selector: string) => {
    const found = await open(text, visitor);
    if (!found) return null;
    const { ref, view } = found;
    const entries = view.entries as { item: StoredItem; envelope?: string }[];
    const index = /^(?:0|[1-9]\d{0,5})$/.test(selector)
      ? (Number(selector) || entries.length) - 1
      : await indexOfShare(entries, ref, selector);
    const chosen = entries[index];
    if (!chosen) return null;
    const [shareToken] = await hub().createShares(ref, [
      { id: chosen.item.id, expiresAt: chosen.item.expiresAt },
    ]);
    return {
      ref,
      itemId: chosen.item.id,
      shareToken: shareToken as string,
      position: index + 1,
      viewId: view.viewId,
      item: sharedItem(chosen.item),
      envelope: chosen.envelope,
    };
  };

  /** -1 unless the token is a share link of this view's own namespace and items. */
  const indexOfShare = async (entries: { item: StoredItem }[], ref: NamespaceRef, text: string) => {
    const shareToken = readShareToken(text);
    if (!shareToken) return -1;
    const share = (await hub().resolveShare(shareToken)) as {
      ref: NamespaceRef;
      itemId: string;
    } | null;
    if (!share || objectName(share.ref) !== objectName(ref)) return -1;
    return entries.findIndex(({ item }) => item.id === share.itemId);
  };

  return { describe, entry };
};
