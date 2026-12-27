// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { deviceOf, locationOf } from "../../../domain/visits";
// A box over one of the site's own modes (lib/modes.js): how its items are stored,
// encrypted or not, is the mode's; how requests travel is the transport's.
import { imageAddress, objectAddress, SVG_TYPE } from "../../client/lib/addresses.js";
import { limitedItem } from "../../client/shared/item.js";
import { looksOf } from "../lib/thumbhash";
import {
  type Abilities,
  type Contents,
  type Item,
  type Limits,
  type Listing,
  Problem,
  type SendOptions,
  type SharedView,
  type Source,
  type Visitor,
} from "./source";

/** An item as the server stores it: an encrypted one says nothing of itself. */
export type Raw = Omit<Item, "url"> & { metadata?: string };
type Info = {
  kind: "text" | "file" | "unreadable";
  title: string;
  filename?: string;
  mime?: string;
  size?: number;
  isImage?: boolean;
  thumbhash?: string;
};
type Settings = {
  burn: boolean;
  expiresIn: string | null;
  name?: string;
  /** An image's (lib/thumbhash.ts). */
  thumbhash?: string;
  pushSkip: string | null;
  /** false: kept even if the same contents are there. */
  deduplicate?: boolean;
};
/** What this app uses of modes.js's Mode. */
export type Mode = {
  basePath: string;
  title: string;
  encrypted: boolean;
  shareUrl: string;
  pushKey: string;
  readOnlyUrl?: string;
  writeKey?: string | null;
  /** Where an item and its contents are, when not at its ID under the box. */
  addressOf?(id: string): string;
  contentsOf?(id: string): string;
  /** A link to a view or to one item: for reading only, with no log or backup. */
  shared?: boolean;
  fileLimit(bytes: number): number;
  describe(item: Raw): Promise<Info>;
  loadText(item: Raw): Promise<string>;
  loadBlob(item: Raw): Promise<Blob>;
  streamOf?(item: Raw): Promise<object>;
  sendText(text: string, settings: Settings): Promise<Response>;
  sendFile(file: File, settings: Settings): Promise<Response>;
  editText(
    item: Raw,
    text: string,
    options: { original: string; title: string | null },
  ): Promise<Raw>;
  rename(item: Raw, name: string): Promise<Response>;
  shareKey(item: Raw): Promise<string | null>;
  createView(): Promise<string>;
  listViews(): Promise<SharedView[]>;
};
export type Watch = (
  onItems: (items: Raw[], status: string | null) => void,
  onProblem: (problem: Problem) => void,
) => () => void;

/** Encrypted texts up to this size are opened with the list, so that a tap copies them. */
const MAX_LISTED_TEXT_BYTES = 32_000;
const MAX_WAITS = 3;

const problemOf = (error: unknown) =>
  error instanceof Problem ? error : new Problem((error as Error).message, true);
const versionOf = ({ id, updatedAt, createdAt }: Item | Raw) => `${id} ${updatedAt ?? createdAt}`;

/** Many files at once may reach the send limit: waits as long as the server asks, then goes on. */
export const patiently = async (send: () => Promise<Response>) => {
  for (let waits = 0; ; waits += 1) {
    try {
      return await send();
    } catch (error) {
      const { status, retryAfter } = error as { status?: number; retryAfter?: number };
      if (status !== 429 || !retryAfter || waits >= MAX_WAITS) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryAfter * 1000));
    }
  }
};

export const modeSource = async ({
  mode,
  request,
  watch,
  limits,
  origin,
  logHash = "",
  pushSkip = () => null,
  abilities,
  play,
  embedded,
}: {
  mode: Mode;
  /** Rejects unless the answer is a success. */
  request: (url: string, options?: RequestInit) => Promise<Response>;
  watch: Watch;
  limits: Limits;
  /** Before the mode's own paths. */
  origin: string;
  /** For the log's way back to an encrypted box. */
  logHash?: string;
  /** This device, so that it is not notified of its own sends. */
  pushSkip?: () => string | null;
  abilities: (rawOf: (item: Item) => Raw) => Abilities;
  /** An address that shows an encrypted medium as it arrives, where there is one. */
  play?: (stream: object) => Promise<string | null>;
  /** Those that came with the page. */
  embedded?: Raw[];
}): Promise<Source> => {
  const base = `${origin}${mode.basePath}`;
  const readOnly = mode.writeKey !== undefined && !mode.writeKey;
  const writeHeaders: Record<string, string> = mode.writeKey ? { "Write-Key": mode.writeKey } : {};
  /** As each was seen, so an edit is made on that version. */
  const raws = new Map<string, Raw>();
  const texts = new Map<string, Promise<string | null>>();
  /** Those of `texts` that are here. */
  const opened = new Map<string, string | null>();
  const rawOf = (item: Item) => {
    const raw = raws.get(versionOf(item));
    if (!raw) throw new Problem("This item is no longer in the box.", true);
    return raw;
  };
  const addressOf =
    mode.addressOf ?? ((id: string) => `${mode.basePath}/${encodeURIComponent(id)}`);
  const mediaOf = mode.contentsOf ?? ((id: string) => `${addressOf(id)}/c`);

  const listedText = (raw: Raw) => {
    const key = versionOf(raw);
    const known = texts.get(key);
    if (known) return known;
    const loading = mode.loadText(raw).catch(() => {
      texts.delete(key);
      return null;
    });
    texts.set(key, loading);
    void loading.then((text) => opened.set(key, text));
    return loading;
  };

  /** `waits`: for its text; otherwise it goes by its name until that is here. */
  const itemOf = async (raw: Raw, waits = true): Promise<Item> => {
    raws.set(versionOf(raw), raw);
    const url = `${origin}${addressOf(raw.id)}`;
    if (!mode.encrypted) return { ...raw, url };
    const { metadata: _, ...rest } = raw;
    if (limitedItem(raw)) return { ...rest, url };
    const info = await mode.describe(raw);
    const size = info.size ?? raw.size;
    if (info.kind === "text") {
      const coming = size <= MAX_LISTED_TEXT_BYTES ? listedText(raw) : null;
      const text = waits ? await coming : (opened.get(versionOf(raw)) ?? null);
      return {
        ...rest,
        url,
        kind: "text",
        size,
        name: info.title,
        ...(text === null ? { preview: info.title } : { text }),
      };
    }
    const kind = info.isImage ? "image" : "file";
    const filename = info.filename ?? info.title;
    const { mime, thumbhash } = info;
    return { ...rest, url, kind, size, mime, filename, ...(thumbhash ? { thumbhash } : {}) };
  };
  const listingOf = async (
    items: Raw[],
    status: string | null,
    waits = true,
  ): Promise<Listing> => ({
    items: await Promise.all(items.map((raw) => itemOf(raw, waits))),
    url: mode.shareUrl,
    limits: { ...limits, fileBytes: mode.fileLimit(limits.fileBytes) },
    links: {
      log: `${base}.log${logHash}`,
      json: `${base}.json`,
      markdown: mode.encrypted ? null : `${base}.md`,
      backup: `${base}.zip`,
    },
    viewUrl: mode.readOnlyUrl,
    readOnly,
    shared: mode.shared,
    status,
  });

  const settingsOf = ({ burn, expiresInSeconds }: SendOptions, name?: string | null): Settings => ({
    burn,
    expiresIn: expiresInSeconds ? String(expiresInSeconds) : null,
    pushSkip: pushSkip(),
    ...(name ? { name } : {}),
  });
  const sent = async (response: Response) => itemOf((await response.json()) as Raw);

  const contentsOf = async (item: Item): Promise<Contents> => {
    const raw = rawOf(item);
    const info = await mode.describe(raw);
    if (info.kind === "unreadable") return { note: "This item could not be decrypted." };
    if (info.kind === "text") return { text: await mode.loadText(raw) };
    const { mime = "" } = info;
    const shown = info.isImage ? "image" : /^(video|audio)\//.exec(mime)?.[1];
    const limited = limitedItem(raw);
    if (!shown && !limited) return {};
    if (!mode.encrypted && !limited) return { [shown as string]: mediaOf(item.id) };
    // An SVG goes whole, by an address with no origin (client/lib/addresses.js).
    if (shown && mime !== SVG_TYPE && !limited && mode.streamOf && play) {
      const address = await play(await mode.streamOf(raw));
      if (address) return { [shown]: address };
    }
    const blob = await mode.loadBlob(raw);
    if (shown === "image") return { image: await imageAddress(blob) };
    if (shown) return { [shown]: objectAddress(blob) };
    return { file: { name: info.filename || info.title || "file", blob } };
  };

  /** Every refusal, as something the person can be told. */
  const told =
    <A extends unknown[], T>(work: (...args: A) => Promise<T>) =>
    async (...args: A) => {
      try {
        return await work(...args);
      } catch (error) {
        throw problemOf(error);
      }
    };

  return {
    ...(embedded ? { first: await listingOf(embedded, null) } : {}),
    list: told(async () => {
      const response = await request(`${mode.basePath}.json`, { cache: "no-store" });
      return listingOf(await response.json(), null);
    }),
    watch(_box, onList, onProblem) {
      let latest = 0;
      let gone = false;
      const stop = watch((items, status) => {
        latest += 1;
        const mine = latest;
        // Opening encrypted items takes a while: an older list must not come after a newer one.
        const tell = async (): Promise<void> => {
          const missing = items.filter((raw) => !opened.has(versionOf(raw)));
          const listing = await listingOf(items, status, false);
          if (gone || mine !== latest) return;
          onList(listing);
          // The texts it began to load: each comes as it is here, and none holds up the others.
          const coming = missing.flatMap((raw) => texts.get(versionOf(raw)) ?? []);
          if (coming.length) await Promise.race(coming).then(tell);
        };
        tell().catch((error) => !gone && onProblem(problemOf(error)));
      }, onProblem);
      return () => {
        gone = true;
        stop();
      };
    },
    sendText: told(async (_box, text, name, options) =>
      sent(await patiently(() => mode.sendText(text, settingsOf(options, name)))),
    ),
    sendFile: told(async (_box, file, options) => {
      const settings = { ...settingsOf(options), ...(await looksOf(file, options)) };
      return sent(await patiently(() => mode.sendFile(file, settings)));
    }),
    edit: told(async (_box, item, { text, name }) => {
      let raw = rawOf(item);
      if (text === undefined) {
        if (name !== undefined) raw = await (await mode.rename(raw, name)).json();
      } else {
        const original = mode.encrypted ? await mode.loadText(raw) : "";
        raw = await mode.editText(raw, text, { original, title: name ?? null });
      }
      return itemOf(raw);
    }),
    read: told((_box, item) => contentsOf(item)),
    remove: told(async (_box, id) => {
      await request(addressOf(id), { method: "DELETE", headers: writeHeaders });
    }),
    shareItem: told(async (_box, id) => {
      const raw = [...raws.values()].findLast((known) => known.id === id) as Raw;
      const options = { method: "POST", headers: writeHeaders };
      const response = await request(`${addressOf(id)}/s`, options);
      // The server may not know the address this page was opened at.
      const { pathname } = new URL((await response.text()).trim());
      const key = await mode.shareKey(raw);
      return `${new URL(base).origin}${pathname}${key ? `#${key}` : ""}`;
    }),
    shareBox: told(() => mode.createView()),
    views: told(() => mode.listViews()),
    visitors: told(async () => {
      const entries = await (await request(`${mode.basePath}.log.json`)).json();
      return entries.map(
        (entry: Parameters<typeof locationOf>[0] & Visitor & { userAgent: string }) => ({
          ip: entry.ip,
          place: locationOf(entry),
          device: deviceOf(entry.userAgent),
          lastSeenAt: entry.lastSeenAt,
          hits: entry.hits,
        }),
      );
    }),
    abilities: () => ({ ...abilities(rawOf) }),
  };
};
