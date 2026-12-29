// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Several servers, slots, base paths and private instances.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { newViewId } from "../../public/k.mjs";
import { stylesOf } from "../../src/assets";
import { routeOf, SLOT_COUNT, slotOf, slotOwners } from "../../src/domain/routing";
import { newShareToken, readShareToken, tokenSlot } from "../../src/domain/tokens";
import { startRouter } from "../../src/infrastructure/bun/router";
import { startServer } from "../../src/infrastructure/bun/server";
import { bundle } from "../../src/web/client/build";
import { TEST_ADMIN_KEY } from "../admin-key";
import { defined, type Item } from "../support";
import { config, fresh, memoryStore, nextMessage, png, useDefaultServer } from "./harness";

useDefaultServer();

describe("several servers", () => {
  const sharedBlobs = memoryStore();
  const dirs = [0, 1].map(() => mkdtempSync(join(tmpdir(), "kurobako-node-")));
  let nodes: Awaited<ReturnType<typeof startServer>>[] = [];
  let router: ReturnType<typeof startRouter>;
  let front = "";
  const via = (path: string, init?: RequestInit) => fetch(`${front}${path}`, init);
  const send = async (ns: string, text: string) =>
    (
      await via(`/${ns}`, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: text,
      })
    ).json() as Promise<Item>;
  const nodeHolding = (ns: string) =>
    dirs.findIndex((dir) => existsSync(join(dir, "namespaces", "plain", `${ns}.sqlite`)));

  beforeAll(async () => {
    nodes = await Promise.all(
      dirs.map((dataDir) =>
        startServer({
          // Every test here sends from one address.
          config: { ...config, adminKey: TEST_ADMIN_KEY, sendsPerMinute: 1000 },
          dataDir,
          blobs: sharedBlobs.store,
          port: 0,
          hostname: "127.0.0.1",
          clientIpHeader: "x-forwarded-for",
          logRequests: false,
        }),
      ),
    );
    router = startRouter({
      servers: nodes.map((node) => node.server.url.origin),
      port: 0,
      hostname: "127.0.0.1",
    });
    front = router.url.origin;
  });
  afterAll(async () => {
    await router.stop(true);
    for (const node of nodes) await node.stop();
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  test("each namespace lives on the server that owns its slot", async () => {
    const origins = nodes.map((node) => node.server.url.origin);
    const owners = slotOwners(origins);
    const names = Array.from({ length: 24 }, fresh);
    for (const ns of names) await send(ns, `in ${ns}`);
    for (const ns of names) {
      const owner = origins.indexOf(owners[slotOf({ space: "plain", name: ns })] as string);
      expect(nodeHolding(ns)).toBe(owner);
      expect(await (await via(`/${ns}/1`)).text()).toBe(`in ${ns}`);
    }
    // Both servers got some.
    expect(new Set(names.map(nodeHolding))).toEqual(new Set([0, 1]));
  });

  test("the MCP server is refused, never kept on the wrong server", async () => {
    expect((await via("/.mcp", { method: "POST", body: "{}" })).status).toBe(501);
  });

  test("share links reach the namespace's server", async () => {
    const ns = fresh();
    await send(ns, "shared across");
    const link = (await (await via(`/${ns}/1/s`)).text()).trim();
    const token = new URL(link).pathname.split("/")[2] ?? "";
    expect(tokenSlot(token)).toBe(slotOf({ space: "plain", name: ns }));
    expect(await (await via(`/.i/${token}/c`)).text()).toBe("shared across");
  });

  test("shared views route to their namespace's server", async () => {
    const ns = fresh();
    const item = await send(ns, "a view across servers");
    const created = (await (
      await via(`/${ns}.views`, {
        method: "POST",
        body: JSON.stringify({
          viewId: newViewId(),
          previousToken: null,
          entries: [{ id: item.id }],
        }),
      })
    ).json()) as { token: string; url: string };
    expect(tokenSlot(created.token)).toBe(slotOf({ space: "plain", name: ns }));
    const view = (await (await fetch(`${created.url}.json`)).json()) as Item[];
    expect(view[0]?.text).toBe("a view across servers");
  });

  test("relays live updates both ways", async () => {
    const ns = fresh();
    const socket = new WebSocket(`${front.replace("http", "ws")}/${ns}.live`);
    expect((await nextMessage(socket, "ready")).type).toBe("ready");
    const update = nextMessage(socket, "change");
    await send(ns, "live through the router");
    expect((await update).upserts[0]).toMatchObject({ text: "live through the router" });
    const pong = new Promise((resolve) =>
      socket.addEventListener("message", (event) => resolve(event.data), { once: true }),
    );
    socket.send("ping");
    expect(await pong).toBe("pong");
    socket.close();
  });

  test("adds up every server's stats", async () => {
    const each = await Promise.all(
      nodes.map(async (node) => (await fetch(`${node.server.url.origin}/.stats.json`)).json()),
    );
    const total = (await (await via("/.stats.json")).json()) as { totalItems: number };
    expect(total.totalItems).toBe(
      each.reduce((sum: number, stats) => sum + (stats as { totalItems: number }).totalItems, 0),
    );
    expect(total.totalItems).toBeGreaterThan(0);
  });

  test("passes the client's address on, and only the real one", async () => {
    // At the edge, the router ignores an address or location the client claims.
    const spoofed = fresh();
    await via(`/${spoofed}`, {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.9", "cf-ipcountry": "AQ" },
      body: "spoofed",
    });
    const spoofedLog = await fetch(
      `${nodes[nodeHolding(spoofed)]?.server.url.origin}/${spoofed}.log.json`,
    );
    expect(spoofedLog.ok).toBe(true);
    const text = await spoofedLog.text();
    expect(text).toContain("127.0.0.1");
    expect(text).not.toContain("203.0.113.9");
    expect(text).not.toContain("AQ");
  });
  test("the dashboard looks at one server at a time; logins go to the first", async () => {
    const auth = { authorization: `Bearer ${TEST_ADMIN_KEY}` };
    const names = Array.from({ length: 8 }, fresh);
    for (const ns of names) await send(ns, "listed");
    for (const index of nodes.keys()) {
      const response = await via(`/.admin/namespaces?server=${index + 1}&limit=500`, {
        headers: auth,
      });
      expect(response.headers.get("Kurobako-Server")).toBe(String(index + 1));
      expect(response.headers.get("Kurobako-Servers")).toBe("2");
      const { items } = (await response.json()) as { items: { name: string }[] };
      const listed = new Set(items.map((item) => item.name));
      for (const ns of names) expect(listed.has(ns)).toBe(nodeHolding(ns) === index);
    }
    // Out of range: the first server. Logged out: nothing said about the others.
    const outOfRange = await via("/.admin/overview?server=9", { headers: auth });
    expect(outOfRange.headers.get("Kurobako-Server")).toBe("1");
    expect((await via("/.admin/overview?server=2")).headers.get("Kurobako-Servers")).toBeNull();

    // Failed logins count on the first server, whichever one the page looks at.
    const wrong = { method: "POST", body: JSON.stringify({ key: "wrong" }) };
    for (let attempt = 0; attempt < 5; attempt += 1) await via("/.admin/login?server=2", wrong);
    expect((await via("/.admin/login", wrong)).status).toBe(429);
    const second = nodes[1]?.server.url.origin;
    const direct = await fetch(`${second}/.admin/login`, {
      ...wrong,
      headers: { "x-forwarded-for": "127.0.0.1" },
    });
    expect(direct.status).toBe(401);
  });
});

describe("slots", () => {
  test("spread evenly, and a new server takes only its share", () => {
    const three = slotOwners(["http://a:3000", "http://b:3000", "http://c:3000"]);
    const four = slotOwners(["http://a:3000", "http://b:3000", "http://c:3000", "http://d:3000"]);
    for (const server of new Set(three)) {
      const share = three.filter((owner) => owner === server).length / SLOT_COUNT;
      expect(share).toBeGreaterThan(0.3);
      expect(share).toBeLessThan(0.37);
    }
    const moved = three.filter((owner, slot) => owner !== four[slot]);
    expect(moved.length / SLOT_COUNT).toBeLessThan(0.3);
    // Every slot that moved went to the new server.
    expect(
      four.filter((owner, slot) => owner !== three[slot]).every((o) => o === "http://d:3000"),
    ).toBe(true);
  });

  test("namespaces spread over the slots", () => {
    const counts = new Array<number>(16).fill(0);
    for (let index = 0; index < 16_000; index += 1) {
      const slot = slotOf({ space: "plain", name: `name-${index}` });
      counts[slot % 16] = (counts[slot % 16] ?? 0) + 1;
    }
    for (const count of counts) expect(Math.abs(count - 1000)).toBeLessThan(150);
  });

  test("routes requests by path", () => {
    const sealed = "AAECAwQFBgcICQoLDA0ODw";
    expect(routeOf("/notes.json")).toBe(slotOf({ space: "plain", name: "notes" }));
    expect(routeOf("/notes")).toBe(routeOf("/notes/1/d"));
    expect(routeOf(`/.e/${sealed}.live`)).toBe(slotOf({ space: "sealed", name: sealed }));
    // A link made before they could be typed.
    expect(routeOf("/.i/TSabcdefghijkl.json")).toBe(1234);
    for (const slot of [0, 1234, 4095]) {
      const token = newShareToken(slot);
      expect(token).toMatch(/^[0-9a-hjkmnp-tv-z]{5}(?:-[0-9a-hjkmnp-tv-z]{5}){2}$/);
      expect(tokenSlot(token)).toBe(slot);
      expect(routeOf(`/.v/${token.toUpperCase().replaceAll("-", "")}/1/c`)).toBe(slot);
    }
    expect(readShareToken("K7M2PX9QR4TN3WD")).toBe("k7m2p-x9qr4-tn3wd");
    expect(readShareToken("oooil-x9qr4-tn3wd")).toBe("00011-x9qr4-tn3wd");
    for (const wrong of ["", "k7m2p-x9qr4-tn3w", "k7m2p-x9qr4-tn3wdd", "k7m2u-x9qr4-tn3wd"]) {
      expect(readShareToken(wrong)).toBeNull();
    }
    for (const path of [
      "/",
      "/.e",
      "/.stats.json",
      "/k.mjs",
      "/.admin/overview",
      "/.protocol",
      "/Notes",
    ]) {
      expect(routeOf(path)).toBeNull();
    }
  });
});

describe("under a base path", () => {
  const siteDir = mkdtempSync(join(tmpdir(), "kurobako-base-"));
  const workDir = mkdtempSync(join(tmpdir(), "kurobako-base-cli-"));
  let site: Awaited<ReturnType<typeof startServer>>;
  let origin = "";
  const at = (path: string, init?: RequestInit) => fetch(`${origin}${path}`, init);
  const k = async (...args: string[]) => {
    const child = Bun.spawn(
      ["bun", join(import.meta.dir, "..", "..", "public", "k.mjs"), ...args],
      {
        cwd: workDir,
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [out, error, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (code !== 0) throw new Error(error);
    return out;
  };

  beforeAll(async () => {
    site = await startServer({
      config: { ...config, basePath: "/k", adminKey: TEST_ADMIN_KEY },
      dataDir: siteDir,
      blobs: memoryStore().store,
      port: 0,
      hostname: "127.0.0.1",
      logRequests: false,
    });
    origin = site.server.url.origin;
  });
  afterAll(async () => {
    await site.stop();
    rmSync(siteDir, { recursive: true, force: true });
    rmSync(workDir, { recursive: true, force: true });
  });

  test("answers only under its path, and describes itself at the root too", async () => {
    for (const path of ["/.well-known/kurobako", "/k/.well-known/kurobako"]) {
      expect(await (await at(path)).json()).toMatchObject({
        base: "/k",
        protocolUrl: "/k/.protocol",
        clientUrl: "/k/k.mjs",
      });
    }
    const { protocolUrl, clientUrl } = (await (await at("/.well-known/kurobako")).json()) as {
      protocolUrl: string;
      clientUrl: string;
    };
    expect((await at(protocolUrl)).headers.get("content-type")).toContain("text/html");
    expect((await at("/k/.licenses")).headers.get("content-type")).toContain("text/html");
    expect(await (await at(clientUrl)).text()).toContain("export const VERSION");
    expect((await at("/notes.json")).status).toBe(404);
    expect((await at("/common.js")).status).toBe(404);
    expect((await at("/k/notes.json")).status).toBe(200);
  });

  test("pages link to their files and pages under the path", async () => {
    for (const path of ["/k", "/k/", "/k/notes", "/k/.e"]) {
      const html = await (await at(path)).text();
      const links = [...html.matchAll(/\b(?:src|href)="(\/[^"]*)"/g)].map((match) => match[1]);
      expect(links.length).toBeGreaterThan(3);
      for (const link of links) expect(link).toStartWith("/k/");
    }
    const html = await (await at("/k/notes")).text();
    const src = html.match(/<script type="module" src="(\/k\/\.assets\/box-[0-9a-z]+\.js)"/)?.[1];
    const script = await at(defined(src, "the namespace page's script"));
    expect(script.headers.get("content-type")).toContain("javascript");
    expect(script.headers.get("cache-control")).toContain("immutable");
    // What it loads later is imported by relative paths, which stay under the path.
    const later = [...(await script.text()).matchAll(/import\("\.\/([^"]+\.js)"\)/g)];
    expect(later.length).toBeGreaterThan(0);
    for (const [, file] of later) {
      expect((await at(`/k/.assets/${defined(file, "a later file")}`)).status).toBe(200);
    }
    expect((await at("/k/common.js")).status).toBe(404);
  });

  test("items and share links are under the path", async () => {
    const sent = (await (
      await at("/k/notes", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "under k",
      })
    ).json()) as Item;
    expect(await (await at(`/k/notes/${sent.id}`)).text()).toBe("under k");

    const described = (await (await at("/k/notes/1.json")).json()) as { shareUrl: string };
    expect(described.shareUrl).toStartWith(`${origin}/k/.i/`);
    expect(await (await fetch(`${described.shareUrl}/c`)).text()).toBe("under k");
    const sharePath = new URL(described.shareUrl).pathname;
    expect(await (await at(`${sharePath}.json`)).json()).toMatchObject({
      kind: "text",
      text: "under k",
    });
    expect(await (await at(sharePath)).text()).toContain(
      `href="${sharePath}.json" title="This page as JSON">.json</a>`,
    );
    const view = (await (
      await at("/k/notes.views", {
        method: "POST",
        body: JSON.stringify({
          viewId: newViewId(),
          previousToken: null,
          entries: [{ id: sent.id }],
        }),
      })
    ).json()) as { url: string };
    expect(view.url).toStartWith(`${origin}/k/.v/`);
    expect(await (await fetch(`${view.url}.json`)).json()).toMatchObject([
      { kind: "text", text: "under k" },
    ]);
    expect(await (await fetch(view.url)).text()).toContain('id="queue-data"');

    const socket = new WebSocket(`${origin.replace("http", "ws")}/k/notes.live`);
    const first = await nextMessage(socket, "ready");
    expect(first.type).toBe("ready");
    const listed = await at("/k/notes.json");
    expect(((await listed.json()) as Item[])[0]?.id).toBe(sent.id);
    expect(Number(listed.headers.get("Queue-Revision"))).toBe(first.revision);
    socket.close();
  });

  test("k.mjs -O exports a plain namespace and overwrites local names", async () => {
    const folder = mkdtempSync(join(tmpdir(), "kurobako-mirror-"));
    const script = join(import.meta.dir, "..", "..", "public", "k.mjs");
    const mirror = async () => {
      const child = Bun.spawn(["bun", script, "-O", `${origin}/k/mirror`], {
        cwd: folder,
        stdout: "pipe",
        stderr: "pipe",
      });
      const [out, error] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
      ]);
      if ((await child.exited) !== 0) throw new Error(error);
      return out;
    };
    const send = (body: string) =>
      at("/k/mirror", { method: "POST", headers: { "content-type": "text/plain" }, body });
    try {
      await send("first");
      await at("/k/mirror/shot.png", { method: "PUT", body: png });
      await mirror();
      expect(readdirSync(folder).sort()).toEqual(["first.txt", "shot.png"]);
      writeFileSync(join(folder, "first.txt"), "local edit");
      await send("second");
      const report = await mirror();
      expect(report).toContain("→ first.txt");
      expect(readdirSync(folder).sort()).toEqual(["first.txt", "second.txt", "shot.png"]);
      expect(readFileSync(join(folder, "first.txt"), "utf8")).toBe("first");
      expect(readFileSync(join(folder, "shot.png"))).toEqual(Buffer.from(png));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("the admin's session goes with the path", async () => {
    // The admin is at /.admin inside the site, here under /k.
    const login = await at("/k/.admin/login", {
      method: "POST",
      body: JSON.stringify({ key: TEST_ADMIN_KEY }),
    });
    expect(login.status).toBe(200);
    const setCookie = login.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("Path=/k/.admin");
    const cookie = setCookie.split(";")[0] ?? "";
    expect((await at("/k/.admin/overview", { headers: { cookie } })).status).toBe(200);
  });

  test("k.mjs takes the site with its path, like curl", async () => {
    const box = `${origin}/k`;
    const sealed = `${box}/.e#${encodeURIComponent(`base ${crypto.randomUUID()}`)}`;
    await k("-d", "sealed under k", `${sealed}`);
    expect(await k(`${sealed}/1`)).toBe("sealed under k");
    const link = (await k(`${sealed}/1/s`)).trim();
    expect(link).toStartWith(`${box}/.i/`);
    expect(await k(link)).toBe("sealed under k");

    // A bare namespace lists its items; one under a path is told by the server.
    writeFileSync(join(workDir, "note.txt"), "a file under k");
    await k("-T", "note.txt", `${box}/files`);
    expect(await k(`${box}/files`)).toContain("note.txt");
    expect(await k(`${box}/files/note`)).toBe("a file under k");
  });
});

describe("a private instance", () => {
  const KEY = "a private key for tests";
  const dirs = [0, 1].map(() => mkdtempSync(join(tmpdir(), "kurobako-private-")));
  const workDir = mkdtempSync(join(tmpdir(), "kurobako-private-cli-"));
  let open: Awaited<ReturnType<typeof startServer>>;
  let closed: Awaited<ReturnType<typeof startServer>>;
  const bearer = { authorization: `Bearer ${KEY}` };
  const at = (path: string, init?: RequestInit) => fetch(`${open.server.url.origin}${path}`, init);
  const k = async (args: string[], env: Record<string, string> = {}) => {
    const child = Bun.spawn(
      ["bun", join(import.meta.dir, "..", "..", "public", "k.mjs"), ...args],
      {
        cwd: workDir,
        env: { ...process.env, ...env },
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [out, error, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    return { out, error, code };
  };

  beforeAll(async () => {
    const start = (dataDir: string, publicShares: boolean) =>
      startServer({
        config: { ...config, accessKey: KEY, publicShares },
        dataDir,
        blobs: memoryStore().store,
        port: 0,
        hostname: "127.0.0.1",
        logRequests: false,
      });
    open = await start(dirs[0] as string, true);
    closed = await start(dirs[1] as string, false);
  });
  afterAll(async () => {
    await open.stop();
    await closed.stop();
    for (const dir of [...dirs, workDir]) rmSync(dir, { recursive: true, force: true });
  });

  test("turns away whoever has no key: people to the login, scripts with the reason", async () => {
    const page = await at("/notes?x=1", { headers: { accept: "text/html" }, redirect: "manual" });
    expect(page.status).toBe(302);
    expect(page.headers.get("location")).toBe(`/.login?next=${encodeURIComponent("/notes?x=1")}`);
    const api = await at("/notes.json");
    expect(api.status).toBe(401);
    expect(((await api.json()) as { error: string }).error).toContain("private");
    expect((await at("/notes", { method: "POST", body: "x" })).status).toBe(401);
    expect((await at("/.stats.json")).status).toBe(401);

    // What anyone may still see.
    expect(await (await at("/.well-known/kurobako")).json()).toMatchObject({ private: true });
    for (const path of [
      "/.login",
      "/.protocol",
      "/.clients",
      "/.licenses",
      "/.healthz",
      "/k.mjs",
      `/.assets/${defined((await bundle()).manifest.files[stylesOf("home")], "styles").file}`,
    ]) {
      expect((await at(path)).status).toBe(200);
    }
  });

  test("opens to the key: as a bearer, or through a login session", async () => {
    const sent = await at("/notes", {
      method: "POST",
      headers: { ...bearer, "content-type": "text/plain" },
      body: "mine",
    });
    expect(sent.status).toBe(201);

    expect(
      (await at("/.login", { method: "POST", body: JSON.stringify({ key: "nope" }) })).status,
    ).toBe(401);
    const login = await at("/.login", { method: "POST", body: JSON.stringify({ key: KEY }) });
    expect(login.status).toBe(200);
    const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    expect(cookie).toStartWith("kurobako_access=");
    const listed = (await (await at("/notes.json", { headers: { cookie } })).json()) as Item[];
    expect(listed.map((item) => item.text)).toEqual(["mine"]);

    // Never to another site: an open redirect would make the login a phishing tool.
    const page = await (await at("/.login?next=%2Fnotes%3Fx%3D1")).text();
    expect(page).toContain('name="next" value="/notes?x=1"');
    // Nothing can be sent yet, so its side offers nothing to send.
    expect(page).toContain('id="side" data-locked=""');
    const posted = (key: string, next: string) =>
      at("/.login", {
        method: "POST",
        redirect: "manual",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ key, next }).toString(),
      });
    const wrong = await posted("nope", "/notes");
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toContain('name="next" value="/notes"');
    const right = await posted(KEY, "/notes?x=1");
    expect(right.status).toBe(303);
    expect(right.headers.get("location")).toBe("/notes?x=1");
    expect((await posted(KEY, "//elsewhere.example")).headers.get("location")).toBe("/");

    // Live updates too: the browser sends the session with the WebSocket.
    const origin = open.server.url.origin.replace("http", "ws");
    const socket = new WebSocket(`${origin}/notes.live`, { headers: { cookie } } as never);
    expect((await nextMessage(socket, "ready")).type).toBe("ready");
    socket.close();
  });

  test("share links open for anyone, unless PUBLIC_SHARES is false", async () => {
    const link = (await (await at("/notes/1/s", { headers: bearer })).text()).trim();
    const path = new URL(link).pathname;
    expect(await (await at(`${path}/c`)).text()).toBe("mine");

    const other = closed.server.url.origin;
    await fetch(`${other}/notes`, {
      method: "POST",
      headers: { ...bearer, "content-type": "text/plain" },
      body: "kept in",
    });
    const closedLink = (
      await (await fetch(`${other}/notes/1/s`, { headers: bearer })).text()
    ).trim();
    expect((await fetch(`${other}${new URL(closedLink).pathname}/c`)).status).toBe(401);
    expect((await fetch(`${other}/.well-known/kurobako`)).status).toBe(200);
  });

  test("k.mjs sends the key from KUROBAKO_KEY", async () => {
    const box = open.server.url.origin;
    const without = await k([`${box}/notes`]);
    expect(without.code).toBe(1);
    expect(without.error).toContain("private");
    const env = { KUROBAKO_KEY: KEY };
    expect((await k([`${box}/notes`], env)).out).toContain("mine");
    const sealed = `${box}/.e#${encodeURIComponent(`private ${crypto.randomUUID()}`)}`;
    expect((await k(["-d", "secret", `${sealed}`], env)).code).toBe(0);
    expect((await k([`${sealed}/1`], env)).out).toBe("secret");
  });
});
