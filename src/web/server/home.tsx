// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { AppConfig } from "../../config";
import {
  CLIENTS_PATH,
  HOME_TEXT_PATH,
  PROTOCOL_PATH,
  PROTOCOL_VERSION,
  WELL_KNOWN_PATH,
} from "../../domain/routing";
import { formatBytes, formatDuration } from "../client/shared/format.js";
import { type SiteView, Version } from "./components/layout";
import { Page, Titled } from "./components/page";

const ABOUT =
  "Move text, photos and files between devices. Open the same name on both, in the browser or with curl. Items are temporary.";

const OUTSIDE = { target: "_blank", rel: "noopener" };

type Tile = { kind: string; title: string; text: string; href?: string };
const tilesOf = ({ basePath, version }: SiteView, config: AppConfig): Tile[] => {
  const ttl = config.itemTtlMs / 1000;
  const lasting = ttl ? `gone after ${formatDuration(ttl)}` : "kept until deleted";
  return [
    {
      kind: "image",
      title: "No accounts",
      text: "A new name makes a new box. Who knows it can open it.",
    },
    {
      kind: "pdf",
      title: `${config.maxItems} items`,
      text: `Files up to ${formatBytes(config.maxFileBytes)}, texts up to ${formatBytes(config.maxTextBytes)}, ${lasting}.`,
    },
    {
      kind: "link",
      title: "Encrypted",
      text: "The name is the key, and never reaches the server.",
      href: `${basePath}${PROTOCOL_PATH}#encryption`,
    },
    {
      kind: "link",
      title: "Clients",
      text: "Works with curl alone. Also a command-line client, desktop sync and MCP.",
      href: `${basePath}${CLIENTS_PATH}`,
    },
    {
      kind: "link",
      title: "Protocol",
      text: `Version ${PROTOCOL_VERSION}. How to make a client of your own.`,
      href: `${basePath}${PROTOCOL_PATH}`,
    },
    {
      kind: "link",
      title: "Source",
      text: `Version ${version}. Free software, to run on your own server.`,
      href: "https://github.com/merutam/kurobako",
    },
  ];
};

/** The page's words as Markdown, its links leading to the documents' own. */
export const homeText = (site: SiteView, config: AppConfig) =>
  [
    "# Kurobako\n",
    `An online clipboard. ${ABOUT}\n`,
    ...tilesOf(site, config).map(({ title, text, href }) => {
      const address = href?.replace(/(\/\.[a-z]+)(#.*)?$/, "$1.md$2");
      return `- ${address ? `[${title}](${address})` : `**${title}**`}: ${text}`;
    }),
    "",
    "```",
    "curl -d 'hello' https://<site>/<name>    # send a text",
    "curl -T photo.jpg https://<site>/<name>/ # send a file",
    "curl https://<site>/<name>.md            # read the box",
    "curl https://<site>/<name>/1             # read its newest item",
    "```",
    "",
  ].join("\n");

/**
 * A box still without a name: the app's screen, ready to paste, write or send files
 * (src/web/app/home.tsx). In place of its items, what Kurobako is, for people and for bots. Who has
 * a box goes straight to it (client/head/parts/last-box.js). Rendered once, by the server.
 */
export const HomePage = ({ site, config }: { site: SiteView; config: AppConfig }) => {
  const { basePath } = site;
  return (
    <Page
      site={site}
      title="Kurobako · Online clipboard for text and files"
      description={`An online clipboard. ${ABOUT}`}
      markdown={`${basePath}${HOME_TEXT_PATH}`}
      canonical="/"
      className="home"
      config
    >
      <header class="top">
        <Titled
          title="Kurobako"
          formats={{
            server: `${basePath}${WELL_KNOWN_PATH}`,
            md: `${basePath}${HOME_TEXT_PATH}`,
          }}
        />
      </header>
      <main class="main">
        <noscript>
          <p>
            Sending from here needs JavaScript. Without it, plain boxes work with curl and encrypted
            ones with k.mjs, as <a href={`${basePath}${CLIENTS_PATH}`}>the clients</a> page shows.
          </p>
        </noscript>
        <ul class="wall">
          <li class="kind wide">
            <p>
              <strong>Online clipboard</strong>
              {ABOUT}
            </p>
          </li>
          {tilesOf(site, config).map(({ kind, title, text, href }) => {
            const inside = (
              <>
                <strong>{title}</strong>
                {text}
              </>
            );
            return (
              <li class="kind" data-kind={kind}>
                {href ? (
                  <a href={href} {...(/^https:/.test(href) ? OUTSIDE : {})}>
                    {inside}
                  </a>
                ) : (
                  <p>{inside}</p>
                )}
              </li>
            );
          })}
        </ul>
        <Version site={site} />
      </main>
    </Page>
  );
};
