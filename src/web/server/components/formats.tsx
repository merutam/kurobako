// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { FORMATS } from "../../client/shared/formats.js";

/** By their whole names on the home page, whose address takes no ending: "/#about". */
const LINKS = [
  // No format of the page: what the server says of itself.
  ["server", "server.json", "This server's limits and versions, as JSON"],
  ["about", "about.md", "This page as Markdown"],
  ...FORMATS.map(([format, title]) => [format, `.${format}`, title] as const),
] as const;

export type FormatLinks = { [name in (typeof LINKS)[number][0]]?: string };

/**
 * Where the same page is for a program, beside its title: on every page that has one, so that who
 * visits the site learns its API. The app draws a box's alike (app/components/title.tsx).
 */
export const Formats = ({ links }: { links: FormatLinks }) => (
  <p class="formats">
    {LINKS.map(([name, label, title]) =>
      links[name] ? (
        <a href={links[name]} title={title}>
          {label}
        </a>
      ) : null,
    )}
  </p>
);
