// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What a photo looks like in some 25 bytes, sent along with it: a blur to show until it arrives.
import { fromBase64Url, toBase64Url } from "../../../domain/encoding";
import { SVG_TYPE } from "../../client/lib/addresses.js";
import { rgbaToThumbHash, thumbHashToDataURL } from "../../client/vendor/thumbhash.js";

/** The most it takes; more says nothing more. */
const SIDE = 100;

/** null for what this browser cannot draw: the photo goes without one. */
const thumbhashOf = async (file: Blob): Promise<string | null> => {
  if (!file.type.startsWith("image/") || file.type === SVG_TYPE) return null;
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, SIDE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context?.drawImage(image, 0, 0, width, height);
    image.close();
    const pixels = context?.getImageData(0, 0, width, height).data;
    return pixels ? toBase64Url(rgbaToThumbHash(width, height, pixels)) : null;
  } catch {
    return null;
  }
};

/** For a send: nothing of what opens only once may show. */
export const looksOf = async (file: Blob, { burn }: { burn: boolean }) => {
  const thumbhash = burn ? null : await thumbhashOf(file);
  return thumbhash ? { thumbhash } : {};
};

/** Its blur, as an address. Whoever sent it wrote it, so it may be anything. */
export const blurOf = (thumbhash: string | undefined): string | null => {
  try {
    return thumbhash ? thumbHashToDataURL(fromBase64Url(thumbhash)) : null;
  } catch {
    return null;
  }
};
