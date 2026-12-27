// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What each page downloads on a first visit, whole and gzipped: `bun run sizes`. It starts a server
// of its own from the current code, with nothing kept, and follows what each page's HTML asks for.
// Left out: items' contents, and what loads on use (highlight.js).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../src/config";
import { startServer } from "../src/infrastructure/bun/server";

const KINDS = ["html", "js", "css", "fonts", "icon"] as const;
type Kind = (typeof KINDS)[number];
type Size = { whole: number; gzip: number };

const ADMIN_KEY = crypto.randomUUID();
const dataDir = mkdtempSync(join(tmpdir(), "kurobako-sizes-"));
const running = await startServer({
  config: loadConfig({ ADMIN_KEY }),
  dataDir,
  // Only a short text is sent, which needs no file storage.
  blobs: { put: async () => {}, get: async () => null, delete: async () => {} },
  port: 0,
  hostname: "127.0.0.1",
  logRequests: false,
});
const { origin } = running.server.url;

const get = async (address: string | URL, init?: RequestInit) => {
  const response = await fetch(new URL(address, origin), init);
  if (!response.ok) throw new Error(`${address} answered ${response.status}.`);
  return response;
};
const sizes = new Map<string, Promise<Size & { text: string }>>();
/** Fonts are compressed already: gzip would add to them. */
const measured = (bytes: Uint8Array<ArrayBuffer>, compressed = false): Size => ({
  whole: bytes.length,
  gzip: compressed ? bytes.length : Bun.gzipSync(bytes).length,
});
const fileOf = (path: string) => {
  const known = sizes.get(path);
  if (known) return known;
  const file = get(path).then(async (response) => {
    const bytes = new Uint8Array(await response.arrayBuffer());
    return { ...measured(bytes, path.endsWith(".woff2")), text: new TextDecoder().decode(bytes) };
  });
  sizes.set(path, file);
  return file;
};

const sizeOf = async (path: string, init?: RequestInit) => {
  const total = Object.fromEntries(KINDS.map((kind) => [kind, { whole: 0, gzip: 0 }])) as Record<
    Kind,
    Size
  >;
  const add = (kind: Kind, { whole, gzip }: Size) => {
    total[kind].whole += whole;
    total[kind].gzip += gzip;
  };
  const bytes = new Uint8Array(await (await get(path, init)).arrayBuffer());
  add("html", measured(bytes));
  const html = new TextDecoder().decode(bytes);
  const all = (pattern: RegExp) => new Set([...html.matchAll(pattern)].map(([, url = ""]) => url));
  // A chunk is asked for twice, ahead and by who imports it, and comes once.
  for (const url of all(/<(?:script[^>]* src|link rel="modulepreload" href)="([^"]+)"/g)) {
    add("js", await fileOf(url));
  }
  const fonts = new Set<string>();
  for (const url of all(/<link rel="stylesheet" href="([^"]+)"/g)) {
    const styles = await fileOf(url);
    add("css", styles);
    for (const [, font = ""] of styles.text.matchAll(/url\("?([^)"]+\.woff2)"?\)/g)) {
      fonts.add(new URL(font, new URL(url, origin)).pathname);
    }
  }
  for (const url of fonts) add("fonts", await fileOf(url));
  for (const url of all(/<link rel="icon" href="([^"]+\.svg)"/g)) add("icon", await fileOf(url));
  return total;
};

try {
  await get("/sizes", {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: "a short text",
  });
  const item = new URL((await (await get("/sizes/1/s")).text()).trim()).pathname;
  const { url: view } = (await (
    await get("/sizes.views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        viewId: "abcdefghijklmnopqrstuA",
        previousToken: null,
        entries: ((await (await get("/sizes.json")).json()) as { id: string }[]).map(({ id }) => ({
          id,
        })),
      }),
    })
  ).json()) as { url: string };

  // The dashboard, not the login before it.
  // The server says who logs in: not here.
  console.info = () => {};
  const login = await fetch(new URL("/.admin/login", origin), {
    method: "POST",
    headers: { Origin: origin },
    body: new URLSearchParams({ key: ADMIN_KEY }),
    redirect: "manual",
  });
  const cookie = login.headers.get("set-cookie")?.split(";", 1)[0];
  if (!cookie) throw new Error(`The admin's login answered ${login.status}.`);

  const pages: [name: string, path: string, init?: RequestInit][] = [
    ["/", "/"],
    ["/<box>", "/sizes"],
    ["/.e#<name>", "/.e"],
    ["/.v/<token>", view],
    ["/.i/<token>", item],
    ["/<box>.log", "/sizes.log"],
    ["/.share", "/.share"],
    ["/.clients", "/.clients"],
    ["/.protocol", "/.protocol"],
    ["/.licenses", "/.licenses"],
    ["/.admin", "/.admin", { headers: { Cookie: cookie } }],
  ];
  const kB = (bytes: number) => (bytes / 1000).toFixed(1);
  const pair = ({ whole, gzip }: Size) => `${kB(whole)} / ${kB(gzip)}`.padStart(14);
  console.log("First visit, in kB: whole / gzip\n");
  console.log(
    ["page".padEnd(13), ...["total", ...KINDS].map((name) => name.padStart(14))].join(""),
  );
  for (const [name, path, init] of pages) {
    const total = await sizeOf(path, init);
    const sum = Object.values(total).reduce(
      (so, one) => ({ whole: so.whole + one.whole, gzip: so.gzip + one.gzip }),
      { whole: 0, gzip: 0 },
    );
    console.log(name.padEnd(13) + [sum, ...KINDS.map((kind) => total[kind])].map(pair).join(""));
  }
} finally {
  await running.stop();
  rmSync(dataDir, { recursive: true, force: true });
}
// The server's timers would keep it open.
process.exit();
