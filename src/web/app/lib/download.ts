// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { PDF_MIME } from "../../../domain/media";
import type { Abilities, Item } from "../sources/source";

/**
 * Where the browser's own reader shows a PDF, in a tab of its own; null for anything else, and for
 * an encrypted one, which only this page can open.
 */
export const readerOf = (item: Item, { save }: Abilities) =>
  item.mime === PDF_MIME && !save && /^https?:\/\//.test(item.url) ? `${item.url}/c` : null;

/** How a file gets to the device: by a link, or by what the page does; null when neither can. */
export const downloadOf = (item: Item, { save }: Abilities) => {
  if (save) return { save: () => save(item) };
  // Another kind of address would run in this page.
  return /^https?:\/\//.test(item.url) ? { href: `${item.url}/d` } : null;
};
