// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { FORMATS } from "../../client/shared/formats.js";

/** `server` is no format of the page: what the server says of itself, on the home page. */
export type FormatLinks = { server?: string; json?: string; md?: string };

/**
 * Where the same page is for a program, beside its title: on every page that has one, so that who
 * visits the site learns its API. The app draws a box's alike (app/components/title.tsx).
 */
export const Formats = ({ links }: { links: FormatLinks }) => (
  <p class="formats">
    {links.server ? (
      <a href={links.server} title="This server's limits and versions, as JSON">
        server.json
      </a>
    ) : null}
    {FORMATS.map(([format, title]) =>
      links[format] ? (
        <a href={links[format]} title={title}>
          .{format}
        </a>
      ) : null,
    )}
  </p>
);
