// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Convention, nothing to register:
//
//   pages/<name>.js   a page's module (src/web/server/<name>.tsx loads it)
//   head/<name>.js    a classic script, run in <head> before the first paint
//   ../app/entries    the pages made with Preact, each with a stylesheet of its own: boxes and
//                     views ("box"), one shared item, what another app shared, and the side of
//                     every other page ("home")
//
// Each page is bundled whole, with only lazy imports apart (highlight.js):
// shared chunks would cost a request per set of pages sharing a module.
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { type Manifest, stylesOf, TEXT_STYLES } from "../../assets";
import { versionOf } from "./version";

const CLIENT_DIR = import.meta.dir;

export type BuiltFile = { body: Uint8Array; type: string };
export type Bundle = {
  manifest: Manifest;
  files: Map<string, BuiltFile>;
};

const scripts = (folder: string) =>
  readdirSync(join(CLIENT_DIR, folder))
    .filter((name) => name.endsWith(".js"))
    .map((name) => join(CLIENT_DIR, folder, name));
const APP_DIR = join(CLIENT_DIR, "..", "app");
const APPS = readdirSync(join(APP_DIR, "entries"))
  .filter((name) => name.endsWith(".tsx"))
  .map((name) => basename(name, ".tsx"));
const appEntries = APPS.map((name) => join(APP_DIR, "entries", `${name}.tsx`));
/** Pages that become a box, whose styles are the box page's own file (app/here.tsx). */
const laterStyles = new Set(APPS.filter((name) => name !== "box"));
const nameOf = (path: string) => basename(path).replace(/\.(js|tsx)$/, "");
const outputName = (path: string) => path.replace(/^\.\//, "");
const contentHash = (body: Uint8Array | string) =>
  createHash("sha256").update(body).digest("hex").slice(0, 12);

/** What a page's module and the chunks it imports may weigh, minified, before lazy imports. */
const PAGE_JS_BUDGET = 128_000;

/** Bytes each page downloads before anything lazy: its module and chunks, and the styles. */
export const pageSizes = ({ manifest, files }: Bundle) => {
  const sizeOf = (name: string) => files.get(name)?.body.byteLength ?? 0;
  const gzipOf = (name: string) => {
    const body = files.get(name)?.body;
    return body ? Bun.gzipSync(new Uint8Array(body)).byteLength : 0;
  };
  return Object.entries(manifest.files)
    .filter(([, entry]) => entry.kind === "module")
    .map(([name, entry]) => {
      const scripts = [entry.file, ...entry.preload];
      const styles = (APPS.includes(name) ? [stylesOf(name)] : [stylesOf("home"), TEXT_STYLES]).map(
        (styles) => manifest.files[styles]?.file ?? "",
      );
      return {
        name,
        js: scripts.reduce((sum, file) => sum + sizeOf(file), 0),
        jsGzip: scripts.reduce((sum, file) => sum + gzipOf(file), 0),
        css: styles.reduce((sum, file) => sum + sizeOf(file), 0),
        cssGzip: styles.reduce((sum, file) => sum + gzipOf(file), 0),
      };
    })
    .sort((a, b) => b.js - a.js);
};

export const bundle = async (): Promise<Bundle> => {
  const files = new Map<string, BuiltFile>();
  const fonts = new Set<string>();
  const manifest: Manifest = { version: { id: "", title: "" }, fonts: [], files: {} };

  /** With its fonts beside it in /.assets, named by contents: relative, so a base path changes nothing. */
  const addStyles = async (entry: string, source: string, fontsDir?: string) => {
    let css = source;
    const used = fontsDir ? readdirSync(fontsDir).filter((name) => name.endsWith(".woff2")) : [];
    for (const name of used) {
      const body = await Bun.file(join(fontsDir as string, name)).bytes();
      const file = `${name.replace(/\.woff2$/, "")}-${contentHash(body)}.woff2`;
      const reference = `fonts/${name}`;
      if (!css.includes(reference)) throw new Error(`The styles do not use ${reference}.`);
      css = css.replaceAll(new RegExp(`[./a-z]*${reference}`, "g"), file);
      files.set(file, { body, type: "font/woff2" });
      fonts.add(file);
    }
    const file = `${entry}-${contentHash(css)}.css`;
    files.set(file, { body: new TextEncoder().encode(css), type: "text/css;charset=utf-8" });
    manifest.files[entry] = { file, kind: "style", preload: [] };
  };

  for (const [folder, kind, format, splitting] of [
    ["pages", "module", "esm", true],
    // Classic scripts cannot import.
    ["head", "classic", "iife", false],
  ] as const) {
    const entrypoints = [...scripts(folder), ...(folder === "pages" ? appEntries : [])];
    for (const group of splitting ? entrypoints.map((entry) => [entry]) : [entrypoints]) {
      const result = await Bun.build({
        entrypoints: group,
        root: CLIENT_DIR,
        target: "browser",
        format,
        splitting,
        minify: true,
        sourcemap: "linked",
        metafile: true,
        // k.mjs's command line imports Node's modules, which no page runs.
        external: ["node:*", "*.woff2"],
        // Leaves out k.mjs's command line (see its last lines).
        define: { KUROBAKO_PAGE: "true", "process.env.NODE_ENV": '"production"' },
        // Not "chunk-": browsers may hold a 404 for those names, cached as immutable up to v0.8.28.
        naming: { entry: "[name]-[hash].[ext]", chunk: "lazy-[hash].[ext]" },
      });
      if (!result.success)
        throw new AggregateError(result.logs, "The browser's code did not build.");
      for (const output of result.outputs) {
        if (output.path.endsWith(".css")) {
          const name = nameOf(group[0] ?? "");
          // Bun puts what loads later in the entry's own: made apart, below.
          if (laterStyles.has(name)) continue;
          if (!APPS.includes(name))
            throw new Error(`Only the app's pages have styles, not ${name}.`);
          await addStyles(stylesOf(name), await output.text(), join(APP_DIR, "fonts"));
          continue;
        }
        files.set(outputName(output.path), {
          body: new Uint8Array(await output.arrayBuffer()),
          type: output.type,
        });
      }

      const outputs = result.metafile?.outputs ?? {};
      /** Dynamic imports are left out: they load later, if ever. */
      const imported = (file: string, seen = new Set<string>()) => {
        for (const { path, kind } of outputs[file]?.imports ?? []) {
          if (kind !== "import-statement" || seen.has(path)) continue;
          seen.add(path);
          imported(path, seen);
        }
        return seen;
      };
      const names = new Set(group.map(nameOf));
      for (const [file, output] of Object.entries(outputs)) {
        const name = output.entryPoint && nameOf(output.entryPoint);
        if (!name || !names.has(name) || file.endsWith(".css")) continue;
        if (manifest.files[name]) throw new Error(`Two of the client's scripts are named ${name}.`);
        manifest.files[name] = {
          file: outputName(file),
          kind,
          preload: [...imported(file)].map(outputName),
        };
      }
    }
  }

  for (const name of laterStyles) {
    const { outputs } = await Bun.build({
      entrypoints: [join(APP_DIR, "entries", `${name}.tsx`)],
      root: CLIENT_DIR,
      target: "browser",
      minify: true,
      external: ["node:*", "*.woff2", "*/here"],
    });
    const styles = outputs.find(({ path }) => path.endsWith(".css"));
    if (!styles) throw new Error(`${name} has no styles.`);
    await addStyles(stylesOf(name), await styles.text(), join(APP_DIR, "fonts"));
  }
  const text = await Bun.build({ entrypoints: [join(APP_DIR, "text.css")], minify: true });
  await addStyles(TEXT_STYLES, (await text.outputs[0]?.text()) ?? "");

  const over = pageSizes({ manifest, files }).filter((page) => page.js > PAGE_JS_BUDGET);
  if (over.length) {
    throw new Error(
      `Over the ${PAGE_JS_BUDGET} byte budget for a page's first JavaScript: ${over
        .map((page) => `${page.name} (${page.js})`)
        .join(", ")}. Load what the page does not need at once with import().`,
    );
  }

  manifest.fonts = [...fonts];
  manifest.version = versionOf(CLIENT_DIR, contentHash([...files.keys()].sort().join("\n")));
  return { manifest, files };
};
