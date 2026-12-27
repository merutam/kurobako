// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { copyText as copy } from "../../client/lib/common.js";

/** Called straight from a tap, even while the text still loads: browsers refuse it later. */
export const copyText = async (text: string | Promise<string>) => {
  try {
    await copy(text);
    return true;
  } catch {
    return false;
  }
};

/** A text, or pictures; null where the page may not read the clipboard, as inside an assistant. */
export const readClipboard = async (): Promise<string | File[] | null> => {
  const { clipboard } = navigator;
  try {
    if (!clipboard.read) return await clipboard.readText();
    const items = await clipboard.read();
    const holding = items.find(({ types }) => types.includes("text/plain"));
    if (holding) return await (await holding.getType("text/plain")).text();
    const pictures = items.flatMap((item) => {
      const type = item.types.find((name) => name.startsWith("image/"));
      return type ? [item.getType(type).then((blob) => pictureOf(blob, type))] : [];
    });
    return pictures.length ? await Promise.all(pictures) : null;
  } catch {
    return null;
  }
};

const pictureOf = (blob: Blob, type: string) =>
  new File([blob], `pasted.${type.slice(6).replace("jpeg", "jpg")}`, { type });
