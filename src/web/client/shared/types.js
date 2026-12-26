// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What a browser may show in a tab under this site's name: nothing in these can act.

export const SVG_TYPE = "image/svg+xml";

/** As the server tells them by their bytes (domain/media.ts). */
const RASTER_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "image/heic",
]);

export const isShownImage = (type) => RASTER_TYPES.has(type) || type === SVG_TYPE;

/** Plain text, raster images, sound and video. Not an SVG, which can hold scripts and links. */
export const isInert = (type) =>
  RASTER_TYPES.has(type) || /^(video|audio)\//.test(type) || /^text\/plain(;|$)/.test(type);
