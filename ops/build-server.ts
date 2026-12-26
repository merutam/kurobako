// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The browser's code for the Bun server, which then starts without what makes it:
//
//   bun ops/build-server.ts <folder>     then the server with CLIENT_DIR=<folder>
//
// Containerfile and nix/packages/server.nix run it. The folder is emptied first.
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { writeClient } from "../src/infrastructure/bun/client";
import { bundle } from "../src/web/client/build";

const [given] = process.argv.slice(2);
if (!given) throw new Error("Which folder? bun ops/build-server.ts <folder>");
const folder = resolve(given);
if (existsSync(folder) && !existsSync(join(folder, "index.json"))) {
  throw new Error(`${folder} exists, and is not an earlier build: it would be emptied.`);
}
const built = await bundle();
await writeClient(folder, built);
console.log(`${built.files.size} files in ${folder}`);
