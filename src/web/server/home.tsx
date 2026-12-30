// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { AppConfig } from "../../config";
import {
  ABOUT_TEXT_PATH,
  CLIENTS_PATH,
  PROTOCOL_PATH,
  PROTOCOL_VERSION,
  WELL_KNOWN_PATH,
} from "../../domain/routing";
import { formatBytes, formatDuration } from "../client/shared/format.js";
import type { SiteView } from "./components/layout";
import { Page, Titled } from "./components/page";

const ABOUT =
  "Move text, photos and files between devices. Open the same box on both, in the browser or with curl. Items are temporary.";

const OUTSIDE = { target: "_blank", rel: "noopener" };

/** Words, some of them leading somewhere of their own. */
type Words = (string | { label: string; href: string })[];
/** With links in its words, only its title leads to `href`; without, all of it does. */
type Tile = {
  kind: string;
  title: string;
  text: string | Words;
  href?: string;
};
const tilesOf = (
  { basePath, version }: SiteView,
  config: AppConfig,
): Tile[] => {
  const ttl = config.itemTtlMs / 1000;
  const lasting = ttl
    ? `gone after ${formatDuration(ttl)}`
    : "kept until deleted";
  const client = (label: string, section: string) => ({
    label,
    href: `${basePath}${CLIENTS_PATH}#${section}`,
  });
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
      text: [
        "Works with ",
        client("curl", "curl"),
        " alone. Also ",
        client("k.mjs", "k-mjs"),
        " for encrypted boxes, ",
        client("ksync", "ksync"),
        " for the desktop and ",
        client("MCP", "mcp"),
        " for assistants.",
      ],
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

/** A link as Markdown, to a document's own Markdown when it is one. */
const markdownLink = (label: string, href: string) =>
  `[${label}](${href.replace(/(\/\.[a-z]+)(#.*)?$/, "$1.md$2")})`;
const markdownWords = (text: Tile["text"]) =>
  typeof text === "string"
    ? text
    : text
        .map((part) =>
          typeof part === "string" ? part : markdownLink(part.label, part.href),
        )
        .join("");

/** The page's words as Markdown, its links leading to the documents' own. */
export const homeText = (site: SiteView, config: AppConfig) =>
  [
    "# Kurobako\n",
    `An online clipboard. ${ABOUT}\n`,
    ...tilesOf(site, config).map(
      ({ title, text, href }) =>
        `- ${href ? markdownLink(title, href) : `**${title}**`}: ${markdownWords(text)}`,
    ),
    "",
    "```",
    "curl -d 'hello' https://<site>/<name>    # send a text",
    "curl -T photo.jpg https://<site>/<name>/ # send a file",
    "curl https://<site>/<name>.md            # read the box",
    "curl https://<site>/<name>/1             # read its newest item",
    "```",
    "",
    "Encrypted boxes, with the client this server has at `/k.mjs` (Node 20 or Bun):\n",
    "```",
    "curl -O https://<site>/k.mjs",
    "node k.mjs -d 'hello' 'https://<site>/.e#<secret name>'",
    "node k.mjs 'https://<site>/.e#<secret name>/1'",
    "```",
    "",
  ].join("\n");

/**
 * A box still without a name: the app's screen, ready to paste, write or send files
 * (src/web/app/home.tsx). In place of its items, what Kurobako is, for people and for bots. Who has
 * a box goes straight to it (client/head/parts/last-box.js). Rendered once, by the server.
 */
export const HomePage = ({
  site,
  config,
}: {
  site: SiteView;
  config: AppConfig;
}) => {
  const { basePath } = site;
  return (
    <Page
      site={site}
      title="Kurobako · Online clipboard for text and files"
      description={`An online clipboard. ${ABOUT}`}
      markdown={`${basePath}${ABOUT_TEXT_PATH}`}
      canonical="/"
      className="home"
      config
    >
      <header class="top">
        <Titled
          title="Kurobako"
          formats={{
            server: `${basePath}${WELL_KNOWN_PATH}`,
            about: `${basePath}${ABOUT_TEXT_PATH}`,
          }}
        />
      </header>
      <main class="main">
        <noscript>
          <p>
            Sending from here needs JavaScript. Without it, plain boxes work
            with curl and encrypted ones with k.mjs, as{" "}
            <a href={`${basePath}${CLIENTS_PATH}`}>the clients</a> page shows.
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
            if (typeof text !== "string") {
              return (
                <li class="kind" data-kind={kind}>
                  <p>
                    <a href={href}>
                      <strong>{title}</strong>
                    </a>
                    {text.map((part) =>
                      typeof part === "string" ? (
                        part
                      ) : (
                        <a href={part.href}>{part.label}</a>
                      ),
                    )}
                  </p>
                </li>
              );
            }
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
      </main>
    </Page>
  );
};
