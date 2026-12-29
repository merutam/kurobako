// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A queue as Markdown, for whoever reads it as a text: a section for each item, with the texts whole
// and links to the rest. k.mjs makes the same of an encrypted one (entryMarkdown).
import { nameOf, readLimitedItem, type StoredItem } from "../domain/model";
import { formatBytes } from "../web/client/shared/format.js";

/** Of what is encrypted there is only ciphertext to show: whoever has the key makes it (k.mjs). */
export const SEALED_MARKDOWN =
  "Encrypted items have no Markdown here: node k.mjs makes it, with the key.";

/** An item as the server lists it, its ID being what its address ends in. */
type Listed = Pick<StoredItem, "createdAt" | "size"> & {
  id?: string;
  kind: string;
  expiresAt?: string | null;
  updatedAt?: string;
  name?: string;
  filename?: string;
  mime?: string;
  text?: string;
  preview?: string;
  burn?: boolean;
  readsLeft?: number;
};

/** On one line, with nothing that would mean something else there. */
const plain = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\\`*_[\]<>#|]/g, "\\$&");

/** Longer than any fence the text has, so that nothing in it ends its own. */
const fenced = (text: string, name: string) => {
  const longest = Math.max(2, ...[...text.matchAll(/`+/g)].map(([run]) => run.length));
  const fence = "`".repeat(longest + 1);
  const language = /\.([a-z0-9]{1,10})$/i.exec(name)?.[1]?.toLowerCase() ?? "";
  return `${fence}${language}\n${text.replace(/\n$/, "")}\n${fence}`;
};

const section = (item: Listed, position: number, url: string) => {
  const named = nameOf(item as StoredItem) ?? "";
  const limited = readLimitedItem(item as StoredItem);
  const facts = [
    item.mime && item.kind !== "text" ? item.mime : item.kind,
    formatBytes(item.size),
    `sent ${item.createdAt}`,
    item.updatedAt && `changed ${item.updatedAt}`,
    item.expiresAt && `expires ${item.expiresAt}`,
  ];
  const contents = () => {
    if (limited) {
      const times = item.readsLeft ?? 1;
      return `Opens ${times === 1 ? "once" : `${times} times`}, then it is deleted. Reading ${url}/c spends one.`;
    }
    if (item.kind === "image") return `![${plain(named)}](${url}/c)`;
    if (item.kind !== "text") return `[Download](${url}/d)`;
    if (item.text !== undefined) return fenced(item.text, named);
    return `${fenced(item.preview ?? "", named)}\n\nOnly its start. [All of it](${url}/c)`;
  };
  const title = limited || !named ? (item.kind === "text" ? "Text" : "File") : plain(named);
  return `## ${position}. ${title}\n\n${facts.filter(Boolean).join(" · ")} · [address](${url})\n\n${contents()}\n`;
};

export const itemsMarkdown = (
  title: string,
  items: readonly Listed[],
  /** Of an item, by its ID. */
  urlOf: (id: string) => string,
) =>
  [
    `# ${title}\n`,
    items.length
      ? `${items.length === 1 ? "1 item." : `${items.length} items, newest first.`}\n`
      : "Nothing is here.\n",
    ...items.map((item, index) => section(item, index + 1, urlOf(item.id ?? ""))),
  ].join("\n");
