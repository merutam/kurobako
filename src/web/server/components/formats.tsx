// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

export type FormatLinks = { json?: string; md?: string };

const NAMES = { json: "JSON", md: "Markdown" } as const;

/**
 * Where the same page is for a program, beside its title: on every page that has one, so that who
 * visits the site learns its API. The app draws a box's alike (app/components/title.tsx).
 */
export const Formats = ({ links }: { links: FormatLinks }) => (
  <p class="formats">
    {(["json", "md"] as const).map((format) =>
      links[format] ? (
        <a href={links[format]} title={`This page as ${NAMES[format]}`}>
          .{format}
        </a>
      ) : null,
    )}
  </p>
);
