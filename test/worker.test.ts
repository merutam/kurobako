// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import {
  createExecutionContext,
  runDurableObjectAlarm,
  runInDurableObject,
  waitOnExecutionContext,
} from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, test } from "vitest";
import { ASSETS_PATH, FIXED_FILES, ICON_FILES, MANIFEST_FILE, type Manifest } from "../src/assets";
import { loadConfig } from "../src/config";
import type { AccessLogEntry } from "../src/domain/visits";
import { CLOUDFLARE_LIMITS } from "../src/infrastructure/cloudflare/limits";
import { HUB_NAME, visitHeader } from "../src/infrastructure/cloudflare/objects";
import worker from "../src/infrastructure/cloudflare/worker";
import { TEST_ADMIN_KEY } from "./admin-key";
import { sharedTests } from "./shared/index";
import { defined, type FileItem, type Item, type LiveMessage } from "./support";

const ORIGIN = "https://kurobako.test";
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Browsers and curl send it as Content-Length. */
const bodyLength = (body: RequestInit["body"]) =>
  typeof body === "string"
    ? new TextEncoder().encode(body).byteLength
    : body instanceof Uint8Array || body instanceof ArrayBuffer
      ? body.byteLength
      : null;

/** Waits for background work (stats, logs), so assertions see it done. */
const call = async (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers);
  const length = bodyLength(init?.body);
  if (length !== null && !headers.has("content-length"))
    headers.set("content-length", String(length));
  // So the per-IP send limit only applies where a test means it to.
  if (!headers.has("cf-connecting-ip")) {
    const [a, b] = crypto.getRandomValues(new Uint8Array(2));
    headers.set("cf-connecting-ip", `198.18.${a}.${b}`);
  }
  init = { ...init, headers };
  const ctx = createExecutionContext();
  const response = await worker.fetch(
    new Request(`${ORIGIN}${path}`, init) as Request<unknown, IncomingRequestCfProperties>,
    env,
    ctx,
  );
  // As a browser would: some background work waits for the response to be streamed out.
  if (response.webSocket) {
    await waitOnExecutionContext(ctx);
    return response;
  }
  const body = await response.arrayBuffer();
  await waitOnExecutionContext(ctx);
  return new Response(response.status === 204 ? null : body, response);
};
const json = async <T = unknown>(path: string, init?: RequestInit) =>
  (await call(path, init)).json<T>();
const sendText = (namespace: string, text: string, headers: Record<string, string> = {}) =>
  call(`/${namespace}/new`, {
    method: "POST",
    headers: { "content-type": "text/plain; charset=utf-8", ...headers },
    body: text,
  });

type PublicConfig = { namespace: { pattern: string; reserved: string[] } };

/** Storage is shared within this file, so every test uses fresh namespaces. */
const fresh = (prefix = "t") => `${prefix}${crypto.randomUUID().slice(0, 8)}`;
/** Read directly: /stats.json caches them. */
const stats = () => env.HUB.getByName(HUB_NAME).stats();
const emptied = async (namespace: string) => {
  const item = await (await sendText(namespace, "gone soon")).json<Item>();
  await call(`/${namespace}/${item.id}`, { method: "DELETE" });
};

// Everything that holds on every platform, through this Worker.
sharedTests({
  describe,
  test,
  expect,
  call,
  storedFiles: async (prefix) =>
    (await env.BUCKET.list({ prefix })).objects.map((object) => object.key),
  config: loadConfig(env, CLOUDFLARE_LIMITS),
  // Cloudflare's limiter windows turn with the clock for every key at once:
  // a limit spent across the turn is never reached, so tests start with time to spare.
  limitWindow: async () => {
    const left = 60_000 - (Date.now() % 60_000);
    if (left < 10_000) await new Promise((resolve) => setTimeout(resolve, left + 250));
  },
  origin: ORIGIN,
  adminKey: TEST_ADMIN_KEY,
});

describe("plain namespaces", () => {
  test("rejects bodies over the limit and files without a length", async () => {
    const { maxTextBytes, maxFileBytes } = loadConfig(env, CLOUDFLARE_LIMITS);
    expect((await sendText(fresh(), "x".repeat(maxTextBytes + 1))).status).toBe(413);
    const tooBig = await call(`/${fresh()}/new`, {
      method: "POST",
      headers: { "content-length": String(maxFileBytes + 1) },
      body: png,
    });
    expect(tooBig.status).toBe(413);

    const ctx = createExecutionContext();
    const unknownLength = await worker.fetch(
      new Request(`${ORIGIN}/${fresh()}/new`, {
        method: "POST",
        body: new Blob([png]).stream(),
      }) as Request<unknown, IncomingRequestCfProperties>,
      env,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    expect(unknownLength.status).toBe(411);
  });

  test("expires items through the namespace alarm", async () => {
    const ns = fresh();
    await json(`/${ns}/new`, { method: "POST", body: png });
    const stub = env.NAMESPACES.getByName(`plain:${ns}`);
    await runInDurableObject(stub, (_instance, state) => {
      state.storage.sql.exec("UPDATE items SET expires_at = ?", Date.now() - 1);
    });
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await json<Item[]>(`/${ns}/ls`)).toEqual([]);
    expect((await env.BUCKET.list({ prefix: `plain/${ns}/` })).objects).toHaveLength(0);
  });
});

describe("empty namespace cleanup", () => {
  const auth = { authorization: `Bearer ${TEST_ADMIN_KEY}` };
  const listed = async (ns: string) =>
    (await json<{ total: number }>(`/k/a/namespaces?q=${ns}`, { headers: auth })).total;
  const storedRows = (ns: string) =>
    runInDurableObject(
      env.NAMESPACES.getByName(`plain:${ns}`),
      (_instance, state) =>
        state.storage.sql
          .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
          .toArray().length,
    );

  test("opening, listing or watching a namespace stores nothing, as with bots", async () => {
    const ns = fresh("bot");
    await call(`/${ns}`, { headers: { "cf-connecting-ip": "192.0.2.50" } });
    await call(`/${ns}/ls`, { headers: { "cf-connecting-ip": "192.0.2.50" } });
    expect(await json<AccessLogEntry[]>(`/${ns}/log.json`)).toEqual([]);
    const live = await call(`/${ns}/live`, { headers: { upgrade: "websocket" } });
    const socket = defined(live.webSocket, "a WebSocket");
    socket.accept();
    socket.close(1000);

    expect(await listed(ns)).toBe(0);
    expect(await storedRows(ns)).toBe(0);
  });

  test("deletes a namespace an hour after its last item", async () => {
    const ns = fresh("empty");
    await emptied(ns);
    expect(await listed(ns)).toBe(1);

    const stub = env.NAMESPACES.getByName(`plain:${ns}`);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await listed(ns)).toBe(0);
    expect(await storedRows(ns)).toBe(0);
    // It works again afterwards, from scratch.
    expect(await json<Item[]>(`/${ns}/ls`)).toEqual([]);
    expect((await sendText(ns, "back")).status).toBe(201);
  });

  test("keeps namespaces with items, and waits again once the last one expires", async () => {
    const ns = fresh("kept");
    await sendText(ns, "still here");
    const stub = env.NAMESPACES.getByName(`plain:${ns}`);
    // The alarm is the item's expiry, which has not come yet.
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await json<Item[]>(`/${ns}/ls`)).toHaveLength(1);

    await runInDurableObject(stub, (_instance, state) => {
      state.storage.sql.exec("UPDATE items SET expires_at = ?", Date.now() - 1);
    });
    // Expiry empties it; the cleanup is only scheduled, not done.
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await listed(ns)).toBe(1);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await listed(ns)).toBe(0);
  });

  test("the hub's sweep cleans up empty namespaces that lost their alarm", async () => {
    const ns = fresh("old");
    await emptied(ns);
    const stub = env.NAMESPACES.getByName(`plain:${ns}`);
    // Like namespaces created before cleanups existed: no alarm, empty for long.
    await runInDurableObject(stub, (_instance, state) => state.storage.deleteAlarm());
    const hub = env.HUB.getByName(HUB_NAME);
    await runInDurableObject(hub, (_instance, state) => {
      state.storage.sql.exec("UPDATE namespaces SET updated_at = 0 WHERE name = ?", ns);
    });

    expect(await runDurableObjectAlarm(hub)).toBe(true);
    expect(await listed(ns)).toBe(0);
    expect(await storedRows(ns)).toBe(0);
  });

  test("waits while someone has the namespace open", async () => {
    const ns = fresh("open");
    await emptied(ns);
    const response = await call(`/${ns}/live`, { headers: { upgrade: "websocket" } });
    const socket = defined(response.webSocket, "a WebSocket");
    socket.accept();
    const stub = env.NAMESPACES.getByName(`plain:${ns}`);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    expect(await listed(ns)).toBe(1);
    socket.close(1000);
  });
});

describe("access logs", () => {
  test("a live upgrade's visit crosses in ASCII, accents and all", () => {
    const visit = {
      ip: "127.0.0.1",
      lastMethod: "GET",
      lastPath: "/casa/live",
      userAgent: "test 😀",
      country: "BR",
      region: "Minas Gerais",
      city: "João Monlevade",
    };
    expect(visitHeader(visit)).toMatch(/^[ -~]+$/);
    expect(JSON.parse(visitHeader(visit))).toEqual(visit);
  });

  test("keeps entries as long as the namespace exists, with no time limit", async () => {
    const ns = fresh("log");
    await sendText(ns, "here", { "cf-connecting-ip": "192.0.2.77" });
    await runInDurableObject(env.NAMESPACES.getByName(`plain:${ns}`), (_instance, state) => {
      state.storage.sql.exec("UPDATE access_log SET last_seen = 0");
    });
    await call(`/${ns}/ls`, { headers: { "cf-connecting-ip": "192.0.2.78" } });

    const ips = (await json<AccessLogEntry[]>(`/${ns}/log.json`)).map((entry) => entry.ip);
    expect(ips).toEqual(expect.arrayContaining(["192.0.2.77", "192.0.2.78"]));
    const page = await (await call(`/${ns}/log`)).text();
    expect(page).not.toMatch(/last \d+ day/);
  });
});

describe("files in R2", () => {
  test("stores each file with its type and streams it back", async () => {
    const ns = fresh();
    const image = await json<FileItem>(`/${ns}/new`, { method: "POST", body: png });
    const [stored] = (await env.BUCKET.list({ prefix: `plain/${ns}/`, include: ["httpMetadata"] }))
      .objects;
    const object = defined(stored, "the stored file");
    expect(object?.httpMetadata?.contentType).toBe("image/png");
    const download = await call(`/${ns}/${image.id}/d`);
    expect(download.headers.get("content-length")).toBe(String(png.byteLength));
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(png);
  });
});

describe("hub housekeeping", () => {
  test("prunes visitors after a day and activity after a week, on its alarm", async () => {
    const hub = env.HUB.getByName(HUB_NAME);
    await call("/", { headers: { "cf-connecting-ip": "198.51.100.250" } });
    await runInDurableObject(hub, (_instance, state) => {
      const old = Date.now() - 2 * 24 * 60 * 60 * 1000;
      state.storage.sql.exec(
        "INSERT OR REPLACE INTO visitors VALUES ('192.0.2.250', 'BR', ?)",
        old,
      );
      state.storage.sql.exec(
        "INSERT OR REPLACE INTO activity VALUES ('2000-01-01', 'sentText', 5)",
      );
    });
    expect(await runDurableObjectAlarm(hub)).toBe(true);
    const left = await runInDurableObject(hub, (_instance, state) => ({
      old: state.storage.sql.exec("SELECT 1 FROM visitors WHERE ip = '192.0.2.250'").toArray()
        .length,
      recent: state.storage.sql.exec("SELECT 1 FROM visitors WHERE ip = '198.51.100.250'").toArray()
        .length,
      ancient: state.storage.sql.exec("SELECT 1 FROM activity WHERE day = '2000-01-01'").toArray()
        .length,
    }));
    expect(left).toEqual({ old: 0, recent: 1, ancient: 0 });
  });
});

describe("live updates", () => {
  const watch = async (ns: string) => {
    const response = await call(`/${ns}/live`, { headers: { upgrade: "websocket" } });
    expect(response.status).toBe(101);
    const socket = defined(response.webSocket, "a WebSocket");
    const changes: Extract<LiveMessage, { type: "change" }>[] = [];
    const ready: number[] = [];
    const viewers: number[] = [];
    let notify = () => {};
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data as string) as LiveMessage;
      if (message.type === "change") changes.push(message);
      else if (message.type === "ready") ready.push(message.revision);
      else viewers.push(message.count);
      notify();
    });
    socket.accept();
    const until = async (done: () => boolean) => {
      while (!done()) await new Promise<void>((resolve) => (notify = resolve));
    };
    return { socket, changes, ready, viewers, until };
  };

  test("sends readiness without the queue, then only deltas", async () => {
    const ns = fresh();
    const live = await watch(ns);
    await live.until(() => live.ready.length >= 1);
    expect(live.ready[0]).toBe(0);
    await sendText(ns, "live");
    await live.until(() => live.changes.length >= 1);
    expect(live.changes[0]?.upserts).toMatchObject([{ kind: "text", text: "live" }]);
    expect(live.changes[0]?.revision).toBe(1);

    const connected = (await stats()).liveConnections;
    live.socket.close(1000);
    let after = connected;
    for (let attempt = 0; attempt < 50 && after === connected; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 20));
      after = (await stats()).liveConnections;
    }
    expect(after).toBe(connected - 1);
  });

  test("every viewer hears how many pages are open", async () => {
    const ns = fresh("viewers");
    const first = await watch(ns);
    await first.until(() => first.viewers.at(-1) === 1);
    const second = await watch(ns);
    await first.until(() => first.viewers.at(-1) === 2);
    await second.until(() => second.viewers.at(-1) === 2);
    second.socket.close(1000);
    await first.until(() => first.viewers.at(-1) === 1);
    first.socket.close(1000);
  });

  test("a device waiting on a namespace that does not exist yet gets its first item", async () => {
    const ns = fresh("wait");
    const live = await watch(ns);
    await live.until(() => live.ready.length >= 1);
    expect(live.ready[0]).toBe(0);

    await sendText(ns, "first one");
    await live.until(() => live.changes.length >= 1);
    expect(live.changes[0]?.upserts).toMatchObject([{ kind: "text", text: "first one" }]);
    live.socket.close(1000);
  });
});

describe("site", () => {
  test("leaves scripts and styles to Workers Static Assets", async () => {
    // In production these never reach the Worker.
    const manifest = (await (
      await env.ASSETS.fetch(`https://assets.invalid${ASSETS_PATH}/${MANIFEST_FILE}`)
    ).json()) as Manifest;
    const files = Object.values(manifest.files).flatMap(({ file, preload }) => [file, ...preload]);
    for (const file of new Set(files)) {
      const response = await env.ASSETS.fetch(`https://assets.invalid${ASSETS_PATH}/${file}`);
      expect(response.status, file).toBe(200);
    }
    for (const path of [...FIXED_FILES, ...ICON_FILES]) {
      expect((await env.ASSETS.fetch(`https://assets.invalid/${path}`)).status, path).toBe(200);
    }
    // Asked for mid-deploy, before the file is out: a browser that kept the answer would never ask again.
    const missing = await call(`${ASSETS_PATH}/lazy-missing.js`);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("cache-control")).toBe("no-store");
    // The browser's sources are not served.
    expect((await env.ASSETS.fetch("https://assets.invalid/common.js")).status).toBe(404);
  });

  test("serves system routes under /k and keeps that name from becoming a namespace", async () => {
    const page = await (await call("/k/protocol")).text();
    // The spec must match the code browsers run.
    const sealed = await (await env.ASSETS.fetch("https://assets.invalid/k.mjs")).text();
    const salt = sealed.match(/PROTOCOL_SALT = "([^"]+)"/)?.[1];
    const iterations = Number(
      sealed.match(/PBKDF2_ITERATIONS = ([\d_]+)/)?.[1]?.replaceAll("_", ""),
    );
    expect(page).toContain(defined(salt, "the salt in k.mjs"));
    expect(page).toContain(iterations.toLocaleString("en-US"));
    expect(page).not.toContain("%APP_VERSION%");
    expect(await json("/k/healthz")).toEqual({ ok: true });
    expect((await call("/k/ls")).status).toBe(404);
    expect((await json<PublicConfig>("/.well-known/kurobako")).namespace.reserved).toEqual([
      "e",
      "i",
      "k",
      "v",
    ]);
    expect((await call("/protocol")).status).toBe(200);
    expect((await call("/healthz")).status).toBe(200);
  });

  test("public stats count activity without naming namespaces or visitors", async () => {
    const before = await stats();
    const ns = fresh("stats");
    // Visitors are counted on page views, not on API calls.
    await call(`/${ns}`, {
      headers: { "cf-connecting-ip": "203.0.113.201", "cf-ipcountry": "BR" },
    });
    await call(`/${ns}/ls`, { headers: { "cf-connecting-ip": "203.0.113.202" } });
    await sendText(ns, "just once", { burn: "1" });
    await call(`/${ns}/new`, { method: "POST", body: "a file" });
    const burn = (await json<Item[]>(`/${ns}/ls`)).find((item) => item.burn);
    await call(`/${ns}/${defined(burn, "the burn-after-reading item").id}`);

    const after = await stats();
    expect(after.sentToday - before.sentToday).toBe(2);
    expect(after.openedOnceLast7Days - before.openedOnceLast7Days).toBe(1);
    expect(after.totalItems - before.totalItems).toBe(1);
    expect(after.visitorsLast24h - before.visitorsLast24h).toBe(1);
    expect(after.topCountriesLast24h.some((entry) => entry.country === "BR")).toBe(true);

    const published = await (await call("/stats.json")).text();
    expect(published).not.toContain(ns);
    expect(published).not.toContain("203.0.113");
  });
});

describe("config", () => {
  test("disables the admin without a key and refuses short keys", () => {
    expect(loadConfig({}, CLOUDFLARE_LIMITS).adminKey).toBeNull();
    expect(() => loadConfig({ ADMIN_KEY: "short" }, CLOUDFLARE_LIMITS)).toThrow(/at least/);
    expect(loadConfig({ ADMIN_KEY: TEST_ADMIN_KEY }, CLOUDFLARE_LIMITS).adminKey).toBe(
      TEST_ADMIN_KEY,
    );
    // Cloudflare's own limits cap the sizes.
    expect(() => loadConfig({ MAX_FILE_BYTES: "200000000" }, CLOUDFLARE_LIMITS)).toThrow(
      /MAX_FILE_BYTES/,
    );
    expect(() => loadConfig({ MAX_TEXT_BYTES: "200000000" }, CLOUDFLARE_LIMITS)).toThrow(
      /MAX_TEXT_BYTES/,
    );
    expect(() => loadConfig({ INLINE_TEXT_BYTES: "2000000" }, CLOUDFLARE_LIMITS)).toThrow(
      /INLINE_TEXT_BYTES/,
    );
  });
});

describe("admin dashboard", () => {
  const auth = { authorization: `Bearer ${TEST_ADMIN_KEY}` };
  test("shows storage and namespaces, paged, and links to the logs", async () => {
    const ns = fresh("adm");
    await emptied(ns);
    for (let index = 0; index < 3; index += 1) await sendText(fresh(`${ns}-`), "x");

    type NamespacesPage = { total: number; items: { name: string; items: number }[] };
    const namespaces = await json<NamespacesPage>(`/k/a/namespaces?q=${ns}&limit=2`, {
      headers: auth,
    });
    expect(namespaces).toMatchObject({ total: 4, limit: 2 });
    expect(namespaces.items).toHaveLength(2);
    const exact = await json<NamespacesPage>(`/k/a/namespaces?q=${ns}&limit=500`, {
      headers: auth,
    });
    expect(exact.items).toContainEqual({ name: ns, items: 0 });

    const overview = await json<{ namespaces: { count: number }; logsUrl: string | null }>(
      "/k/a/overview",
      { headers: auth },
    );
    expect(overview.namespaces.count).toBeGreaterThanOrEqual(4);
    expect(overview.logsUrl).toContain("observability");
    for (const gone of ["traces", "errors", "logs"]) {
      expect((await call(`/k/a/${gone}`, { headers: auth })).status).toBe(404);
    }
  });
});
