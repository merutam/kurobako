// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/** An item as the server lists it. */
export type Item = {
  id: string;
  kind: string;
  createdAt: string;
  updatedAt?: string;
  expiresAt?: string | null;
  size: number;
  mime?: string;
  /** A text, when it is short enough to be listed whole. */
  text?: string;
  /** The start of a longer one. */
  preview?: string;
  /** A text's, if it was given one: its extension says how to color it. */
  name?: string;
  filename?: string;
  /** An image's, if it was sent with one (lib/thumbhash.ts). */
  thumbhash?: string;
  burn?: boolean;
  readsLeft?: number;
  /** Its own address on the server. */
  url: string;
};
export type Limits = { items: number; textBytes: number; fileBytes: number; ttlSeconds: number };
export type Listing = {
  items: Item[];
  /** The box's own address. */
  url: string;
  /** null from a server that only lists items and takes plain texts. */
  limits: Limits | null;
  /** Its log as a page, its items for a program and as one file. An encrypted one has no Markdown. */
  links: { log: string; json: string; markdown: string | null; backup: string };
  /** Of a view, its own link. A box needs one made. */
  viewUrl?: string;
  /** Opened by that link. */
  readOnly?: boolean;
  /** A view of a box, not the box: no log, no backup. */
  shared?: boolean;
  /** Said beside its name: "2 connected", "offline". */
  status?: string | null;
};
/** An item's contents: its whole text, or an address the page can show. */
export type Contents = {
  text?: string;
  image?: string;
  video?: string;
  audio?: string;
  /** Read once and gone from the server: what cannot be shown is offered to save. */
  file?: { name: string; blob: Blob };
  /** Said when there is nothing to show. */
  note?: string;
};
/** Either or both. */
export type Change = { text?: string; name?: string };
/** A link to a box for reading only. New items join the active one; the others are frozen. */
export type SharedView = {
  url: string;
  createdAt: string;
  active: boolean;
  /** How many it still shows. */
  items: number;
};
export type Visitor = {
  ip: string;
  place: string;
  device: string;
  lastSeenAt: string;
  hits: number;
};
export type SendOptions = {
  /** Deleted once opened. */
  burn: boolean;
  /** null: when the server says. */
  expiresInSeconds: number | null;
};

/** Something the person can be told, and what they can do about it. */
export class Problem extends Error {
  constructor(
    message: string,
    /** Whether trying again may help; false once the items may no longer be shown. */
    readonly passing: boolean,
  ) {
    super(message);
  }
}

/**
 * Where the items are. The app knows only this: an MCP connector is one, the
 * site's own API can be another. Everything here rejects with a Problem.
 */
export interface Source {
  list(box: string): Promise<Listing>;
  /** What came with the page, to be drawn at once. */
  first?: Listing;
  /** Calls back with the items now and as they change, until the returned function is called. */
  watch(box: string, onList: (list: Listing) => void, onProblem: (p: Problem) => void): () => void;
  sendText(box: string, text: string, name: string | null, options: SendOptions): Promise<Item>;
  sendFile(box: string, file: File, options: SendOptions): Promise<Item>;
  /** On the item as it was seen: refused if someone changed it since. */
  edit(box: string, item: Item, change: Change): Promise<Item>;
  /** Spends a read of an item that opens a limited number of times (only where `opens`). */
  read(box: string, item: Item): Promise<Contents>;
  remove(box: string, id: string): Promise<void>;
  /** A link to one item, or to the whole box for reading only. */
  shareItem(box: string, id: string): Promise<string>;
  shareBox(box: string): Promise<string>;
  /** The links shareBox made, the newest first. */
  views(box: string): Promise<SharedView[]>;
  visitors(box: string): Promise<Visitor[]>;
  abilities(box: string): Abilities;
}

export type Cloned = { copied: number; skipped: number };

/** What one place can do and another cannot. */
export type Abilities = {
  /** Contents are a moment away: a tap may wait for them, and photos go and show at any size. */
  near: boolean;
  /** Items open in the page, not at their own address: it is encrypted, or this is the site. */
  opens: boolean;
  /** Puts an item in the device's downloads, when its address alone would not. */
  save?: (item: Item) => Promise<void>;
  copyImage?: (item: Item) => Promise<void>;
  /** Takes a backup's items in; says what came of it. */
  restore?: (file: File) => Promise<string>;
  /** Gives links to single items, even where nothing can be written. */
  shares?: boolean;
  /** Copies what is here to a new box. */
  clone?: (box: string, limited: boolean, onProgress: (done: Cloned) => void) => Promise<Cloned>;
  /** Notifications of new items on this device. */
  follow?: { on(): Promise<boolean>; set(on: boolean): Promise<void> };
};
