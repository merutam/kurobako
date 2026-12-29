// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The same command with curl on a plain box, and with k.mjs on a plain and on an encrypted one, does
// the same: the documents say so (src/web/server/documents/clients.md).
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "../../src/config";
import { startServer } from "../../src/infrastructure/bun/server";
import { memoryStore, png } from "./harness";

const K = join(import.meta.dir, "..", "..", "public", "k.mjs");
const curl = Bun.which("curl");
let server: Awaited<ReturnType<typeof startServer>>;
let cwd: string;
beforeAll(async () => {
  cwd = mkdtempSync(join(tmpdir(), "kurobako-parity-"));
  // Over one segment of an encrypted body, so that a range crosses into the next.
  const bytes = Uint8Array.from({ length: 70_000 }, (_, index) => 97 + (index % 26));
  writeFileSync(join(cwd, "photo.bin"), bytes);
  writeFileSync(join(cwd, "photo.png"), png);
  server = await startServer({
    config: loadConfig({ SENDS_PER_MINUTE: "5000", MISSES_PER_MINUTE: "5000" }),
    dataDir: mkdtempSync(join(tmpdir(), "kurobako-parity-data-")),
    blobs: memoryStore().store,
    port: 0,
    hostname: "127.0.0.1",
    logRequests: false,
  });
});
afterAll(() => server.stop());

const run = async (...command: string[]) => {
  const child = Bun.spawn(command, { cwd, stdout: "pipe", stderr: "pipe" });
  const [out, error] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return out || error;
};

/** What differs by nature: when, where, under which ID, and how it is spaced. */
const KEPT = [
  "kind",
  "name",
  "filename",
  "mime",
  "thumbhash",
  "text",
  "preview",
  "size",
  "burn",
  "readsLeft",
];
const shapeOf = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(shapeOf);
  if (!value || typeof value !== "object") return value;
  const item = value as Record<string, unknown>;
  if ("error" in item) return item.error;
  if (!("kind" in item)) return Object.keys(item).sort();
  const kept = Object.entries(item).filter(([key]) => [...KEPT, "position"].includes(key));
  return Object.fromEntries(kept.sort(([a], [b]) => a.localeCompare(b)));
};
const meaningOf = (answer: string) => {
  try {
    return shapeOf(JSON.parse(answer));
  } catch {
    return answer.trim();
  }
};

type Case = [command: (box: string) => string[], differs?: "limited"];
const CASES: Case[] = [
  [(box) => ["-d", "one", box]],
  [(box) => ["-r", "1-2", `${box}/1`]],
  [(box) => ["-r", "-2", `${box}/1/c`]],
  [(box) => ["-H", "Text-Name: notes.md", "-d", "# two", `${box}`]],
  [(box) => ["-T", "photo.bin", `${box}/`]],
  [(box) => ["-T", "photo.bin", "-H", "No-Dedup: 1", `${box}/other.bin`]],
  [(box) => ["-d", "", box]],
  [(box) => [`${box}.json`]],
  [(box) => [`${box}.json?limit=2`]],
  [(box) => [`${box}.json?summary&limit=1`]],
  [(box) => [`${box}.json?limit=0`]],
  [(box) => [`${box}/0`]],
  [(box) => [`${box}/PHOTO/c`]],
  [(box) => ["-r", "0-9", `${box}/photo.bin`]],
  [(box) => ["-r", "65530-65545", `${box}/photo.bin`]],
  [(box) => ["-r", "-5", `${box}/photo.bin`]],
  [(box) => ["-r", "69990-", `${box}/photo.bin/c`]],
  [(box) => [`${box}/other.bin.json`]],
  [(box) => [`${box}/99`]],
  [(box) => [`${box}/99.json`]],
  [(box) => ["-X", "DELETE", `${box}/99`]],
  [(box) => ["-H", 'If-Match: "2020-01-01T00:00:00.000Z"', "-d", "late", `${box}/one/e`]],
  [(box) => ["-H", 'If-Match: "2020-01-01T00:00:00.000Z"', "-d", "late", `${box}/one/n`]],
  // A name says what the text is: one with limited reads takes none, sent or given later.
  [(box) => ["-H", "Burn: 1", "-H", "Text-Name: a.md", "-d", "secret", box]],
  [(box) => ["-H", "Reads: 2", "-H", "Text-Name: a.md", "-d", "secret", box]],
  [(box) => ["-H", "Burn: 1", "-d", "secret", box]],
  [(box) => ["-d", "told", `${box}/1/n`]],
  [(box) => [`${box}/1`], "limited"],
  [(box) => [`${box}/1.json`]],
  [(box) => ["-r", "0-1", `${box}/1/c`]],
  [(box) => ["-H", "Reads: 2", "-d", "twice", box]],
  [(box) => [`${box}/1/c`]],
  [(box) => [`${box}/1`], "limited"],
  [(box) => [`${box}/1/d`]],
  [(box) => ["-d", "renamed", `${box}/1/n`]],
  [(box) => ["-X", "DELETE", `${box}/1`]],
  // An image keeps its extension, and no name is cut at a slash.
  [(box) => ["-T", "photo.png", `${box}/`]],
  [(box) => ["-d", "trip: 2026/7", `${box}/1/n`]],
  [(box) => ["-d", "holiday.jpg", `${box}/1/n`]],
  [(box) => ["-d", "../a/report:v2.pdf", `${box}/other.bin/n`]],
  // A name is kept as it is told, over the file's own: "%" that encodes nothing is itself.
  [(box) => ["-T", "photo.bin", "-H", "No-Dedup: true", "-H", "Filename: 100%.b%3Fn", `${box}/`]],
  [(box) => ["-T", "photo.png", "-H", "No-Dedup: 1", "-H", "Filename: Dr. Silva", `${box}/`]],
  [(box) => ["-T", "photo.png", "-H", "No-Dedup: 1", `${box}/a%2525%3A%20b.png`]],
  [(box) => ["-H", "Text-Name: 100% ok%21", "-d", "percent", box]],
  [(box) => ["-T", "photo.png", "-H", "Thumbhash: ?", `${box}/`]],
  [(box) => ["-T", "photo.png", "-H", "Thumbhash: %31QcSHQRnh493V4dIh4eXh1h4kJUI", `${box}/`]],
  // Six letters may be an ID; none has this one, so it is a name.
  [(box) => ["-T", "photo.bin", "-H", "No-Dedup: 1", `${box}/report`]],
  [(box) => [`${box}/report.json`]],
  [(box) => ["-d", "report two", `${box}/report/n`]],
  [(box) => ["-r", "0-9", `${box}/report`]],
  [(box) => ["-X", "DELETE", `${box}/report`]],
  [(box) => [`${box}/report`]],
  // A text's name is what was given, sent or given later, but for slashes and its length.
  [(box) => ["-H", "Text-Name: Nota%3A%20a%2Fb%3F.md", "-d", "a note", box]],
  [(box) => ["-d", "Nota: c/d?", `${box}/1/n`]],
  [(box) => ["-H", `Text-Name: ${"n".repeat(250)}`, "-d", "a long name", box]],
  [(box) => ["-d", "m".repeat(250), `${box}/1/n`]],
  // Not UTF-8: no text, and no name.
  [(box) => ["--data-binary", "@photo.png", box]],
  [(box) => ["--data-binary", "@photo.png", `${box}/1/n`]],
  [(box) => ["-H", 'If-Match: "2020"', "--data-binary", "@photo.png", `${box}/1/e`]],
  // Named so, it is itself, and not data's details.
  [(box) => ["-H", "Text-Name: data.json", "-d", '{"a":1}', box]],
  [(box) => [`${box}/data.json`]],
  [(box) => [`${box}/data.json.json`]],
  [(box) => [`${box}.json`]],
  [(box) => [`${box}.md?limit=0`]],
  [(box) => [`${box}.log.json`]],
];

test.skipIf(!curl)(
  "curl and k.mjs answer the same, on plain and on encrypted boxes",
  async () => {
    const origin = server.server.url.origin;
    for (const [command, differs] of CASES) {
      const [byCurl, plain, encrypted] = await Promise.all([
        run(curl as string, "-sS", ...command(`${origin}/by-curl`)),
        run("bun", K, ...command(`${origin}/by-k`)),
        run("bun", K, ...command(`${origin}/.e#by k`)),
      ]);
      const name = command("<box>").join(" ");
      if (differs) {
        // A page for curl, its words for k.mjs; no read is spent by any.
        expect(byCurl, name).toContain("and is then deleted.");
        expect(plain, name).toContain("then it is deleted. To open it, add /c");
        expect(encrypted, name).toBe(plain);
        continue;
      }
      expect(meaningOf(plain), `${name}, plain`).toEqual(meaningOf(byCurl));
      expect(meaningOf(encrypted), `${name}, encrypted`).toEqual(meaningOf(byCurl));
    }
  },
  60_000,
);

test("k.mjs makes a view of either kind of box, and gives the server's headers", async () => {
  const origin = server.server.url.origin;
  for (const box of [`${origin}/viewed`, `${origin}/.e#viewed`]) {
    await run("bun", K, "-H", "Reads: 2", "-d", "shown", box);
    const { url } = JSON.parse(await run("bun", K, "-X", "POST", `${box}.views`));
    // Nor does a link to it, or to a view's item, spend a read.
    const link = (await run("bun", K, `${box}/1/s`)).trim();
    for (const address of [link, `${url}/1`]) {
      expect(await run("bun", K, address)).toContain("opens 2 more times");
    }
    expect(await run("bun", K, `${link}/c`)).toBe("shown");
    await run("bun", K, "-D", "headers.txt", "-o", "box.zip", `${box}.zip`);
    expect(readFileSync(join(cwd, "headers.txt"), "utf8")).toMatch(
      /^HTTP\/1\.1 200[\s\S]*content-type: application\/zip\r\n/,
    );
  }
  expect(await run("bun", K, "-D", "-", `${origin}/.e#viewed.json`)).toContain("-D is for what");
}, 30_000);

test("k.mjs lists the views of either kind of box alike, and what they show", async () => {
  const origin = server.server.url.origin;
  const hash = "1QcSHQRnh493V4dIh4eXh1h4kJUI";
  for (const box of [`${origin}/seen`, `${origin}/.e#seen`]) {
    expect(await run("bun", K, "-X", "POST", `${box}.views`)).toContain("Nothing to share yet");
    await run("bun", K, "-H", `Thumbhash: ${hash}`, "-T", "photo.png", `${box}/`);
    const { url } = JSON.parse(await run("bun", K, "-X", "POST", `${box}.views`));
    const { views } = JSON.parse(await run("bun", K, `${box}.views`));
    expect(views).toMatchObject([{ url, active: true, items: 1 }]);
    const [address, key] = url.split("#");
    const items = await run("bun", K, `${address}.json${key ? `#${key}` : ""}`);
    expect(JSON.parse(items)).toMatchObject([{ kind: "image", thumbhash: hash }]);
  }
}, 30_000);

test("a name given to k.mjs for an encrypted item never reaches the server", async () => {
  const seen: string[] = [];
  const proxy = Bun.serve({
    port: 0,
    hostname: "127.0.0.1",
    fetch: async (request) => {
      const { pathname, search } = new URL(request.url);
      const body = await request.arrayBuffer();
      seen.push(
        `${request.url} ${JSON.stringify([...request.headers])} ${Buffer.from(body).toString("latin1")}`,
      );
      return fetch(new URL(`${pathname}${search}`, server.server.url), {
        method: request.method,
        headers: request.headers,
        body: body.byteLength ? body : undefined,
      });
    },
  });
  const box = `${proxy.url.origin}/.e#hidden names`;
  await run("bun", K, "-H", "Text-Name: segredo%20n%C2%BA1.md", "-d", "text", box);
  await run("bun", K, "-H", "Filename: segredo2.bin", "-T", "photo.bin", `${box}/`);
  const items = JSON.parse(await run("bun", K, `${box}.json?summary`));
  expect(items).toMatchObject([{ filename: "segredo2.bin" }, { name: "segredo nº1.md" }]);
  expect(seen.length).toBeGreaterThan(3);
  expect(seen.join("\n")).not.toContain("segredo");
  await proxy.stop(true);
}, 30_000);
