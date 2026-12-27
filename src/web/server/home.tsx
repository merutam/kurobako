// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { raw } from "hono/html";
import type { AppConfig } from "../../config";
import { formatBytes, formatDuration } from "../client/shared/format.js";
import { mark } from "../client/shared/mark.js";
import type { SiteView } from "./components/layout";
import { Page } from "./components/page";

const ABOUT =
  "Move text, photos and files between devices. Open the same name on both, in the browser or with curl. Items are temporary.";

/**
 * A box still without a name: the app's screen, ready to paste, write or send files
 * (src/web/app/home.tsx). In place of its items, what Kurobako is, for people and for bots. Who has
 * a box goes straight to it (client/head/parts/last-box.js). Rendered once, by the server.
 */
export const HomePage = ({ site, config }: { site: SiteView; config: AppConfig }) => {
  const { basePath } = site;
  const ttl = config.itemTtlMs / 1000;
  return (
    <Page
      site={site}
      title="Kurobako · Online clipboard for text and files"
      description={`An online clipboard. ${ABOUT}`}
      className="home"
      config
    >
      <header class="top">
        {raw(mark(44))}
        <h1>Kurobako</h1>
      </header>
      <main class="main">
        <noscript>
          <p>
            Sending from here needs JavaScript. Without it, plain boxes work with curl and encrypted
            ones with k.mjs, as <a href={`${basePath}/k/clients`}>the clients</a> page shows.
          </p>
        </noscript>
        <ul class="wall">
          <li class="wide">
            <p>
              <strong>Online clipboard</strong>
              {ABOUT}
            </p>
          </li>
          <li class="image">
            <p>
              <strong>No accounts</strong>A new name makes a new box. Who knows it can open it.
            </p>
          </li>
          <li class="file">
            <p>
              <strong>{config.maxItems} items</strong>
              Up to {formatBytes(config.maxFileBytes)} each,{" "}
              {ttl ? `gone after ${formatDuration(ttl)}` : "kept until deleted"}.
            </p>
          </li>
          <li class="link">
            <a href={`${basePath}/k/protocol#encrypted`}>
              <strong>Encrypted</strong>
              The name is the key, and never reaches the server.
            </a>
          </li>
          <li class="link">
            <a href={`${basePath}/k/clients`}>
              <strong>Clients</strong>
              Works with curl alone. Also a command-line client, desktop sync and MCP.
            </a>
          </li>
          <li class="link">
            <a href={`${basePath}/k/protocol`}>
              <strong>Protocol</strong>
              How to make a client of your own.
            </a>
          </li>
          <li class="link">
            <a href="https://github.com/merutam/kurobako" target="_blank" rel="noopener">
              <strong>Source</strong>
              Version {site.version}. Free software, to run on your own server.
            </a>
          </li>
        </ul>
      </main>
    </Page>
  );
};
