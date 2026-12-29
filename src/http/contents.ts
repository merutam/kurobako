// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ByteRange } from "../domain/host";
import { PDF_MIME } from "../domain/media";
import {
  type InlineTextItem,
  lastRead,
  type NamespaceRef,
  type ObjectItem,
  readLimitedItem,
  type StoredItem,
} from "../domain/model";
import { savedFileName, savedTextName } from "../domain/names";
import type { ItemRef } from "../domain/namespace";
import { isInert } from "../web/client/shared/types.js";
import type { Api, AppContext } from "./context";

/** RFC 6266: `filename*` for any name, plain `filename` for clients like `curl -J`. */
const attachment = (filename: string) => {
  const ascii = filename
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7e]|["\\]/g, "_");
  // RFC 5987 also wants ' ( ) * encoded, which encodeURIComponent leaves.
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
};

/** One range only (RFC 9110): several fall back to the whole object. */
const requestedRange = (
  header: string | undefined,
  size: number,
): ByteRange | "unsatisfiable" | null => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (!match) return null;
  const [, first = "", last = ""] = match;
  if (!first && !last) return null;
  if (!first) {
    const length = Math.min(Number(last), size);
    return length > 0 ? { offset: size - length, length } : "unsatisfiable";
  }
  const offset = Number(first);
  if (offset >= size) return "unsatisfiable";
  const end = last ? Math.min(Number(last), size - 1) : size - 1;
  return end < offset ? "unsatisfiable" : { offset, length: end - offset + 1 };
};

const contentRange = ({ offset, length }: ByteRange, size: number) =>
  `bytes ${offset}-${offset + length - 1}/${size}`;

const unsatisfiable = (size: number) =>
  new Response(null, {
    status: 416,
    headers: { "Content-Range": `bytes */${size}`, "Cache-Control": "no-store" },
  });

/**
 * An unlimited item's contents change only with its version, so a browser may
 * keep them and ask again with If-None-Match: a 304 instead of the whole body.
 * A limited read is never kept: it must reach the server to be counted.
 */
const etagOf = (item: ObjectItem): string | null =>
  readLimitedItem(item) ? null : `"${item.id}.${item.updatedAt ?? item.createdAt}"`;

const cacheHeaders = (etag: string | null): Record<string, string> =>
  etag ? { ETag: etag, "Cache-Control": "private, no-cache" } : { "Cache-Control": "no-store" };

const matchesEtag = (header: string | undefined, etag: string) =>
  header?.split(",").some((tag) => {
    const trimmed = tag.trim();
    return trimmed === "*" || trimmed.replace(/^W\//, "") === etag;
  }) ?? false;

const contentTypeOf = (item: ObjectItem) =>
  item.kind === "sealed" ? "application/octet-stream" : item.mime;

const objectResponse = (
  item: ObjectItem,
  body: ReadableStream | ArrayBuffer,
  size: number,
  inline: boolean,
  unnamed: (id: string) => string,
  range: ByteRange | null = null,
) => {
  // Shown in a tab only when nothing in it can act; a PDF, in the browser's own reader. Anything else (an SVG, an unknown file)
  // downloads, even from the inline address, so a page that looks like a sign-in form never opens
  // under this site's name. An <img> or <video> ignores the disposition, so pages show them the same.
  const disposition =
    inline && item.kind !== "sealed" && (isInert(item.mime) || item.mime === PDF_MIME)
      ? "inline"
      : attachment(
          item.kind === "sealed"
            ? // Its name is sealed too: the server can only give it one of its own.
              `${unnamed(item.id)}.sealed`
            : item.kind === "text"
              ? item.name
                ? savedTextName(item.name)
                : `text-${unnamed(item.id)}.txt`
              : savedFileName(item.filename),
        );
  // Read whole and once: a range would consume it partway.
  return new Response(body, {
    status: range ? 206 : 200,
    headers: {
      "Content-Type": contentTypeOf(item),
      "Content-Length": String(range ? range.length : size),
      ...(range ? { "Content-Range": contentRange(range, size) } : {}),
      ...(readLimitedItem(item) ? {} : { "Accept-Ranges": "bytes" }),
      "Content-Disposition": disposition,
      ...cacheHeaders(etagOf(item)),
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
};

export const createContents = (api: Api) => {
  const { namespace, platform, later, record, visit } = api;

  const noteRead = (c: AppContext, item: StoredItem) => {
    if (lastRead(item)) record(c, "openedOnce");
  };

  const serveObject = async (
    c: AppContext,
    ref: NamespaceRef,
    preview: ObjectItem,
    inline: boolean,
    unnamed: (id: string) => string,
  ): Promise<Response | null> => {
    const ns = namespace(ref);
    let item = preview;
    const { blobs } = platform;
    const etag = etagOf(item);
    if (etag && matchesEtag(c.req.header("if-none-match"), etag)) {
      return new Response(null, { status: 304, headers: cacheHeaders(etag) });
    }
    // Players ask for ranges to start and to seek.
    const range = readLimitedItem(item) ? null : requestedRange(c.req.header("range"), item.size);
    if (range === "unsatisfiable") {
      return unsatisfiable(item.size);
    }
    const object = await blobs.get(item.object, range ?? undefined);
    if (!object) {
      return null;
    }
    // Only a limited read must be claimed, atomically, once storage opened it.
    if (readLimitedItem(item)) {
      try {
        const claimed = await ns.claimObject(item.id, undefined, item.object);
        if (!claimed) {
          await object.body.cancel();
          return null;
        }
        item = claimed;
      } catch (error) {
        await object.body.cancel().catch(() => {});
        throw error;
      }
    }
    noteRead(c, item);
    if (lastRead(item)) {
      // Deleted once streamed, or once the client gives up: the read happened either way.
      const { readable, writable } = new TransformStream();
      later(
        c,
        object.body
          .pipeTo(writable)
          .catch(() => {})
          .finally(() => blobs.delete([item.object])),
      );
      return objectResponse(item, readable, object.size, inline, unnamed);
    }
    return objectResponse(item, object.body, object.size, inline, unnamed, range);
  };

  /** Named downloads, so `curl -OJ` saves them sensibly. */
  const serveItem = async (
    c: AppContext,
    ref: NamespaceRef,
    selector: ItemRef,
    inline: boolean,
    {
      unnamed = (id) => id,
      closed,
    }: {
      /** How one without a name is called. */
      unnamed?: (id: string) => string;
      /**
       * For an address people pass on: what it answers for an item that opens a limited number of
       * times, whose read a link's preview would spend. Only /c and /d open one.
       */
      closed?: (item: StoredItem) => Response | Promise<Response>;
    } = {},
  ): Promise<Response | null> => {
    const looks = c.req.method === "HEAD";
    // One call: an object then opens from storage, a text is already here.
    const opened = (await namespace(ref).openItem(selector, visit(c), !closed && !looks)) as
      | { limited: StoredItem }
      | { text: InlineTextItem }
      | { object: ObjectItem }
      | null;
    if (!opened) return null;
    if ("limited" in opened) {
      const { limited } = opened;
      if (closed) return closed(limited);
      return c.body(null, 200, {
        "Content-Type": limited.kind === "sealed" ? "application/octet-stream" : limited.mime,
        "Content-Length": String(limited.size),
        "Cache-Control": "no-store",
      });
    }
    if ("object" in opened) return serveObject(c, ref, opened.object, inline, unnamed);
    const { text } = opened;
    noteRead(c, text);
    const bytes = new TextEncoder().encode(text.text);
    const limited = readLimitedItem(text);
    const range = limited ? null : requestedRange(c.req.header("range"), bytes.byteLength);
    if (range === "unsatisfiable") return unsatisfiable(bytes.byteLength);
    const { offset, length } = range ?? { offset: 0, length: bytes.byteLength };
    const part = bytes.slice(offset, offset + length);
    return c.body(part, range ? 206 : 200, {
      "Content-Type": text.mime,
      "Content-Length": String(part.byteLength),
      ...(range ? { "Content-Range": contentRange(range, bytes.byteLength) } : {}),
      ...(limited ? {} : { "Accept-Ranges": "bytes" }),
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      ...(inline
        ? {}
        : {
            "Content-Disposition": attachment(
              text.name ? savedTextName(text.name) : `text-${unnamed(text.id)}.txt`,
            ),
          }),
    });
  };

  return { serveItem };
};
