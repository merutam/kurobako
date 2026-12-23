// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Child } from "hono/jsx";
import { ASSETS_PATH, type Manifest, STYLES } from "../../../assets";

export type SiteView = {
  basePath: string;
  manifest: Manifest;
  appVersion: string;
  publicConfig: unknown;
};

/** Script data is raw HTML text: an unescaped < could close the script tag. */
const safeJson = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

const assetUrl = (site: SiteView, file: string) => `${site.basePath}${ASSETS_PATH}/${file}`;

const entryOf = (site: SiteView, entry: string) => {
  const found = site.manifest.files[entry];
  if (!found) throw new Error(`The bundle has no ${entry}.`);
  return found;
};

/** Every chunk a module imports is preloaded, so the browser fetches them at once. */
const Scripts = ({ site, entries }: { site: SiteView; entries: readonly string[] }) => {
  const chunks = new Set(entries.flatMap((entry) => entryOf(site, entry).preload));
  return (
    <>
      {entries.map((entry) => {
        const { file, kind } = entryOf(site, entry);
        return kind === "module" ? (
          <script type="module" src={assetUrl(site, file)} />
        ) : (
          <script src={assetUrl(site, file)} />
        );
      })}
      {[...chunks].map((file) => (
        <link rel="modulepreload" href={assetUrl(site, file)} />
      ))}
    </>
  );
};

/** Text, so a page the same for every request can be rendered once and kept. */
export const renderPage = (page: Child) => `<!doctype html>\n${String(page)}`;

export const Layout = ({
  site,
  title,
  scripts,
  config = false,
  data,
  noIndex = false,
  decrypting,
  mainClass,
  back = "home",
  children,
}: {
  site: SiteView;
  title: string;
  scripts: readonly string[];
  config?: boolean;
  data?: { id: string; value: unknown };
  noIndex?: boolean;
  /** Shown alone until the script calls finishUnlocking, so nothing flashes undecrypted. */
  decrypting?: string;
  mainClass?: string;
  /**
   * The way back above the title: home, or for a page the footer leads to, the
   * page before it. "none" for home itself and for a page with its own.
   */
  back?: "home" | "previous" | "none";
  children: Child;
}) => {
  const { basePath } = site;

  return (
    <html lang="en" data-base={basePath}>
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="stylesheet" href={assetUrl(site, entryOf(site, STYLES).file)} />
        {/* Before the first paint, so the theme never flashes. */}
        <script src={assetUrl(site, entryOf(site, "site").file)} />
        {/* 32x32, not "any": with "any", Chrome takes the ICO over the SVG. */}
        <link rel="icon" href={`${basePath}/favicon.ico`} sizes="32x32" />
        <link rel="icon" href={`${basePath}/favicon.svg`} type="image/svg+xml" />
        <link rel="apple-touch-icon" href={`${basePath}/apple-touch-icon.png`} />
        <link rel="manifest" href={`${basePath}/manifest.webmanifest`} />
        {noIndex ? <meta name="robots" content="noindex" /> : null}
        <title>{title}</title>
        <Scripts site={site} entries={scripts} />
        {config ? (
          <script
            type="application/json"
            id="config"
            dangerouslySetInnerHTML={{ __html: safeJson(site.publicConfig) }}
          />
        ) : null}
        {data ? (
          <script
            type="application/json"
            id={data.id}
            dangerouslySetInnerHTML={{ __html: safeJson(data.value) }}
          />
        ) : null}
      </head>
      <body>
        <main class={mainClass} data-loading={decrypting ? "" : undefined}>
          {scripts.length ? (
            <noscript>
              <p class="noscript">
                This page needs JavaScript. Without it, plain namespaces work with curl and
                encrypted ones with k.mjs, as <a href={`${basePath}/k/clients`}>the clients</a> page
                shows.
              </p>
            </noscript>
          ) : null}
          {decrypting ? (
            <div id="page-loading" class="page-loading" role="status" aria-live="polite">
              <span>{decrypting}</span>
            </div>
          ) : null}
          {back === "none" ? null : (
            <BackLink href={`${basePath}/`} previous={back === "previous"}>
              {back === "previous" ? "back" : "kurobako"}
            </BackLink>
          )}
          {children}
        </main>
        <footer class="site-footer">
          {/* No bar above the page: the way home is here, at its end. */}
          <div class="footer-brand">
            <p>
              <span aria-hidden="true">≡| |≡ </span>
              <a href={`${basePath}/`}>kurobako {site.appVersion}</a>
            </p>
            {/* Hidden without a script: the browser's theme applies then. */}
            <button
              id="theme-toggle"
              class="theme-toggle tertiary"
              type="button"
              data-theme-choice="auto"
              hidden
            >
              theme: <span id="theme-name">auto</span>
            </button>
          </div>
          {/* Short columns of links, two each, as in a site's own index. */}
          <nav class="footer-links" aria-label="Site">
            <ul>
              <li>
                <a href={`${basePath}/k/clients`}>clients</a>
              </li>
              <li>
                <a href={`${basePath}/k/protocol`}>protocol</a>
              </li>
            </ul>
            <ul>
              <li>
                <a href={`${basePath}/k/theme`}>theme</a>
              </li>
              <li>
                <a href={`${basePath}/k/licenses`}>licenses</a>
              </li>
            </ul>
            <ul>
              <li>
                <a
                  class="external-link"
                  href="https://github.com/merutam/kurobako"
                  target="_blank"
                  rel="noopener"
                >
                  source
                </a>
              </li>
            </ul>
          </nav>
        </footer>
        <button id="scroll-top" type="button" hidden>
          Top
        </button>
      </body>
    </html>
  );
};

/**
 * A title and the same in Japanese, smaller and muted: under an h1, beside an
 * h2. Apart from the heading, so a script that renames it keeps the line; out
 * of the accessibility tree, as it repeats the title.
 */
export const Heading = ({
  level = 2,
  id,
  jp,
  children,
}: {
  level?: 1 | 2;
  id?: string;
  /** Left out where the title carries its own small print (Items 5/20). */
  jp?: string;
  children: Child;
}) => (
  <hgroup class={`heading-${level}`}>
    {level === 1 ? <h1 id={id}>{children}</h1> : <h2 id={id}>{children}</h2>}
    {jp ? (
      <p class="heading-jp" lang="ja" aria-hidden="true">
        {jp}
      </p>
    ) : null}
  </hgroup>
);

/**
 * Above a title, the page it came from: "← /name". The one way back, on every
 * page that has one. The arrow is decoration; the link's words are the place.
 */
export const BackLink = ({
  href,
  id,
  rowId,
  hidden,
  previous,
  children,
}: {
  href: string;
  id?: string;
  /** For a script that shows the row once it knows where back is. */
  rowId?: string;
  hidden?: boolean;
  /** To the page visited before, where there is one (head/parts/back-link.js). */
  previous?: boolean;
  children: Child;
}) => (
  <p class="back-link" id={rowId} hidden={hidden}>
    <a id={id} href={href} data-back={previous ? "" : undefined}>
      <span aria-hidden="true">← </span>
      {children}
    </a>
  </p>
);
