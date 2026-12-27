// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The documents are written once, in Markdown (documents/*.md): served as they are at their address
// with .md, and made HTML here, once, when the site is built or starts. Only what they use is known:
// titles, paragraphs, lists of one level, tables, fences, <details>, code, bold, italics and links.

const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const attribute = (text: string) => escaped(text).replaceAll('"', "&quot;");

const link = (label: string, href: string) =>
  /^https?:/.test(href)
    ? `<a class="external-link" href="${attribute(href)}" target="_blank" rel="noopener">${label}</a>`
    : `<a href="${attribute(href)}">${label}</a>`;

/** Code first, so that nothing in it means anything else. */
const INLINE =
  /(`+)([\s\S]+?)\1(?!`)|\\([\\`*_[\]|<>])|\*\*([\s\S]+?)\*\*|\*([^*\s][^*]*)\*|\[((?:`[^`]*`|[^\]`])+)\]\(([^)\s]+)\)|<(https?:[^>\s]+)>/g;

const inline = (text: string): string => {
  let html = "";
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, , code, plain, bold, italics, label, href, address] = match;
    html += escaped(text.slice(at, match.index));
    at = match.index + whole.length;
    if (code !== undefined) {
      // A code that starts or ends with ` has a space beside it.
      const inside = /^ .*` $|^ `.* $/s.test(code) ? code.slice(1, -1) : code;
      html += `<code>${escaped(inside)}</code>`;
    } else if (plain !== undefined) html += escaped(plain);
    else if (bold !== undefined) html += `<strong>${inline(bold)}</strong>`;
    else if (italics !== undefined) html += `<em>${inline(italics)}</em>`;
    else if (label !== undefined && href !== undefined) html += link(inline(label), href);
    else if (address !== undefined) html += link(escaped(address), address);
  }
  return html + escaped(text.slice(at));
};

/** Its cells: a | in one is written \|, in code too. */
const cellsOf = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => inline(cell.trim().replaceAll("\\|", "|")));

const table = (rows: string[]) => {
  const [head = "", , ...body] = rows;
  const titles = cellsOf(head);
  const row = (tag: string, cells: string[]) =>
    `<tr>${cells.map((cell) => `<${tag}>${cell}</${tag}>`).join("")}</tr>`;
  return (
    '<div class="table-scroll"><table class="data-table">' +
    `<thead>${row("th", titles)}</thead>` +
    `<tbody>${body.map((line) => row("td", cellsOf(line))).join("")}</tbody></table></div>`
  );
};

const ITEM = /^(?:-|\d+\.) +/;
const TITLE = /^(#{1,4}) +(.+)$/;
const FENCE = /^(`{3,})/;
const RAW = /^<\/?(?:details|summary)>/;
/** What ends a paragraph without a blank line before it. */
const starts = (line: string) =>
  !line.trim() || ITEM.test(line) || TITLE.test(line) || FENCE.test(line) || RAW.test(line);

export const markdownHtml = (source: string): string => {
  const lines = source.split("\n");
  const html: string[] = [];
  let at = 0;
  const next = () => lines[at] ?? "";
  /** Lines from here on, for as long as they are of the same block. */
  const take = (same: (line: string) => boolean) => {
    const taken: string[] = [];
    while (at < lines.length && same(next())) {
      taken.push(next());
      at += 1;
    }
    return taken;
  };
  while (at < lines.length) {
    const line = next();
    const title = TITLE.exec(line);
    const fence = FENCE.exec(line)?.[1];
    if (!line.trim()) at += 1;
    else if (fence) {
      at += 1;
      const code = take((inside) => !inside.startsWith(fence));
      at += 1;
      html.push(`<pre><code>${escaped(code.join("\n"))}</code></pre>`);
    } else if (title) {
      at += 1;
      const level = title[1]?.length;
      html.push(`<h${level}>${inline(title[2] ?? "")}</h${level}>`);
    } else if (RAW.test(line)) {
      at += 1;
      html.push(line);
    } else if (line.startsWith("|")) html.push(table(take((row) => row.startsWith("|"))));
    else if (ITEM.test(line)) {
      const tag = line.startsWith("-") ? "ul" : "ol";
      const items: string[] = [];
      while (ITEM.test(next())) {
        const first = next().replace(ITEM, "");
        at += 1;
        const rest = take((more) => /^ {2,}\S/.test(more)).map((more) => more.trim());
        items.push(`<li>${inline([first, ...rest].join("\n"))}</li>`);
      }
      html.push(`<${tag}>${items.join("")}</${tag}>`);
    } else {
      const first = line;
      at += 1;
      html.push(`<p>${inline([first, ...take((more) => !starts(more))].join("\n"))}</p>`);
    }
  }
  return html.join("\n");
};
