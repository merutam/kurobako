// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Bundles are named by their contents, so they are cached for good.
import packageJson from "../package.json";
import type { SiteView } from "./web/server/components/layout";

export const ASSETS_PATH = "/.assets";
export const MANIFEST_FILE = "manifest.json";

/** Those of a page made with the app (src/web/app/entries). */
export const stylesOf = (entry: string) => `${entry}-styles`;
/** Of the pages of words and forms (src/web/app/text.css), over those of "home". */
export const TEXT_STYLES = stylesOf("text");

/** `id` is what pages show; `title`, over it, is the whole of it (src/web/client/version.ts). */
export type AppVersion = { id: string; title: string };

export type Manifest = {
  version: AppVersion;
  /** What every page writes with, asked for ahead: found in the styles, it comes after the first paint. */
  fonts: readonly string[];
  /** `preload`: the chunks a page imports, fetched all at once. */
  files: Record<
    string,
    { file: string; kind: "module" | "classic" | "style"; preload: readonly string[] }
  >;
};

export type WebAssets = {
  version: string;
  manifest: Manifest;
};

/** Fixed URLs: a Service Worker's scope is where it lives, and scripts download k.mjs by name. */
export const FIXED_FILES = ["sw.js", "k.mjs"];

/** Browsers and iOS ask for these at fixed paths. */
export const ICON_FILES = [
  "favicon.ico",
  "favicon.svg",
  "apple-touch-icon.png",
  "logo.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable.png",
];

/** Served by Cloudflare without the Worker (ops/build.ts); the app renders them too. */
export const STATIC_PAGES = [".protocol", ".clients", ".licenses"] as const;
export type StaticPage = (typeof STATIC_PAGES)[number];

export const isFixedFile = (path: string) =>
  FIXED_FILES.includes(path.slice(1)) || ICON_FILES.includes(path.slice(1));

export const isAssetPath = (path: string) => path.startsWith(`${ASSETS_PATH}/`);

export const loadAssets = async (readManifest: () => Promise<string>): Promise<WebAssets> => ({
  version: packageJson.version,
  manifest: JSON.parse(await readManifest()) as Manifest,
});

export const siteViewOf = (
  assets: WebAssets,
  basePath: string,
  publicConfig: unknown,
  publicUrl: string | null = null,
): SiteView => ({
  basePath,
  publicUrl,
  manifest: assets.manifest,
  version: assets.version,
  appVersion: assets.manifest.version,
  publicConfig,
});
