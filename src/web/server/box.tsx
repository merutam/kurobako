// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { stylesOf } from "../../assets";
import { CLIENTS_PATH } from "../../domain/routing";
import { assetUrl, entryOf, Head, ScriptData, Scripts, type SiteView } from "./components/layout";

export type ListedItem = {
  kind: "text" | "image" | "file" | "sealed";
  createdAt: string;
  size: number;
  name?: string;
  filename?: string;
  mime?: string;
  text?: string;
  preview?: string;
  burn?: boolean;
  readsLeft?: number;
};

/**
 * The page of a box, or of a view of one: the app (src/web/app), which draws everything. The items
 * come with it, so nothing is fetched to show them, but for an encrypted box's, whose name never
 * reaches the server.
 */
export const BoxPage = ({
  site,
  title,
  noIndex = false,
  text,
  queue,
}: {
  site: SiteView;
  title: string;
  noIndex?: boolean;
  /** Where the same is as Markdown. */
  text?: string;
  queue: { items: ReadonlyArray<ListedItem & { id: string }>; revision: number } | null;
}) => (
  <html lang="en" data-base={site.basePath} data-app="">
    <head>
      <Head site={site} title={title} />
      {text ? <link rel="alternate" type="text/markdown" href={text} /> : null}
      {noIndex ? <meta name="robots" content="noindex" /> : null}
      <link rel="stylesheet" href={assetUrl(site, entryOf(site, stylesOf("box")).file)} />
      <Scripts site={site} entries={["box"]} first />
      <ScriptData id="config" value={site.publicConfig} />
      {queue ? <ScriptData id="queue-data" value={queue} /> : null}
    </head>
    <body>
      <div id="app" />
      <noscript>
        <p>
          This page needs JavaScript. Without it, plain boxes work with curl and encrypted ones with
          k.mjs, as <a href={`${site.basePath}${CLIENTS_PATH}`}>the clients</a> page shows.
        </p>
      </noscript>
    </body>
  </html>
);
