// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { PDF_MIME } from "../../../domain/media";
import { defaultTextName } from "../../../domain/model";
import { limitedItem } from "../../client/shared/item.js";
import type { Item } from "../sources/source";

export type Kind = "text" | "link" | "image" | "audio" | "video" | "pdf" | "file" | "once";

export type Shown = {
  kind: Kind;
  /** What the tile says. */
  label: string;
  /** What a tap copies; null when the list does not have it whole. */
  copy: string | null;
  /** "PDF", for a file; "SQL", for a text of a format. */
  extension: string;
};

/** Sent as a file, whatever is in it. */
export const isFile = (kind: Kind) => !["text", "link", "once"].includes(kind);

export const extensionOf = (name: string) => /[^.]\.([a-z0-9_-]{1,12})$/i.exec(name)?.[1] ?? "";

const kindOfFile = (mime = ""): Kind => {
  if (mime === PDF_MIME) return "pdf";
  const [first] = mime.split("/");
  return first === "audio" || first === "video" ? first : "file";
};

/** What a file will be once it is sent. */
export const kindOf = ({ type }: File): Kind =>
  type.startsWith("image/") ? "image" : kindOfFile(type);

export const show = (item: Item): Shown => {
  if (limitedItem(item)) {
    const label = (item.readsLeft ?? 1) > 1 ? `Opens ${item.readsLeft} times` : "Opens once";
    return { kind: "once", label, copy: null, extension: "" };
  }
  if (item.kind !== "text") {
    const label = item.filename ?? "File";
    const kind = item.kind === "image" ? "image" : kindOfFile(item.mime);
    return { kind, label, copy: null, extension: extensionOf(label) || "file" };
  }
  const label = item.text ?? item.preview ?? "";
  const link = item.text !== undefined && /^https?:\/\/\S+$/.test(label.trim());
  // Its first words, unless someone chose a name: "version 2.5" has no extension.
  const named = item.name !== undefined && item.name !== defaultTextName(label);
  return {
    kind: link ? "link" : "text",
    label,
    copy: item.text ?? null,
    extension: named ? extensionOf(item.name ?? "") : "",
  };
};
