// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The HTTP side of sends and edits; storing is application/items.ts.

import {
  createItems,
  type EditOptions,
  type ReplaceResult,
  type SendOptions,
} from "../application/items";
import {
  describePlainFile,
  InvalidUtf8Error,
  type ObjectInput,
  peek,
  sha256Of,
  strictUtf8,
  type Upload,
  validatedText,
} from "../domain/contents";
import { SIGNATURE_BYTES, safeFileName } from "../domain/media";
import {
  type NamespaceRef,
  publicItem,
  SEALED_METADATA_PATTERN,
  TEXT_PREVIEW_CHARS,
  THUMBHASH_PATTERN,
} from "../domain/model";
import type { ItemRef, Saved } from "../domain/namespace";
import { type Api, type AppContext, jsonError, readLimited, writeVerifier } from "./context";

const BURN_HEADER_VALUES = new Set(["1", "true", "yes"]);
const MAX_EXPIRES_IN_SECONDS = 30 * 24 * 60 * 60;
export const longestExpiry = (itemTtlMs: number) =>
  itemTtlMs ? itemTtlMs / 1000 : MAX_EXPIRES_IN_SECONDS;
const MAX_READS = 1_000_000;
/** What the page and `curl -d` send. */
const TEXT_TYPES = new Set(["text/plain", "application/x-www-form-urlencoded"]);
export const decodeFilename = (value: string | undefined): string | null => {
  if (!value) return null;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Short to type: `-H burn:1`. */
const burnRequested = (c: AppContext) =>
  BURN_HEADER_VALUES.has((c.req.header("burn") ?? "").trim().toLowerCase());

const requestedExpiry = (c: AppContext, itemTtlMs: number): number | null | Response => {
  const raw = c.req.header("expires-in");
  if (raw === undefined) return null;
  if (!/^[1-9]\d*$/.test(raw.trim())) {
    return jsonError(c, 400, "Expires-In must be a positive integer of seconds.");
  }
  const seconds = Number(raw.trim());
  const max = longestExpiry(itemTtlMs);
  if (!Number.isSafeInteger(seconds) || seconds > max) {
    return jsonError(c, 400, `Expires-In must be at most ${max} seconds.`);
  }
  return seconds;
};

/** `Burn: 1` is the one-read spelling of `Reads: 1`. */
const requestedReads = (c: AppContext): number | null | Response => {
  const raw = c.req.header("reads");
  if (raw === undefined) return null;
  if (!/^[1-9]\d*$/.test(raw.trim())) {
    return jsonError(c, 400, "Reads must be a positive integer.");
  }
  const count = Number(raw.trim());
  if (!Number.isSafeInteger(count) || count > MAX_READS) {
    return jsonError(c, 400, `Reads must be at most ${MAX_READS}.`);
  }
  if (burnRequested(c) && count !== 1) {
    return jsonError(c, 400, "Burn: 1 conflicts with Reads greater than one.");
  }
  return count;
};

const streamedBody = async (c: AppContext, limit: number): Promise<Upload | Response> => {
  const size = Number(c.req.header("content-length") ?? Number.NaN);
  if (size === 0 || !c.req.raw.body) return jsonError(c, 400, "The content is empty.");
  if (!Number.isSafeInteger(size) || size < 0) {
    return jsonError(c, 411, "A Content-Length header is required.");
  }
  if (size > limit) return jsonError(c, 413, `The limit is ${limit} bytes.`);
  const { head, body } = await peek(c.req.raw.body, SIGNATURE_BYTES);
  return { body, size, head };
};

const readBody = async (c: AppContext, limit: number) => {
  const bytes = await readLimited(c, limit);
  if (!bytes) return jsonError(c, 413, `The limit is ${limit} bytes.`);
  if (bytes.byteLength === 0) return jsonError(c, 400, "The content is empty.");
  return bytes;
};

const NOT_UTF8 = "Text must be UTF-8. Send files as application/octet-stream.";

/**
 * A text's body, for a send or an edit alike: kept inline when short, stored
 * as an object otherwise. A long declared body streams to storage and is
 * checked as it goes (`validate`); a short or undeclared one is read first.
 */
type TextBody =
  | { inline: { kind: "text"; text: string; size: number; sha256: string } }
  | {
      upload: Upload;
      /** Its preview fills in as the body streams: named in place, never copied before. */
      input: { kind: "text"; preview: string; name?: string };
      validate?: () => void;
    };

/** Throws when the bytes are not UTF-8. */
const textBodyOf = (bytes: Uint8Array, inlineTextBytes: number): TextBody => {
  const text = strictUtf8().decode(bytes);
  if (bytes.byteLength > inlineTextBytes) {
    return {
      upload: { body: new Blob([bytes]).stream(), size: bytes.byteLength, head: new Uint8Array() },
      input: { kind: "text", preview: text.slice(0, TEXT_PREVIEW_CHARS) },
    };
  }
  return { inline: { kind: "text", text, size: bytes.byteLength, sha256: sha256Of(bytes) } };
};

const readTextBody = async (
  c: AppContext,
  { maxTextBytes, inlineTextBytes }: { maxTextBytes: number; inlineTextBytes: number },
): Promise<TextBody | Response> => {
  const declared = Number(c.req.header("content-length") ?? Number.NaN);
  if (Number.isSafeInteger(declared) && declared > maxTextBytes) {
    return jsonError(c, 413, `The limit is ${maxTextBytes} bytes.`);
  }
  if (Number.isSafeInteger(declared) && declared > inlineTextBytes) {
    const upload = await streamedBody(c, maxTextBytes);
    if (upload instanceof Response) return upload;
    return validatedText(upload);
  }
  const bytes = await readBody(c, maxTextBytes);
  if (bytes instanceof Response) return bytes;
  try {
    return textBodyOf(bytes, inlineTextBytes);
  } catch {
    return jsonError(c, 415, NOT_UTF8);
  }
};

/** A streamed text found not to be UTF-8 while it was stored. */
const refusingInvalidUtf8 = async (c: AppContext, store: () => Promise<Response>) => {
  try {
    return await store();
  } catch (error) {
    if (error instanceof InvalidUtf8Error) return jsonError(c, 415, NOT_UTF8);
    throw error;
  }
};

/** 200 when the same contents were already there, now moved to the top. */
const sentResponse = (c: AppContext, saved: Saved) =>
  saved.existing
    ? c.json({ ...publicItem(saved.item), existing: true }, 200)
    : c.json(publicItem(saved.item), 201);

type Asked = { burn: boolean; expiresInSeconds: number | null };

export const createUploads = (api: Api) => {
  const { config, later, record, visit } = api;
  const items = createItems(api);
  const defer = (c: AppContext) => (work: Promise<unknown>) => later(c, work);

  const sendOptions = async (
    c: AppContext,
    expiresInSeconds: number | null,
    reads: number | null,
  ): Promise<SendOptions> => {
    const token = c.req.header("view-token");
    const envelope = c.req.header("view-envelope");
    const skip = c.req.header("push-skip")?.trim() ?? "";
    return {
      burn: burnRequested(c),
      visitor: visit(c),
      expiresInSeconds,
      reads,
      verifier: await writeVerifier(c),
      view: token ? { token, ...(envelope ? { envelope } : {}) } : undefined,
      deduplicate: c.req.header("no-dedup") !== "1",
      // So the sending device is not notified of its own send (domain/push.ts).
      pushSkip: /^[A-Za-z0-9_-]{22}$/.test(skip) ? skip : null,
    };
  };
  const editOptions = async (c: AppContext): Promise<EditOptions> => ({
    visitor: visit(c),
    verifier: await writeVerifier(c),
  });

  const uploadFile = async (c: AppContext, ref: NamespaceRef, filename: string | null) => {
    const expiresIn = requestedExpiry(c, config.itemTtlMs);
    if (expiresIn instanceof Response) return expiresIn;
    const reads = requestedReads(c);
    if (reads instanceof Response) return reads;
    const thumbhash = c.req.header("x-thumbhash");
    if (thumbhash !== undefined && !THUMBHASH_PATTERN.test(thumbhash)) {
      return jsonError(c, 400, "X-Thumbhash must be a ThumbHash in base64url.");
    }
    const upload = await streamedBody(c, config.maxFileBytes);
    if (upload instanceof Response) return upload;
    const saved = await items.saveObject(
      ref,
      upload,
      { ...describePlainFile(upload, filename), thumbhash } as ObjectInput,
      await sendOptions(c, expiresIn, reads),
      defer(c),
    );
    record(c, "sentFile");
    return sentResponse(c, saved);
  };

  const uploadPlain = async (c: AppContext, ref: NamespaceRef) => {
    const expiresIn = requestedExpiry(c, config.itemTtlMs);
    if (expiresIn instanceof Response) return expiresIn;
    const reads = requestedReads(c);
    if (reads instanceof Response) return reads;
    const contentType = (c.req.header("content-type") || "").split(";", 1)[0]?.trim().toLowerCase();
    if (!TEXT_TYPES.has(contentType ?? "")) {
      return uploadFile(c, ref, decodeFilename(c.req.header("x-filename")));
    }
    const requestedName = decodeFilename(c.req.header("x-text-name"));
    const name =
      requestedName === null ? undefined : safeFileName(requestedName.replace(/[\\/]/g, "-"));
    if (name && (burnRequested(c) || reads !== null)) {
      return jsonError(c, 400, "A limited-read text cannot have a public name.");
    }

    const body = await readTextBody(c, config);
    if (body instanceof Response) return body;
    if (name && "input" in body) body.input.name = name;
    return refusingInvalidUtf8(c, async () => {
      const options = await sendOptions(c, expiresIn, reads);
      const saved: Saved =
        "inline" in body
          ? await items.save(ref, { ...body.inline, ...(name ? { name } : {}) }, options)
          : await items.saveObject(ref, body.upload, body.input, options, defer(c), body.validate);
      record(c, "sentText");
      return sentResponse(c, saved);
    });
  };

  /** What a send asks for, when it does not come as headers (mcp.ts). */
  const askedOptions = async (c: AppContext, { burn, expiresInSeconds }: Asked) => ({
    ...(await sendOptions(c, expiresInSeconds, null)),
    burn,
  });

  /** A text already read. A limited read keeps no name: it would show. */
  const sendText = async (
    c: AppContext,
    ref: NamespaceRef,
    bytes: Uint8Array,
    asked: Asked & { name: string | null },
  ): Promise<Saved> => {
    const body = textBodyOf(bytes, config.inlineTextBytes);
    const options = await askedOptions(c, asked);
    const name =
      asked.name && !asked.burn ? { name: safeFileName(asked.name.replace(/[\\/]/g, "-")) } : {};
    const saved: Saved =
      "inline" in body
        ? await items.save(ref, { ...body.inline, ...name }, options)
        : await items.saveObject(ref, body.upload, { ...body.input, ...name }, options, defer(c));
    record(c, "sentText");
    return saved;
  };

  /** A file already read. */
  const sendFile = async (
    c: AppContext,
    ref: NamespaceRef,
    bytes: Uint8Array<ArrayBuffer>,
    asked: Asked & { filename: string | null; thumbhash?: string },
  ): Promise<Saved> => {
    const upload = {
      body: new Blob([bytes]).stream(),
      size: bytes.byteLength,
      head: bytes.slice(0, SIGNATURE_BYTES),
    };
    const saved = await items.saveObject(
      ref,
      upload,
      { ...describePlainFile(upload, asked.filename), thumbhash: asked.thumbhash } as ObjectInput,
      await askedOptions(c, asked),
      defer(c),
    );
    record(c, "sentFile");
    return saved;
  };

  const uploadSealed = async (c: AppContext, ref: NamespaceRef) => {
    const expiresIn = requestedExpiry(c, config.itemTtlMs);
    if (expiresIn instanceof Response) return expiresIn;
    const reads = requestedReads(c);
    if (reads instanceof Response) return reads;
    const metadata = c.req.header("x-sealed-metadata") ?? "";
    if (!SEALED_METADATA_PATTERN.test(metadata)) {
      return jsonError(c, 400, "Missing or invalid X-Sealed-Metadata header.");
    }
    // The browser already checked that the ciphertext (plus IV and tag) fits.
    const upload = await streamedBody(c, config.maxFileBytes);
    if (upload instanceof Response) return upload;
    const saved = await items.saveObject(
      ref,
      upload,
      { kind: "sealed", metadata },
      await sendOptions(c, expiresIn, reads),
      defer(c),
    );
    record(c, "sentEncrypted");
    return sentResponse(c, saved);
  };

  const editResponse = (c: AppContext, result: ReplaceResult) => {
    if (!result) return jsonError(c, 404, "Item not found.");
    if ("error" in result) return jsonError(c, result.conflict ? 412 : 400, result.error);
    const kind = result.item.kind;
    record(c, kind === "sealed" ? "sentEncrypted" : kind === "text" ? "sentText" : "sentFile");
    return c.json(publicItem(result.item));
  };

  /** Same inline/blob and UTF-8 rules as a send, so an edit cannot sneak past them. */
  const editText = async (c: AppContext, ref: NamespaceRef, item: ItemRef, expected: string) => {
    if (ref.space === "sealed") {
      const metadata = c.req.header("x-sealed-metadata") ?? "";
      if (!SEALED_METADATA_PATTERN.test(metadata)) {
        return jsonError(c, 400, "Missing or invalid X-Sealed-Metadata header.");
      }
      const upload = await streamedBody(c, config.maxFileBytes);
      if (upload instanceof Response) return upload;
      return editResponse(
        c,
        await items.replaceObject(
          ref,
          item,
          expected,
          upload,
          { kind: "sealed", metadata },
          await editOptions(c),
          defer(c),
        ),
      );
    }

    const contentType = (c.req.header("content-type") || "").split(";", 1)[0]?.trim().toLowerCase();
    if (!TEXT_TYPES.has(contentType ?? "")) {
      // Only a bundle becomes another bundle (see replacedItem).
      const upload = await streamedBody(c, config.maxFileBytes);
      if (upload instanceof Response) return upload;
      const input = describePlainFile(upload, decodeFilename(c.req.header("x-filename")));
      return editResponse(
        c,
        await items.replaceObject(
          ref,
          item,
          expected,
          upload,
          input,
          await editOptions(c),
          defer(c),
        ),
      );
    }
    const body = await readTextBody(c, config);
    if (body instanceof Response) return body;
    return refusingInvalidUtf8(c, async () => {
      const options = await editOptions(c);
      return editResponse(
        c,
        "inline" in body
          ? await items.replace(ref, item, expected, body.inline, options)
          : await items.replaceObject(
              ref,
              item,
              expected,
              body.upload,
              body.input,
              options,
              defer(c),
              body.validate,
            ),
      );
    });
  };

  /** A text already read, in the place of another. */
  const replaceText = async (
    c: AppContext,
    ref: NamespaceRef,
    item: ItemRef,
    bytes: Uint8Array,
    expected: string,
  ): Promise<ReplaceResult> => {
    const body = textBodyOf(bytes, config.inlineTextBytes);
    const options = await editOptions(c);
    const result =
      "inline" in body
        ? await items.replace(ref, item, expected, body.inline, options)
        : await items.replaceObject(
            ref,
            item,
            expected,
            body.upload,
            body.input,
            options,
            defer(c),
          );
    if (result && !("error" in result)) record(c, "sentText");
    return result;
  };

  return { editText, replaceText, sendText, sendFile, uploadFile, uploadPlain, uploadSealed };
};
