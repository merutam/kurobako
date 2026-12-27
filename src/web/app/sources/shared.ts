// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What a link opens for reading only: a view of a box (/.v/<token>) or one item (/.i/<token>). Of an
// encrypted box, the key is the part after the #, which the server never sees.
import { openSharedItem, openViewEntry } from "../../../sdk/k.mjs";
import { request } from "../../client/lib/common.js";
import {
  copyImage,
  describeOpened,
  describePlain,
  sealedStream,
  streamAddress,
} from "../../client/lib/items.js";
import { cloneInto } from "../lib/clone";
import { limitsOf, type SiteConfig } from "../lib/site-config";
import { type Mode, modeSource, type Raw } from "./mode-source";
import { watchPolling } from "./polling";
import { save } from "./site";
import { Problem, type Source } from "./source";

const LOOK_MS = 60_000;

/** An entry of an encrypted box's view: its item's key, under the view's. */
type Entry = Raw & { viewId?: string; envelope?: string };
type Opened = {
  metadata: Awaited<ReturnType<Mode["describe"]>>;
  open(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>>;
  bodyKey(): Promise<unknown>;
};

const cannot = async (): Promise<never> => {
  throw new Problem("This link is for reading only.", false);
};

const sharedMode = ({ path, one, sealed }: { path: string; one: boolean; sealed: boolean }) => {
  const key = decodeURIComponent(window.location.hash.slice(1));
  const keyOf = async ({ viewId, envelope }: Entry): Promise<string> => {
    if (!key) throw new Problem("Incomplete link: the part after # is missing.", false);
    return one ? key : openViewEntry(viewId, key, envelope);
  };
  /** Once for each version of an item. */
  const known = new Map<string, Promise<Opened>>();
  const openedOf = (raw: Entry) => {
    const version = `${raw.envelope} ${raw.metadata}`;
    const found = known.get(version);
    if (found) return found;
    const opening = keyOf(raw).then(
      (key) => openSharedItem(key, raw.metadata, raw.size) as Promise<unknown> as Promise<Opened>,
    );
    known.set(version, opening);
    return opening;
  };
  const addressOf = (id: string) => (one ? path : `${path}/${encodeURIComponent(id)}`);
  const contentsOf = (id: string) => `${addressOf(id)}/c`;
  const bytesOf = async (raw: Raw) => {
    const response = await request(contentsOf(raw.id), { cache: "no-store" });
    const bytes = new Uint8Array(await response.arrayBuffer());
    return raw.kind === "sealed" ? (await openedOf(raw)).open(bytes) : bytes;
  };
  const mode: Mode = {
    basePath: path,
    title: "",
    encrypted: sealed,
    shareUrl: window.location.href,
    readOnlyUrl: window.location.href,
    pushKey: "",
    writeKey: null,
    shared: true,
    addressOf,
    contentsOf,
    fileLimit: (bytes) => bytes,
    describe: async (raw) =>
      raw.kind === "sealed" ? describeOpened((await openedOf(raw)).metadata) : describePlain(raw),
    loadText: async (raw) => raw.text ?? new TextDecoder().decode(await bytesOf(raw)),
    loadBlob: async (raw) => {
      const { mime } = await mode.describe(raw);
      return new Blob([await bytesOf(raw)], { type: mime || "application/octet-stream" });
    },
    streamOf: async (raw) => {
      const { bodyKey, metadata } = await openedOf(raw);
      const url = `${window.location.origin}${contentsOf(raw.id)}`;
      return sealedStream({ url, key: await bodyKey(), item: raw, details: metadata });
    },
    shareKey: async (raw) => (raw.kind === "sealed" ? keyOf(raw) : null),
    sendText: cannot,
    sendFile: cannot,
    editText: cannot,
    rename: cannot,
    createView: cannot,
    listViews: cannot,
  };
  return mode;
};

export const sharedSource = ({
  path,
  one = false,
  items,
  config,
}: {
  path: string;
  /** Whether it is one item, not a view. */
  one?: boolean;
  /** Those that came with the page. */
  items: Raw[];
  config: SiteConfig;
}): Promise<Source> => {
  const sealed = items.some(({ kind }) => kind === "sealed");
  const mode = sharedMode({ path, one, sealed });
  return modeSource({
    mode,
    request,
    watch: one
      ? (onItems) => {
          // It is there, or gone: there is nothing to follow.
          onItems(items, null);
          return () => {};
        }
      : watchPolling({ request, path, every: LOOK_MS, embedded: items }),
    limits: limitsOf(config),
    origin: window.location.origin,
    play: streamAddress,
    // An encrypted one opens with its key, which takes a moment and may fail.
    embedded: sealed ? undefined : items,
    abilities: (rawOf) => ({
      near: true,
      opens: true,
      copyImage: async (item) => copyImage(await mode.loadBlob(rawOf(item))),
      ...(sealed ? { save: (item) => save(mode, rawOf(item), item.filename) } : {}),
      ...(one
        ? {}
        : { shares: true, clone: (box, limited, told) => cloneInto(box, mode, limited, told) }),
    }),
  });
};
