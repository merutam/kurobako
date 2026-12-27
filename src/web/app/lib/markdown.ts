// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Markdown, line by line, as HTML: in a tile, in an item's sheet, and under the hand of who writes
// it (markdown-editor.ts). From yami (its social/markdown/inline.ts), without the marks of its own.

const escaped = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c,
  );

/** A longer line stays as it was written: looking for marks in it would hold up the page. */
const MAX_LINE = 4_000;

export const isMarkdown = (extension: string) => /^(md|markdown)$/i.test(extension);

/** An address in a text, without the punctuation after it. Parentheses count when both are there. */
export const ADDRESS =
  // biome-ignore lint/suspicious/noControlCharactersInRegex: the placeholders of inlineHtml.
  /https?:\/\/(?:[^\s<>()\u0001]|\([^\s<>()\u0001]*\))*(?:[^\s<>().,;:!?'"*\]\u0001]|\([^\s<>()\u0001]*\))/g;

const inlineHtml = (source: string, links: boolean): string => {
  const kept: string[] = [];
  // Placeholders hold what is already HTML, so the passes below leave it alone.
  const keep = (html: string) => `\u0001${kept.push(html) - 1}\u0002`;
  const link = (address: string, inside: string) =>
    keep(
      links
        ? `<a class="md-link" target="_blank" rel="noopener noreferrer" href="${escaped(address)}">${inside}</a>`
        : `<span class="md-link" data-href="${escaped(address)}">${inside}</span>`,
    );
  const marked = source
    // biome-ignore lint/suspicious/noControlCharactersInRegex: the placeholders' own.
    .replace(/[\u0001\u0002]/g, "")
    .replace(/`([^`\n]+)`/g, (_, code: string) => keep(`<code>${escaped(code)}</code>`))
    .replace(/\\([\\`*_{}[\]()#+\-.!|~^>])/g, (_, mark: string) => keep(escaped(mark)))
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, text: string, address: string) =>
      link(address, escaped(text)),
    )
    .replace(ADDRESS, (address) =>
      link(address, escaped(address.replace(/^https?:\/\/(www\.)?/, ""))),
    );
  return (
    escaped(marked)
      .replace(/\*\*(?=\S)(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|[^*\w])\*(?=[^\s*])([^*\n]+?)\*(?![\w*])/g, "$1<em>$2</em>")
      .replace(/(^|[^\w])_(?=\S)([^_\n]+?)_(?!\w)/g, "$1<em>$2</em>")
      .replace(/~~(?=\S)(.+?)~~/g, "<s>$1</s>")
      // biome-ignore lint/suspicious/noControlCharactersInRegex: the placeholders' own.
      .replace(/\u0001(\d+)\u0002/g, (_, index: string) => kept[Number(index)] ?? "")
  );
};

const checkbox = (on: boolean) =>
  `<span class="md-check${on ? " on" : ""}" role="img" aria-label="${on ? "Done" : "Not done"}">${on ? '<svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9"/></svg>' : ""}</span>`;

const RULER = /^[\s|:-]*-[\s|:-]*$/;
const TASK = /^[-*+]\s+\[([ xX])\]\s+/;

/** What each line is, as the classes it gets (components/markdown.module.css). */
export const kindsOf = (lines: readonly string[]) => {
  const kinds: string[] = [];
  let fenced = false;
  for (const [at, line] of lines.entries()) {
    const fence = line.startsWith("```");
    if (fence) fenced = !fenced;
    const heading = /^(#{1,6})\s/.exec(line)?.[1];
    if (fence) kinds.push("fence");
    else if (fenced) kinds.push("code");
    else if (
      line.includes("|") &&
      (kinds[at - 1] === "table" ||
        (lines[at + 1]?.includes("|") && RULER.test(lines[at + 1] ?? "")))
    )
      kinds.push("table");
    else if (heading) kinds.push(`heading h${heading.length}`);
    else if (line.startsWith(">")) kinds.push("quote");
    else if (TASK.test(line)) kinds.push("task");
    else if (/^\s*[-*+]\s/.test(line)) kinds.push("item");
    else kinds.push("");
  }
  return kinds;
};

/** One line without its marks. `links`: false where something else answers a tap. */
export const lineHtml = (line: string, kind: string, links = true): string => {
  if (!line) return "<br>";
  if (["fence", "code", "table"].includes(kind) || line.length > MAX_LINE) return escaped(line);
  const task = kind === "task" ? TASK.exec(line) : null;
  if (task) return checkbox(task[1] !== " ") + inlineHtml(line.slice(task[0].length), links);
  let text = line;
  if (kind.startsWith("heading")) text = line.replace(/^#{1,6}\s+/, "");
  else if (kind === "quote") text = line.replace(/^>\s?/, "");
  else if (kind === "item") text = line.replace(/^(\s*)[-*+]\s+/, "$1");
  return inlineHtml(text, links) || "<br>";
};

/** A whole text, or its beginning. */
export const markdownHtml = (text: string, links: boolean) => {
  const lines = text.replace(/\r/g, "").split("\n");
  const kinds = kindsOf(lines);
  return lines
    .map((line, at) => {
      const kind = kinds[at] ?? "";
      // Only who writes needs to see where a block of code begins and ends.
      if (kind === "fence") return "";
      return `<span class="md-line ${kind}">${lineHtml(line, kind, links)}</span>`;
    })
    .join("");
};
