// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What texts and files are called: as whoever sent them said, on the site and in its lists. Only what
// a name is saved as, in a download or a backup, leaves out what some system refuses.
// k.mjs has the same rules for encrypted items (test/bun/rules.test.ts compares them).

export const NAME_MAX_CHARS = 200;
/** File systems take 255 bytes: room for an extension, and for the ID beside a repeated name. */
const SAVED_MAX_BYTES = 200;

/** What shows nothing, or shows a name backwards so that it passes for another. */
const HIDDEN = /[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/gu;

/** Whole but for slashes, which would end it in an address; "../" and the like at its start go. */
const givenName = (name: string): string =>
  name
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(HIDDEN, "")
    .trim()
    .replace(/^(?:\.{0,2}[\\/])+/, "")
    .replace(/[\\/]/g, "-")
    .trim();

const cut = (name: string, chars: number): string => {
  const points = [...name];
  return points.length > chars ? points.slice(0, chars).join("").trimEnd() : name;
};

const extensionOf = (name: string): string => /\.[\p{L}\p{N}]{1,10}$/u.exec(name)?.[0] ?? "";

/** Empty when there is nothing of it to show. */
export const chosenTextName = (name: string): string => cut(givenName(name), NAME_MAX_CHARS);

export const chosenFileName = (name: string): string => {
  const given = givenName(name) || "file";
  const extension = extensionOf(given);
  const base = given.slice(0, given.length - extension.length);
  return cut(base, NAME_MAX_CHARS - extension.length) + extension;
};

/** Of another type, perhaps. "12.05" and "Dr. Silva" have none. */
const TYPED_EXTENSION = /\.(?=\d*[a-z])[a-z\d]{1,5}$/i;

/** Always with the extension of what it is, so it opens with the right app. */
export const chosenMediaName = (name: string, extension: string, fallback = "image"): string => {
  const base = givenName(name).replace(TYPED_EXTENSION, "").trimEnd();
  return `${cut(base, NAME_MAX_CHARS - extension.length - 1) || fallback}.${extension}`;
};

/** Windows refuses these, whatever the extension. */
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

const cutBytes = (name: string, bytes: number): string => {
  const encoder = new TextEncoder();
  let left = bytes;
  let end = 0;
  for (const point of name) {
    left -= encoder.encode(point).byteLength;
    if (left < 0) break;
    end += point.length;
  }
  return name.slice(0, end);
};

/**
 * What any system can save. No leading ".", which would hide it or be some program's settings, nor
 * "-", which a shell command would read as an option.
 */
export const savedFileName = (name: string, fallback = "file"): string => {
  const given = givenName(name).replace(/[<>:"|?*]+/g, "-");
  const extension = extensionOf(given);
  const whole = given.slice(0, given.length - extension.length).replace(/^[. ]+/, "");
  const base = cutBytes(whole, SAVED_MAX_BYTES).replace(/[. ]+$/, "") || fallback;
  const safe = WINDOWS_RESERVED.test(base) || base.startsWith("-") ? `_${base}` : base;
  return safe + extension;
};

/** A text's may have no extension: it gets .txt. */
export const savedTextName = (name: string): string => {
  const saved = savedFileName(name);
  return extensionOf(saved) ? saved : `${saved}.txt`;
};
