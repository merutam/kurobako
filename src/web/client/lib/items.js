// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { BUNDLE_MIME } from "../../../protocol/bundle.js";
import { textDownloadName } from "../../../sdk/k.mjs";
import { h } from "../shared/dom.js";
import { describePlain, limitedItem } from "../shared/item.js";
import { isShownImage, objectAddress } from "./addresses.js";
import { asPng, HIDDEN_TITLE, SITE } from "./common.js";

export { describePlain, limitedItem };

export const describeOpened = (metadata) => ({
  ...metadata,
  title: metadata.title || HIDDEN_TITLE,
  // The type is the sender's word: only what the server would show as an image is one.
  isImage: isShownImage(metadata.mime),
  isVideo: metadata.mime?.startsWith("video/") ?? false,
  isAudio: metadata.mime?.startsWith("audio/") ?? false,
  isBundle: metadata.mime === BUNDLE_MIME,
});

export const canCopyImages = () =>
  Boolean(navigator.clipboard?.write) && typeof ClipboardItem !== "undefined";

/** PNG: the one type every browser takes. */
export const copyImage = async (blob) => {
  if (!canCopyImages()) throw new Error("This browser can't copy images. Use Save.");
  const png = await asPng(blob);
  await navigator.clipboard.write([new ClipboardItem({ [png.type]: png })]);
};

export const downloadBlob = (blob, filename) => {
  const url = objectAddress(blob);
  h("a", { href: url, download: filename || "file" }).click();
  // Long enough for the browser to have started saving it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

/*
 * Through the Service Worker, encrypted contents play and download as they
 * arrive. Without one (some private windows, no HTTPS), pages open them whole.
 */
const streams = new Map();
let streaming = null;

const startStreaming = () => {
  if (streaming) return streaming;
  const workers = globalThis.navigator?.serviceWorker;
  if (!workers) {
    streaming = Promise.resolve(false);
    return streaming;
  }
  // A restarted worker has lost its keys.
  workers.addEventListener("message", (event) => {
    if (event.data?.type === "stream-needed") {
      event.ports[0]?.postMessage({ stream: streams.get(event.data.token) ?? null });
    }
  });
  // The keys go with the page; one that comes back is asked for them again.
  window.addEventListener("pagehide", () => {
    for (const token of streams.keys()) workers.controller?.postMessage({ type: "forget", token });
  });
  streaming = (async () => {
    try {
      await workers.register(`${SITE}/sw.js`, { scope: `${SITE}/` });
      await workers.ready;
      // The first time, the worker takes this page over as it activates.
      if (!workers.controller) {
        await new Promise((resolve) => {
          workers.addEventListener("controllerchange", resolve, { once: true });
          setTimeout(resolve, 3000);
        });
      }
      return Boolean(workers.controller);
    } catch {
      return false;
    }
  })();
  return streaming;
};

/**
 * What the Service Worker needs to play or save an encrypted item in parts:
 * where its ciphertext is, its body key, and what it is once decrypted
 * (`details`: kind, size, mime, title, filename).
 */
export const sealedStream = ({ url, key, item, details }) => ({
  url,
  key,
  sealedSize: item.size,
  size: details.size,
  mime: details.mime || "application/octet-stream",
  filename:
    details.kind === "text" ? textDownloadName(details.title, item.id) : details.filename || "file",
});

/** Null without a worker. */
export const streamAddress = async (stream) => {
  if (!(await startStreaming())) return null;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  streams.set(token, stream);
  const channel = new MessageChannel();
  const accepted = new Promise((resolve) => {
    channel.port1.onmessage = () => resolve(true);
    setTimeout(() => resolve(false), 2000);
  });
  navigator.serviceWorker.controller?.postMessage({ type: "stream", token, stream }, [
    channel.port2,
  ]);
  return (await accepted) ? `${SITE}/k/stream/${token}` : null;
};
