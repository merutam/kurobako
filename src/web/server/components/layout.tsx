// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { Child } from "hono/jsx";
import { type AppVersion, ASSETS_PATH, type Manifest } from "../../../assets";

export type SiteView = {
  basePath: string;
  /** Its origin, when it is known. */
  publicUrl: string | null;
  manifest: Manifest;
  /** package.json's, which k.mjs has too. */
  version: string;
  /** What this build is, as its pages say it. */
  appVersion: AppVersion;
  publicConfig: unknown;
};

/** Script data is raw HTML text: an unescaped < could close the script tag. */
const safeJson = (value: unknown) => JSON.stringify(value).replaceAll("<", "\\u003c");

export const assetUrl = (site: SiteView, file: string) => `${site.basePath}${ASSETS_PATH}/${file}`;

export const entryOf = (site: SiteView, entry: string) => {
  const found = site.manifest.files[entry];
  if (!found) throw new Error(`The bundle has no ${entry}.`);
  return found;
};

/** On every page's <html>: where the site is, and the version its side says (app/components/site-links.tsx). */
export const siteData = ({ basePath, appVersion }: SiteView) => ({
  "data-base": basePath,
  "data-version": appVersion.id,
  "data-version-title": appVersion.title,
});

/** Every chunk a module imports is preloaded, so the browser fetches them at once. */
export const Scripts = ({
  site,
  entries,
  first = false,
}: {
  site: SiteView;
  entries: readonly string[];
  /** Without them there is nothing to see: the page before stays on screen until they have run. */
  first?: boolean;
}) => {
  const chunks = new Set(entries.flatMap((entry) => entryOf(site, entry).preload));
  return (
    <>
      {entries.map((entry) => {
        const { file, kind } = entryOf(site, entry);
        return kind === "module" ? (
          <script
            type="module"
            src={assetUrl(site, file)}
            blocking={first ? "render" : undefined}
          />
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

export const ScriptData = ({ id, value }: { id: string; value: unknown }) => (
  <script type="application/json" id={id} dangerouslySetInnerHTML={{ __html: safeJson(value) }} />
);

/** What every page starts with, apart from its styles. */
export const Head = ({ site, title }: { site: SiteView; title: string }) => {
  const { basePath } = site;
  return (
    <>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      {/* Before the first paint, so the theme never flashes. */}
      <script src={assetUrl(site, entryOf(site, "site").file)} />
      {site.manifest.fonts.map((font) => (
        <link
          rel="preload"
          href={assetUrl(site, font)}
          as="font"
          type="font/woff2"
          crossorigin="anonymous"
        />
      ))}
      {/* 32x32, not "any": with "any", Chrome takes the ICO over the SVG. */}
      <link rel="icon" href={`${basePath}/favicon.ico`} sizes="32x32" />
      <link rel="icon" href={`${basePath}/favicon.svg`} type="image/svg+xml" />
      <link rel="apple-touch-icon" href={`${basePath}/apple-touch-icon.png`} />
      <link rel="manifest" href={`${basePath}/manifest.webmanifest`} />
      <title>{title}</title>
    </>
  );
};

/** Text, so a page the same for every request can be rendered once and kept. */
export const renderPage = (page: Child) => `<!doctype html>\n${String(page)}`;
