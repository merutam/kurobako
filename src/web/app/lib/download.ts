// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { PDF_MIME } from "../../../domain/media";
import type { Abilities, Item } from "../sources/source";

/**
 * Where the browser's own reader shows a PDF, in a tab of its own; null for anything else, and for
 * an encrypted one, which only this page can open.
 */
export const readerOf = (item: Item, { opens, near, save }: Abilities) =>
  item.mime === PDF_MIME && !save && (near || !opens) && /^https?:\/\//.test(item.url)
    ? `${item.url}/c`
    : null;

/** How a file gets to the device: by a link, or by what the page does; null when neither can. */
export const downloadOf = (item: Item, { opens, near, save }: Abilities, siteUrl: string) => {
  if (save) return { save: () => save(item) };
  // Another kind of address would run in this page.
  if (!/^https?:\/\//.test(item.url)) return null;
  // Encrypted, and this page may not save: the site opens it.
  return opens && !near
    ? { href: siteUrl, label: "Save it on the site" }
    : { href: `${item.url}/d`, label: "Download" };
};
