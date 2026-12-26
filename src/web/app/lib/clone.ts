// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { request } from "../../client/lib/common.js";
import { limitedItem } from "../../client/shared/item-row.js";
import { type Mode, patiently, type Raw } from "../sources/mode-source";
import { siteMode } from "../sources/site";
import type { Cloned } from "../sources/source";
import { looksOf } from "./thumbhash";

const fresh = async (url: string) => (await request(url, { cache: "no-store" })).json();

/** Copies a view's items, the oldest first, to a box that must be empty. */
export const cloneInto = async (
  box: string,
  view: Mode,
  /** Also what opens a limited number of times: each copy is one of them. */
  limited: boolean,
  onProgress: (done: Cloned) => void,
): Promise<Cloned> => {
  const target = await siteMode(box);
  const headers: Record<string, string> = target.writeKey ? { "Write-Key": target.writeKey } : {};
  const existing = await (await request(`${target.basePath}/views`, { headers })).json();
  if (existing.items.length || existing.views.length) {
    throw new Error("That box has something in it: choose a new one.");
  }
  const done = { copied: 0, skipped: 0 };
  // As it is now, not as when the page was opened.
  const items: Raw[] = await fresh(`${view.basePath}/ls?summary`);
  for (const { id } of items.reverse()) {
    onProgress({ ...done });
    const address = `${view.basePath}/${encodeURIComponent(id)}.json`;
    const raw: Raw = await fresh(address);
    const once = limitedItem(raw);
    if (once && !limited) {
      done.skipped += 1;
      continue;
    }
    const { kind, title, filename } = await view.describe(raw);
    const contents = kind === "text" ? await view.loadText(raw) : await view.loadBlob(raw);
    if (!once) {
      const now: Raw = await fresh(address);
      // Changed while it was read: half of one, half of the other.
      if ((now.updatedAt ?? now.createdAt) !== (raw.updatedAt ?? raw.createdAt)) {
        done.skipped += 1;
        continue;
      }
    }
    // A copy is new: no limits, no expiry chosen, and kept even if the same is there already.
    const settings = { burn: false, expiresIn: null, pushSkip: null, deduplicate: false };
    if (typeof contents === "string") {
      // Only a name given by hand: a text named by its beginning is named so again.
      const name = once ? undefined : raw.kind === "sealed" ? title : raw.name;
      await patiently(() => target.sendText(contents, { ...settings, name }));
    } else {
      const file = new File([contents], filename || "file", { type: contents.type });
      const looks = await looksOf(file, settings);
      await patiently(() => target.sendFile(file, { ...settings, ...looks }));
    }
    done.copied += 1;
  }
  return done;
};
