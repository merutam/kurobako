// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// dist/ is what Cloudflare serves without running the Worker; Wrangler runs
// this before `dev` and `deploy`. The Bun server needs none of it.
//
// Static pages only at the domain's root: under a BASE_PATH, an asset at
// /.protocol would hide that path from the Worker.
import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  ASSETS_PATH,
  FIXED_FILES,
  ICON_FILES,
  loadAssets,
  MANIFEST_FILE,
  STATIC_PAGES,
  siteViewOf,
} from "../src/assets";
import { publicUrlOf } from "../src/config";
import { bundle, pageSizes } from "../src/web/client/build";
import { STATIC_PAGE_FILES } from "../src/web/server/documents";

const root = join(import.meta.dir, "..");
const publicDir = join(root, "public");
const dist = join(root, "dist");
const assetsDir = join(dist, ASSETS_PATH);

/** So files left from an earlier build can be removed. */
const written = new Set<string>();
const write = async (path: string, body: Uint8Array | string) => {
  await Bun.write(path, body);
  written.add(path);
};

// public/ is watched by Wrangler. Rewriting an identical SDK would trigger
// this build again indefinitely and keep requests waiting through reloads.
const sdk = await Bun.file(join(root, "src/sdk/k.mjs")).text();
const distributedSdk = Bun.file(join(publicDir, "k.mjs"));
if (!(await distributedSdk.exists()) || (await distributedSdk.text()) !== sdk) {
  await Bun.write(distributedSdk, sdk);
}

const built = await bundle();
const { manifest, files } = built;
const kB = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;
console.log("First download per page (JS: module and chunks; CSS: shared), minified / gzip:");
for (const page of pageSizes(built)) {
  console.log(
    `  ${page.name.padEnd(12)} JS ${kB(page.js).padStart(9)} / ${kB(page.jsGzip).padStart(8)}` +
      `   CSS ${kB(page.css)} / ${kB(page.cssGzip)}`,
  );
}
for (const [name, file] of files) await write(join(assetsDir, name), file.body);
// Last, so a server reading it finds every file it names.
await write(join(assetsDir, MANIFEST_FILE), JSON.stringify(manifest));
for (const name of [...FIXED_FILES, ...ICON_FILES, "_headers"]) {
  await write(join(dist, name), await Bun.file(join(publicDir, name)).bytes());
}

// The Worker's own settings only. Not process.env: Wrangler loads .env into it,
// and that file configures the Bun server. .dev.vars is `wrangler dev`'s alone.
const wrangler = await Bun.file(join(root, "wrangler.jsonc")).text();
const devVars = Bun.file(join(root, ".dev.vars"));
const local =
  process.env.WRANGLER_COMMAND === "dev" && (await devVars.exists()) ? await devVars.text() : "";
const settingOf = (name: string) =>
  (new RegExp(`^\\s*${name}\\s*=\\s*["']?([^"'#\\r\\n]*)`, "m").exec(local) ??
    new RegExp(`"${name}":\\s*"([^"]*)"`).exec(wrangler))?.[1]?.trim();
const basePath = settingOf("BASE_PATH");
if (basePath) {
  console.log(`BASE_PATH is ${basePath}: the Worker renders the documents.`);
} else {
  const assets = await loadAssets(async () => JSON.stringify(manifest));
  const site = siteViewOf(assets, "", null, publicUrlOf({ PUBLIC_URL: settingOf("PUBLIC_URL") }));
  for (const page of STATIC_PAGES) {
    for (const [path, body] of Object.entries(STATIC_PAGE_FILES[page](site))) {
      await write(join(dist, path), body);
    }
  }
}

// Written over, never emptied first, so a running `wrangler dev` never sees it half gone.
for (const path of await readdir(dist, { recursive: true })) {
  const full = join(dist, path);
  if (!written.has(full) && (await stat(full)).isFile()) await rm(full);
}
