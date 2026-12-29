// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/** Anything else is a plain download. */
export type AcceptedMedia = {
  kind: "image" | "video" | "audio" | "document";
  extension:
    | "png"
    | "jpg"
    | "gif"
    | "webp"
    | "avif"
    | "heic"
    | "svg"
    | "mp4"
    | "mov"
    | "webm"
    | "mkv"
    | "mp3"
    | "wav"
    | "flac"
    | "ogg"
    | "m4a"
    | "pdf";
  mime: string;
};

const ascii = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/** An SVG may start with a declaration, comments and a doctype before <svg. */
export const SIGNATURE_BYTES = 1024;

const EBML_SCAN_BYTES = 64;

/** Only these hold video; other ISO media files are downloads. */
const MP4_BRANDS = [
  "isom",
  "iso2",
  "iso4",
  "iso5",
  "iso6",
  "mp41",
  "mp42",
  "avc1",
  "M4V ",
  "mmp4",
  "dash",
];

const ebmlDocType = (bytes: Uint8Array): string | null => {
  if (bytes.length < 4 || bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf) return null;
  if (bytes[3] !== 0xa3) return null;
  for (let index = 4; index + 2 < Math.min(bytes.length, EBML_SCAN_BYTES); index += 1) {
    if (bytes[index] !== 0x42 || bytes[index + 1] !== 0x82) continue;
    const size = bytes[index + 2] ?? 0;
    if (!(size & 0x80)) return null;
    return ascii(bytes, index + 3, size & 0x7f);
  }
  return null;
};

/**
 * A doctype with an internal subset declares entities, which no image needs.
 * SVGs can hold scripts: like everything, they are served in a sandbox.
 */
const isSvg = (bytes: Uint8Array): boolean => {
  let text = new TextDecoder().decode(bytes.subarray(0, SIGNATURE_BYTES));
  for (;;) {
    text = text.trimStart();
    if (text.startsWith("<?xml")) {
      const end = text.indexOf("?>");
      if (end === -1) return false;
      text = text.slice(end + 2);
    } else if (text.startsWith("<!--")) {
      const end = text.indexOf("-->", 4);
      if (end === -1) return false;
      text = text.slice(end + 3);
    } else if (/^<!doctype\s/i.test(text)) {
      const end = text.indexOf(">");
      if (end === -1 || text.slice(0, end).includes("[")) return false;
      text = text.slice(end + 1);
    } else {
      return /^<svg[\s/>]/.test(text);
    }
  }
};

const image = (extension: AcceptedMedia["extension"], mime: string): AcceptedMedia => ({
  kind: "image",
  extension,
  mime,
});
const video = (extension: AcceptedMedia["extension"], mime: string): AcceptedMedia => ({
  kind: "video",
  extension,
  mime,
});
const audio = (extension: AcceptedMedia["extension"], mime: string): AcceptedMedia => ({
  kind: "audio",
  extension,
  mime,
});

/** Phones' recorders write sound in these, which otherwise are left as downloads. */
const PHONE_BRANDS = ["3gp4", "3gp5", "3gp6"];

export const PDF_MIME = "application/pdf";

/**
 * Not from the name, which the client controls. But for one question between two harmless answers:
 * an MP4 often does not say at its start whether it has only sound, and one named .m4a does.
 */
export const detectMedia = (bytes: Uint8Array, name = ""): AcceptedMedia | null => {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return image("png", "image/png");
  }

  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return image("jpg", "image/jpeg");
  }

  if (bytes.length >= 6 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a")) {
    return image("gif", "image/gif");
  }

  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return image("webp", "image/webp");
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WAVE") {
    return audio("wav", "audio/wav");
  }
  if (bytes.length >= 4 && ascii(bytes, 0, 4) === "fLaC") return audio("flac", "audio/flac");
  if (bytes.length >= 3 && ascii(bytes, 0, 3) === "ID3") return audio("mp3", "audio/mpeg");
  if (bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe6) === 0xe2) {
    return audio("mp3", "audio/mpeg");
  }
  if (
    bytes.length >= 36 &&
    ascii(bytes, 0, 4) === "OggS" &&
    (ascii(bytes, 28, 8) === "OpusHead" || ascii(bytes, 29, 6) === "vorbis")
  ) {
    return audio("ogg", "audio/ogg");
  }

  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (brand === "avif" || brand === "avis") {
      return image("avif", "image/avif");
    }

    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) {
      return image("heic", "image/heic");
    }

    if (brand === "qt  ") return video("mov", "video/quicktime");
    if (brand === "M4A " || brand === "M4B ") return audio("m4a", "audio/mp4");
    if (/\.m4[ab]$/i.test(name) && [...MP4_BRANDS, ...PHONE_BRANDS].includes(brand)) {
      return audio("m4a", "audio/mp4");
    }
    if (MP4_BRANDS.includes(brand)) return video("mp4", "video/mp4");
  }

  if (ascii(bytes, 0, 5) === "%PDF-") {
    return { kind: "document", extension: "pdf", mime: PDF_MIME };
  }

  const docType = ebmlDocType(bytes);
  if (docType === "webm") return video("webm", "video/webm");
  if (docType === "matroska") return video("mkv", "video/x-matroska");

  if (isSvg(bytes)) return image("svg", "image/svg+xml");

  return null;
};

const cleanName = (value: string): string =>
  value
    .normalize("NFKC")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what this removes.
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^\p{L}\p{N}._ -]+/gu, "-")
    .replace(/\s+/g, " ")
    .replace(/^\.+|\.+$/g, "")
    .trim();

/** Windows refuses these, whatever the extension. */
const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

/** No leading "-", which a shell command would read as an option. */
const safeBase = (value: string, fallback: string): string => {
  const base = cleanName(value).slice(0, 100);
  if (!base) return fallback;
  return WINDOWS_RESERVED.test(base) || base.startsWith("-") ? `_${base}` : base;
};

const safeBaseName = (value: string, fallback: string): string => {
  const lastSegment = value.split(/[\\/]/).at(-1) || fallback;
  return safeBase(lastSegment.replace(/\.[^.]+$/, ""), fallback);
};

/** Always the extension of what it is, so it opens with the right app. */
export const safeMediaName = (value: string, extension: string, fallback = "image"): string =>
  `${safeBaseName(value, fallback)}.${extension}`;

export const safeFileName = (value: string): string => {
  const lastSegment = value.split(/[\\/]/).at(-1) || "file";
  const extension = /\.([\p{L}\p{N}]{1,10})$/u.exec(lastSegment)?.[1];
  const base = safeBase(lastSegment.replace(/\.[^.]+$/, ""), "file");
  return extension ? `${base}.${extension}` : base;
};

/** A new name is no path: only "../" and the like at its start are left out. */
export const pathless = (name: string): string =>
  name.replace(/^(?:\.{0,2}[\\/])+/, "").replace(/[\\/]/g, "-");

/** Old names without an extension get .txt. */
export const safeTextFileName = (name: string): string => {
  const safe = safeFileName(name);
  return /\.[\p{L}\p{N}]{1,10}$/u.test(safe) ? safe : `${safe}.txt`;
};

/** Those an assistant, and every browser, can show. */
export const SHARED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
