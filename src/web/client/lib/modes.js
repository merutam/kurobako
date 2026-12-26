// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { BUNDLE_MIME } from "../../../protocol/bundle.js";
import {
  contentSize,
  defaultTextName,
  fileMetadata,
  newViewId,
  openReadOnlySpace,
  openSealedSpace,
} from "../../../sdk/k.mjs";
import { SITE, request as siteRequest } from "./common.js";
import { describeOpened, describePlain, limitedItem, sealedStream } from "./items.js";

const burnHeaders = (burn) => (burn ? { Burn: "1" } : {});
/**
 * `deduplicate: false` keeps a copy even if the same contents are there (a
 * clone); `pushSkip`, this device's push ID, so it is not told of its own send.
 */
const sendHeaders = ({ burn, expiresIn, deduplicate = true, pushSkip = null }) => ({
  ...burnHeaders(burn),
  ...(expiresIn ? { "Expires-In": expiresIn } : {}),
  ...(deduplicate ? {} : { "No-Dedup": "1" }),
  ...(pushSkip ? { "Push-Skip": pushSkip } : {}),
});
const versionOf = (item) => item.updatedAt ?? item.createdAt;

/*
 * A mode hides how items are stored. Loading a burn-after-reading item's
 * content deletes it on the server.
 *
 * Three exist: plainMode and sealedMode here, and a read-only one in
 * src/web/app/sources/shared.ts.
 *
 * @typedef {object} Mode
 * @property {string} basePath  The namespace's address, for its routes.
 * @property {string} title     Shown as the page's heading.
 * @property {boolean} encrypted
 * @property {string} shareUrl  The link that opens this page elsewhere.
 * @property {string} pushKey   Which namespace a notification follows.
 * @property {(item: object) => Promise<object>} describe  Title, kind and size, decrypted if needed.
 * @property {(item: object) => Promise<string>} loadText
 * @property {(item: object) => Promise<Blob>} loadBlob
 * @property {(item: object) => Promise<object>} [streamOf]  Encrypted media, played in parts.
 * @property {(item: object) => string} [mediaUrl]          Where a plain medium plays from.
 * @property {(item: object) => string | null} [downloadUrl]
 * @property {(maxFileBytes: number) => number} [fileLimit]
 * @property {Function} [sendText]  Writing; absent from read-only modes.
 * @property {Function} [sendFile]
 * @property {Function} [editText]
 * @property {Function} [editFile]
 * @property {Function} [rename]
 * @property {Function} [shareKey]
 * @property {Function} [createView]
 * @property {string} [writeKey]
 */
/** @returns {Mode} */
export const plainMode = (namespace, writeHeaders) => {
  const basePath = `${SITE}/${encodeURIComponent(namespace)}`;
  const rename = (item, name) =>
    siteRequest(`${basePath}/${encodeURIComponent(item.id)}/n`, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8", ...writeHeaders() },
      body: name,
    });
  return {
    basePath,
    pushKey: `plain:${namespace}`,
    title: `/${namespace}`,
    encrypted: false,
    fileLimit: (maxFileBytes) => maxFileBytes,
    shareUrl: `${window.location.origin}${basePath}`,
    createView: async () => {
      const { items, views } = await (await siteRequest(`${basePath}/views`)).json();
      const created = await (
        await siteRequest(`${basePath}/views`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            viewId: newViewId(),
            previousToken: views.find((view) => view.active)?.token ?? null,
            entries: items.map((item) => ({ id: item.id })),
          }),
        })
      ).json();
      return `${window.location.origin}${created.url}`;
    },
    describe: async (item) => describePlain(item),
    loadText: async (item) =>
      item.text ?? (await siteRequest(`${basePath}/${item.id}`, { cache: "no-cache" })).text(),
    loadBlob: async (item) =>
      (await siteRequest(`${basePath}/${item.id}`, { cache: "no-cache" })).blob(),
    downloadUrl: (item) => `${basePath}/${item.id}/d`,
    shareKey: async () => null,
    sendText: (text, settings) =>
      siteRequest(`${basePath}/new`, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          ...(!settings.burn && settings.name
            ? { "X-Text-Name": encodeURIComponent(settings.name) }
            : {}),
          ...sendHeaders(settings),
          ...writeHeaders(),
        },
        body: text,
      }),
    sendFile: (file, settings) =>
      siteRequest(`${basePath}/new`, {
        method: "POST",
        // So a picked .txt file never turns into a text item.
        headers: {
          "Content-Type": "application/octet-stream",
          "X-Filename": encodeURIComponent(file.name),
          ...(settings.thumbhash ? { "X-Thumbhash": settings.thumbhash } : {}),
          ...sendHeaders(settings),
          ...writeHeaders(),
        },
        body: file,
      }),
    editText: async (item, text, { title }) => {
      const response = await siteRequest(`${basePath}/${encodeURIComponent(item.id)}/e`, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "If-Match": JSON.stringify(versionOf(item)),
          ...writeHeaders(),
        },
        body: text,
      });
      const edited = await response.json();
      return title === null ? edited : (await rename(edited, title)).json();
    },
    editFile: async (item, file) =>
      (
        await siteRequest(`${basePath}/${encodeURIComponent(item.id)}/e`, {
          method: "POST",
          headers: {
            "Content-Type": "application/octet-stream",
            "X-Filename": encodeURIComponent(file.name),
            "If-Match": JSON.stringify(versionOf(item)),
            ...writeHeaders(),
          },
          body: file,
        })
      ).json(),
    rename,
  };
};

/** @returns {Promise<Mode>} */
export const sealedMode = async (
  { secretName, readToken },
  writeHeaders,
  // Claude's page reaches the site through its connector instead (src/web/app/sources/claude.ts).
  { request, origin, site } = { request: siteRequest, origin: window.location.origin, site: SITE },
) => {
  const space = readToken ? await openReadOnlySpace(readToken) : await openSealedSpace(secretName);
  const basePath = `${site}/e/${space.id}`;
  const readOnlyUrl = `${origin}${site}/e#/${space.readToken}`;
  /** Keyed on the header, which a rename changes. */
  const openedItems = new Map();
  const openItem = (item) => {
    if (!openedItems.has(item.metadata)) {
      openedItems.set(
        item.metadata,
        space.openItem(item.metadata, item.size).catch(() => null),
      );
    }
    return openedItems.get(item.metadata);
  };
  const loadBytes = async (item) => {
    const opened = await openItem(item);
    if (!opened) throw new Error("This item could not be decrypted.");
    const response = await request(`${basePath}/${item.id}`, { cache: "no-cache" });
    return opened.open(await response.arrayBuffer());
  };
  const send = async (bytes, metadata, settings) => {
    const viewStatus = await (
      await request(`${basePath}/views`, { headers: writeHeaders() })
    ).json();
    const active = viewStatus.views.find((view) => view.active);
    const { header, body, keyText } = await space.sealItem(bytes, metadata);
    return request(`${basePath}/new`, {
      method: "POST",
      headers: {
        "Content-Type": "application/octet-stream",
        "X-Sealed-Metadata": header,
        ...(active
          ? {
              "View-Token": active.token,
              "View-Envelope": await space.sealViewEntry(active.viewId, keyText),
            }
          : {}),
        ...sendHeaders(settings),
        ...writeHeaders(),
      },
      body,
    });
  };

  const replace = async (item, replacement) =>
    (
      await request(`${basePath}/${encodeURIComponent(item.id)}/e`, {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "If-Match": JSON.stringify(versionOf(item)),
          "X-Sealed-Metadata": replacement.header,
          ...writeHeaders(),
        },
        body: replacement.body,
      })
    ).json();

  return {
    basePath,
    pushKey: `sealed:${space.id}`,
    title: readToken ? "Encrypted namespace" : `/e#${secretName}`,
    encrypted: true,
    // The limit counts the sealed body: a tag for every 64 KiB.
    fileLimit: (maxFileBytes) => contentSize(maxFileBytes),
    shareUrl: readToken ? readOnlyUrl : `${origin}${site}/e#${encodeURIComponent(secretName)}`,
    writeKey: space.writeKey,
    readOnlyUrl,
    createView: async () => {
      const { items, views } = await (
        await request(`${basePath}/views`, { headers: writeHeaders() })
      ).json();
      const viewId = newViewId();
      const entries = await Promise.all(
        items.map(async (item) => {
          const opened = await openItem(item);
          if (!opened) throw new Error("An item could not be decrypted for this view.");
          return { id: item.id, envelope: await space.sealViewEntry(viewId, opened.keyText) };
        }),
      );
      const created = await (
        await request(`${basePath}/views`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...writeHeaders() },
          body: JSON.stringify({
            viewId,
            previousToken: views.find((view) => view.active)?.token ?? null,
            entries,
          }),
        })
      ).json();
      return `${origin}${created.url}#${await space.viewKey(viewId)}`;
    },
    describe: async (item) => {
      const opened = await openItem(item);
      if (!opened) return { kind: "unreadable", title: "(could not decrypt)", size: item.size };
      return describeOpened(opened.metadata);
    },
    loadText: async (item) => new TextDecoder().decode(await loadBytes(item)),
    loadBlob: async (item) => {
      const { metadata } = await openItem(item);
      return new Blob([await loadBytes(item)], {
        type: metadata.mime || "application/octet-stream",
      });
    },
    downloadUrl: null,
    streamOf: async (item) => {
      const opened = await openItem(item);
      if (!opened) throw new Error("This item could not be decrypted.");
      return sealedStream({
        url: `${origin}${basePath}/${encodeURIComponent(item.id)}`,
        key: await opened.bodyKey(),
        item,
        details: opened.metadata,
      });
    },
    /** For the part of a share link the server never sees. */
    shareKey: async (item) => (await openItem(item))?.keyText ?? null,
    sendText: (text, settings) => {
      const bytes = new TextEncoder().encode(text);
      const title = settings.burn || settings.reads ? "" : (settings.name ?? defaultTextName(text));
      return send(bytes, { kind: "text", title, size: bytes.byteLength }, settings);
    },
    sendFile: async (file, settings) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      // The same rules as the server's: images by their bytes.
      const metadata = fileMetadata(bytes, file.name);
      const { thumbhash } = settings;
      const isImage = metadata.mime.startsWith("image/");
      return send(bytes, isImage && thumbhash ? { ...metadata, thumbhash } : metadata, settings);
    },
    editText: async (item, text, { original, title }) => {
      const opened = await openItem(item);
      if (!opened) throw new Error("This item could not be decrypted.");
      if (opened.metadata.kind !== "text") throw new Error("Only texts can be edited.");
      const bytes = new TextEncoder().encode(text);
      const changedTitle =
        (title === "" ? defaultTextName(text) : title) ??
        (opened.metadata.title === defaultTextName(original)
          ? defaultTextName(text)
          : opened.metadata.title);
      return replace(item, await opened.withContents(bytes, { title: changedTitle }));
    },
    editFile: async (item, file) => {
      const opened = await openItem(item);
      if (!opened) throw new Error("This item could not be decrypted.");
      if (opened.metadata.mime !== BUNDLE_MIME) throw new Error("Only bundles take new files.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { filename } = fileMetadata(bytes, file.name);
      return replace(item, await opened.withContents(bytes, { title: filename, filename }));
    },
    /** Sealed again with the item's own key. */
    rename: async (item, name) => {
      const opened = await openItem(item);
      if (!opened) throw new Error("This item could not be decrypted.");
      const isText = opened.metadata.kind === "text";
      let changes = { title: name, ...(isText ? {} : { filename: name }) };
      if (isText && !name) {
        changes = {
          title: limitedItem(item)
            ? ""
            : defaultTextName(new TextDecoder().decode(await loadBytes(item))),
        };
      } else if (!name) {
        throw new Error("A file needs a name.");
      }
      return request(`${basePath}/${encodeURIComponent(item.id)}/n`, {
        method: "POST",
        headers: {
          "X-Sealed-Metadata": await opened.withMetadata(changes),
          "If-Match": JSON.stringify(versionOf(item)),
          ...writeHeaders(),
        },
      });
    },
  };
};
