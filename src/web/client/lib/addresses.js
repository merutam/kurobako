// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A blob: address opened in a tab runs in this site's origin, outside the
// contents sandbox, with a type the sender chose. So blob: only carries inert
// types, and an SVG (which can hold scripts) goes as data:, which has no origin.

import { toBase64 } from "../../../domain/encoding";
import { isInert, SVG_TYPE } from "../shared/types.js";

export { isShownImage, SVG_TYPE } from "../shared/types.js";

export const objectAddress = (blob) =>
  URL.createObjectURL(
    isInert(blob.type) ? blob : blob.slice(0, blob.size, "application/octet-stream"),
  );

export const imageAddress = async (blob) =>
  blob.type === SVG_TYPE
    ? `data:${SVG_TYPE};base64,${toBase64(new Uint8Array(await blob.arrayBuffer()))}`
    : objectAddress(blob);
