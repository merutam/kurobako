// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What an item is, for the server's pages and the browser's.
import { BUNDLE_MIME } from "../../../protocol/bundle.js";
import { compactText, HIDDEN_TITLE } from "./format.js";

export const limitedItem = (item) => Boolean(item.burn || item.readsLeft !== undefined);

/** Long texts arrive as a preview; the whole text is fetched when needed. */
export const describePlain = (item) =>
  item.kind === "text"
    ? {
        kind: "text",
        title:
          item.name ??
          (limitedItem(item) ? HIDDEN_TITLE : compactText(item.text ?? item.preview ?? "")),
        size: item.size,
        isImage: false,
        isVideo: false,
        isAudio: false,
      }
    : {
        kind: "file",
        title: item.filename,
        filename: item.filename,
        mime: item.mime,
        size: item.size,
        isImage: item.kind === "image",
        isVideo: item.mime?.startsWith("video/") ?? false,
        isAudio: item.mime?.startsWith("audio/") ?? false,
        isBundle: item.mime === BUNDLE_MIME,
      };

/** What an item shows as, from describePlain's (or a sealed item's decrypted) info. */
export const kindOf = (info) =>
  info.kind === "unreadable"
    ? "unreadable"
    : info.kind === "text"
      ? "text"
      : info.isImage
        ? "image"
        : info.isVideo
          ? "video"
          : info.isAudio
            ? "audio"
            : info.isBundle
              ? "bundle"
              : "file";
