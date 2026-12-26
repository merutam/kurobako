// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// What screens.spec.ts takes pictures of: boxes that are the same every time. The clock stands
// still, what is drawn by chance (IDs, tokens) comes out the same, and nobody's visit is logged
// but the seeds' own. Those tests only look: whoever writes here changes the others' pictures.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import type { BlobStore } from "../../src/domain/host";
import {
  ADMIN_KEY,
  type Links,
  SECRET,
  STILL,
  STILL_ADMIN,
  STILL_LINKS,
  STILL_NOW,
} from "./shared";

const RealDate = Date;
let now = STILL_NOW;
globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, as) => Reflect.construct(target, args.length ? args : [now], as),
  get: (target, name) => (name === "now" ? () => now : Reflect.get(target, name)),
});
let seed = 7;
const nextByte = () => {
  seed = (seed * 16_807) % 2_147_483_647;
  return seed & 255;
};
crypto.getRandomValues = ((array: Uint8Array | BigUint64Array) => {
  const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  for (let at = 0; at < bytes.length; at += 1) bytes[at] = nextByte();
  return array;
}) as typeof crypto.getRandomValues;

// Only now: what they read of the clock as they load is already still.
const { loadConfig } = await import("../../src/config");
const { startServer } = await import("../../src/infrastructure/bun/server");
const { openSealedSpace } = await import("../../src/sdk/k.mjs");
const { writeBundle } = await import("../../src/protocol/bundle.js");
const { AccessLog } = await import("../../src/domain/namespace/access-log");

/** The pictures' browser sends no address: it leaves no trace, whatever the order it looks in. */
const { record } = AccessLog.prototype;
AccessLog.prototype.record = function (event) {
  if (event.ip !== "unknown") record.call(this, event);
};

const dataDir = mkdtempSync(join(tmpdir(), "kurobako-still-"));
const memory = (): BlobStore => {
  const objects = new Map<string, Uint8Array<ArrayBuffer>>();
  return {
    async put(key, body) {
      objects.set(key, new Uint8Array(await new Response(body).arrayBuffer()));
    },
    async get(key, range) {
      const bytes = objects.get(key);
      if (!bytes) return null;
      const part = range ? bytes.subarray(range.offset, range.offset + range.length) : bytes;
      return { body: new Blob([part]).stream(), size: bytes.length };
    },
    async delete(keys) {
      for (const key of keys) objects.delete(key);
    },
  };
};
const start = (address: string, keys: Record<string, string>) =>
  startServer({
    config: loadConfig({ SENDS_PER_MINUTE: "100000", MISSES_PER_MINUTE: "100000", ...keys }),
    dataDir: join(dataDir, new URL(address).port),
    blobs: memory(),
    port: Number(new URL(address).port),
    hostname: "127.0.0.1",
    clientIpHeader: "x-visitor",
    logRequests: false,
  });
const running = [await start(STILL, {}), await start(STILL_ADMIN, { ADMIN_KEY })];

const PHONE = "Mozilla/5.0 (Android 16; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0";
const DESKTOP =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0 Safari/537.36";
const send = async (
  address: string,
  body?: string | Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = {},
) => {
  const response = await fetch(address, {
    method: "POST",
    headers: { "X-Visitor": "203.0.113.7", "User-Agent": DESKTOP, ...headers },
    body,
  });
  if (!response.ok) throw new Error(`${address}: ${response.status} ${await response.text()}`);
  return response;
};
/** An item lasts a day (ITEM_TTL_SECONDS): none is older. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** What follows happens this long before the pictures. */
const ago = (ms: number) => {
  now = STILL_NOW - ms;
};
const text = (box: string, contents: string, headers: Record<string, string> = {}, at = STILL) =>
  send(`${at}/${box}/new`, contents, { "Content-Type": "text/plain", ...headers });
const file = (box: string, name: string, bytes: Uint8Array<ArrayBuffer>, at = STILL) =>
  send(`${at}/${box}/new`, bytes, {
    "Content-Type": "application/octet-stream",
    "X-Filename": encodeURIComponent(name),
  });
const bytesOf = (contents: string) => new TextEncoder().encode(contents);

const crcs = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let bit = 0; bit < 8; bit += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const chunk = (type: string, data: Uint8Array) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  out.set(data, 8);
  let crc = 0xffffffff;
  for (const byte of out.subarray(4, 8 + data.length)) {
    crc = (crcs[(crc ^ byte) & 255] as number) ^ (crc >>> 8);
  }
  out.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return out;
};
/** A photo: one color over another, so that a picture of it made smaller is the same every time. */
const photo = (width: number, height: number, top: number[], bottom: number[]) => {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const color = y < height / 2 ? top : bottom;
    for (let x = 0; x < width; x += 1) rows.set(color, y * (width * 3 + 1) + 1 + x * 3);
  }
  const size = Buffer.alloc(13);
  size.writeUInt32BE(width, 0);
  size.writeUInt32BE(height, 4);
  size.set([8, 2], 8);
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", size),
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", new Uint8Array()),
    ]),
  );
};
/** Two seconds of a tone. */
const tone = () => {
  const samples = 16_000;
  const wav = Buffer.alloc(44 + samples);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8_000, 24);
  wav.writeUInt32LE(8_000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(samples, 40);
  for (let at = 0; at < samples; at += 1) wav[44 + at] = 128 + 60 * Math.sin(at / 3);
  return new Uint8Array(wav);
};
const SEA = [
  [143, 211, 232],
  [53, 80, 112],
] as const;
const SUN = [
  [247, 178, 103],
  [109, 89, 122],
] as const;

// One of each kind of item, and of each thing that can be said of one.
ago(20 * HOUR);
await file("casa", "dados.bin", new Uint8Array([1, 2, 3]));
await file("casa", "conta de luz.pdf", bytesOf("%PDF-1.4\n%%EOF\n"));
ago(11 * HOUR);
await file("casa", "recado.wav", tone());
// Named as a video, with nothing in it to play.
await file(
  "casa",
  "onda.mp4",
  new Uint8Array(
    Buffer.concat([Buffer.from([0, 0, 0, 0x14]), Buffer.from("ftypisom\0\0\0\0isom")]),
  ),
);
await file(
  "casa",
  "junto.tar",
  new Uint8Array(
    writeBundle({
      main: "leia.txt",
      entries: [
        { path: "leia.txt", type: "text/plain", text: true, bytes: bytesOf("primeiro") },
        { path: "lista.txt", type: "text/plain", text: true, bytes: bytesOf("pão, leite, café") },
      ],
    }),
  ),
);
ago(5 * HOUR);
await file("casa", "praia.png", photo(1200, 900, [...SEA[0]], [...SEA[1]]));
await file("casa", "varanda.png", photo(600, 1000, [...SUN[0]], [...SUN[1]]));
await text("casa", `# Obra da cozinha\n\n${"- medir a parede e anotar no caderno\n".repeat(400)}`, {
  "X-Text-Name": "obra.md",
});
ago(50 * MINUTE);
await text("casa", "só por uma hora", { "Expires-In": "7200" });
await text("casa", "a senha do portão é 4417", { Burn: "1" });
await text("casa", "vale por três leituras", { Reads: "3" });
await text("casa", "select nome, idade\nfrom pessoas\nwhere idade > 30 -- por enquanto", {
  "X-Text-Name": "consulta.sql",
});
await text("casa", "https://www.example.com/receitas/pao-de-queijo?porcoes=12");
ago(2 * MINUTE);
await text("casa", "wifi: girassol-42", { "User-Agent": PHONE, "X-Visitor": "198.51.100.23" });

ago(7 * HOUR);
await text("trabalho", "reunião às 15h na sala 2");
// Each picture that opens something once has its own.
for (const box of ["uma-vez-phone", "uma-vez-desktop"]) {
  await text(box, "o presente está no armário", { Burn: "1" });
}

type Listed = { id: string; kind: string; filename?: string; name?: string; preview?: string };
const listed = async (box: string, at = STILL) =>
  (await (await fetch(`${at}/${box}/ls`)).json()) as Listed[];
const items: Links["items"] = {};
for (const item of await listed("casa")) {
  const url = (await (await send(`${STILL}/casa/${item.id}/s`)).text()).trim();
  items[item.filename ?? item.name ?? item.preview ?? "opens once"] = new URL(url).pathname;
}
const viewId = "abcdefghijklmnopqrstuA";
const json = { "Content-Type": "application/json" };
const view = (await (
  await send(
    `${STILL}/casa/views`,
    JSON.stringify({
      viewId,
      previousToken: null,
      entries: (await listed("casa")).map(({ id }) => ({ id })),
    }),
    json,
  )
).json()) as { url: string };

const space = await openSealedSpace(SECRET);
const keys = { "Write-Key": space.writeKey };
const sealed = `${STILL}/e/${space.id}`;
let secretItem = "";
const entries: { id: string; envelope: string }[] = [];
for (const words of ["o cofre abre com 31-7-12", "comprar flores sem ninguém saber"]) {
  const bytes = bytesOf(words);
  const metadata = { kind: "text", title: words, size: bytes.byteLength };
  const { header, body, keyText } = await space.sealItem(bytes, metadata);
  const sent = await send(`${sealed}/new`, new Uint8Array(await new Response(body).arrayBuffer()), {
    ...keys,
    "X-Sealed-Metadata": header,
  });
  const { id } = (await sent.json()) as { id: string };
  const link = (await (await send(`${sealed}/${id}/s`, undefined, keys)).text()).trim();
  secretItem = `${new URL(link).pathname}#${keyText}`;
  // The newest first, as the box has them.
  entries.unshift({ id, envelope: await space.sealViewEntry(viewId, keyText) });
}
const secretView = (await (
  await send(`${sealed}/views`, JSON.stringify({ viewId, previousToken: null, entries }), {
    ...json,
    ...keys,
  })
).json()) as { url: string };

for (const [box, hours] of [
  ["escola", 19],
  ["receitas", 6],
  ["casa", 1],
] as const) {
  ago(hours * HOUR);
  await text(box, `algo em ${box}`, {}, STILL_ADMIN);
  await file(box, `${box}.png`, photo(300, 200, [...SEA[0]], [...SEA[1]]), STILL_ADMIN);
}
now = STILL_NOW;

const links: Links = {
  items,
  view: view.url,
  secretItem,
  secretView: `${secretView.url}#${await space.viewKey(viewId)}`,
};
// Answers once everything above is there: the tests wait for it (playwright.config.ts).
const told = Bun.serve({
  port: Number(new URL(STILL_LINKS).port),
  hostname: "127.0.0.1",
  fetch: () => Response.json(links),
});
process.on("SIGTERM", async () => {
  await told.stop(true);
  await Promise.all(running.map((server) => server.stop()));
  rmSync(dataDir, { recursive: true, force: true });
  process.exit(0);
});
