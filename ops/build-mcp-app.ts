// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// dist-mcp/ is the app as a page inside an AI assistant, which reaches the boxes
// through the assistant's own MCP connection (src/http/mcp.ts). Apart from dist/, which Cloudflare serves.
import { rm } from "node:fs/promises";
import { join } from "node:path";

const app = join(import.meta.dir, "../src/web/app");
const out = join(import.meta.dir, "../dist-mcp");

const result = await Bun.build({
  entrypoints: [join(app, "entries/mcp.tsx")],
  target: "browser",
  // Whole names and lines: whoever opens the artifact's files can read them.
  minify: false,
  // Without k.mjs's command line, which imports Node's modules (src/web/client/build.ts).
  external: ["node:*"],
  define: { KUROBAKO_PAGE: "true", "process.env.NODE_ENV": '"production"' },
  // highlight.js is most of the code, and comes with the first text to color.
  splitting: true,
  naming: { entry: "app.[ext]", chunk: "[name]-[hash].[ext]", asset: "[name].[ext]" },
});
if (!result.success) throw new AggregateError(result.logs, "The app did not build.");

await rm(out, { recursive: true, force: true });
for (const file of result.outputs) await Bun.write(join(out, file.path), file);
await Bun.write(join(out, "index.html"), Bun.file(join(app, "entries/mcp.html")));
console.log(
  result.outputs.map(({ path, size }) => `${path} ${(size / 1000).toFixed(1)} kB`).join(", "),
);
