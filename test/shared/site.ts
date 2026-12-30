// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import packageJson from "../../package.json";
import { defined, type Item } from "../support";
import type { Harness } from "./index";
import { type PublicConfig, parse, type Tools } from "./tools";

export const siteTests = (harness: Harness, tools: Tools) => {
  const { describe, test, expect, call, config, adminKey } = harness;
  const { json, sendText, shareLink, fresh } = tools;
  describe("live updates", () => {
    test("require a WebSocket upgrade", async () => {
      expect((await call(`/${fresh()}.live`)).status).toBe(426);
    });
  });

  describe("site", () => {
    test("assembles pages: bundled scripts, footer and the embedded config", async () => {
      const html = await (await call(`/${fresh()}`)).text();
      // One file with everything it imports, so nothing to preload and no import left.
      const script = html.match(/<script type="module" src="(\/\.assets\/box-[0-9a-z]+\.js)"/)?.[1];
      const response = await call(defined(script, "the namespace page's script"));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("javascript");
      expect(html).not.toContain('rel="modulepreload"');
      const code = await response.text();
      expect(code).not.toMatch(/\bfrom\s*"\.\//);
      // What it loads later (highlight.js, the QR code) is there to load.
      const later = [...code.matchAll(/import\("\.\/([^"]+\.js)"\)/g)];
      expect(later.length).toBeGreaterThan(0);
      for (const [, file] of later) {
        expect((await call(`/.assets/${defined(file, "a later file")}`)).status).toBe(200);
      }
      const styles = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
      const css = await (await call(defined(styles, "the app's stylesheet"))).text();
      const fonts = [...css.matchAll(/url\(([^)"]+\.woff2)\)/g)];
      expect(fonts).toHaveLength(2);
      for (const [, file] of fonts) {
        expect((await call(`/.assets/${defined(file, "a font")}`)).status).toBe(200);
      }
      expect(html).toContain('id="config"');
      const home = await (await call("/")).text();
      // Whole without a script, for bots: only the actions come later.
      expect(home).toContain("<h1>Kurobako</h1>");
      expect(home).toContain('<meta name="description" content="An online clipboard.');
      expect(home).toContain("Online clipboard");
      expect(home).toMatch(/<div class="side" id="side" data-box-styles="[^"]+"><\/div>/);
      expect(home).toMatch(
        /src="\/\.assets\/site-[0-9a-z]+\.js"[\s\S]*href="\/\.assets\/home-styles-[0-9a-f]+\.css"/,
      );
      expect(home).toContain(`Version ${packageJson.version}.`);
      // For scripts: a person would only see JSON.
      expect(home).not.toContain("stats.json");
      expect(home).toContain(`<strong>${config.maxItems} items</strong>`);
      // Every section of a document can be gone to.
      const protocol = await (await call("/.protocol")).text();
      const toc = defined(/<nav class="toc".*?<\/nav>/s.exec(protocol)?.[0], "the sections");
      const links = [...toc.matchAll(/href="#([^"]+)"/g)].map(([, id]) => id);
      expect(links.length).toBeGreaterThan(10);
      expect(new Set(links).size).toBe(links.length);
      for (const id of links) expect(protocol.split(`id="${id}"`)).toHaveLength(2);
      // Titles go down one level at a time: none is indented under nothing.
      const clients = await (await call("/.clients")).text();
      for (const page of [protocol, clients, await (await call("/.licenses")).text()]) {
        const main = page.slice(page.indexOf("<main"), page.indexOf('<nav class="toc"'));
        const levels = [...main.matchAll(/<h([1-6])[ >]/g)].map(([, level]) => Number(level));
        expect(levels[0]).toBe(1);
        for (const [at, level] of levels.entries()) {
          expect(level).toBeLessThanOrEqual((levels[at - 1] ?? 0) + 1);
        }
      }
      // Each of the connector's tools is explained.
      const { result } = await json<{ result: { tools: { name: string }[] } }>("/.mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });
      const listed = [...clients.matchAll(/<td><code>([a-z]+_[a-z]+)<\/code><\/td>/g)];
      expect(listed.map(([, name]) => name)).toEqual(result.tools.map(({ name }) => name));

      const embedded = html.match(
        /<script type="application\/json" id="config">(.*?)<\/script>/s,
      )?.[1];
      expect(JSON.parse(defined(embedded, "the embedded config"))).toEqual(
        await json("/.well-known/kurobako"),
      );
    });

    test("the documents and the home page are also Markdown, from the same words", async () => {
      for (const path of ["/.protocol", "/.clients", "/.licenses"]) {
        const page = await (await call(path)).text();
        expect(page).toContain(`<link rel="alternate" type="text/markdown" href="${path}.md"/>`);
        const response = await call(`${path}.md`);
        expect(response.headers.get("content-type")).toContain("text/markdown");
        const text = await response.text();
        expect(text).toMatch(/^# \w+\n/);
        const titles = [...text.replace(/^```[\s\S]*?^```/gm, "").matchAll(/^#{2,3} (.+)$/gm)];
        expect(titles.length).toBeGreaterThan(5);
        for (const [, title] of titles) expect(page).toContain(`>${title}</h`);
        // Every link inside leads somewhere.
        for (const [, href] of page.matchAll(/<a href="(\/\.[^"#]+|#[^"]+)"/g)) {
          if (href?.startsWith("#")) expect(page, href).toContain(`id="${href.slice(1)}"`);
          else expect((await call(String(href))).status, href).toBe(200);
        }
        // Nothing of the source is left in the page.
        expect(page.replace(/<(pre|code)>[\s\S]*?<\/\1>/g, "")).not.toMatch(/\*\*|\]\(|^\||```/m);
      }
      const home = await (await call("/.about.md")).text();
      expect(home).toContain("# Kurobako");
      expect(home).toContain("(/.clients.md)");
      // Each client named on the home page leads to its section.
      const front = await (await call("/")).text();
      const clients = await (await call("/.clients")).text();
      for (const section of ["curl", "k-mjs", "ksync", "mcp"]) {
        expect(front).toContain(`href="/.clients#${section}"`);
        expect(home).toContain(`(/.clients.md#${section})`);
        expect(clients).toContain(`id="${section}"`);
      }
      // The command line is found from each of them.
      expect(home).toContain("curl -O https://<site>/k.mjs");
      for (const path of ["/.protocol", "/.clients"]) {
        expect(await (await call(path)).text(), path).toContain('href="/k.mjs"');
      }
      expect(await (await call("/")).text()).toContain('href="/.about.md"');
    });

    test("search engines list the home page and the documents, never what people keep", async () => {
      const ns = fresh();
      const { id } = await parse<Item>(sendText(ns, "private words"));
      const share = await shareLink(`/${ns}/${id}/s`);
      const robots = async (path: string) => (await call(path)).headers.get("x-robots-tag");
      for (const path of ["/", "/.protocol", "/.clients", "/.licenses"]) {
        expect(await robots(path), path).toBeNull();
        expect(await (await call(path)).text(), path).not.toContain('content="noindex"');
      }
      for (const path of [
        `/${ns}`,
        `/${ns}.md`,
        `/${ns}.json`,
        `/${ns}.log`,
        `/${ns}.zip`,
        `/${ns}/1`,
        `/${ns}/1/c`,
        `/${ns}/1.json`,
        share,
        `${share}/c`,
        "/.e",
        "/.about.md",
        "/.nothing",
      ]) {
        expect(await robots(path), path).toBe("noindex");
      }
      expect(await (await call(`/${ns}`)).text()).toContain(
        '<meta name="robots" content="noindex"/>',
      );
    });

    test("controls are words: decorative marks are hidden from assistive technology", async () => {
      const ns = fresh();
      await sendText(ns, "no icons");
      for (const path of [
        "/",
        `/${ns}`,
        `/${ns}.log`,
        "/.protocol",
        "/.clients",
        "/.licenses",
        "/.share",
      ]) {
        const html = await (await call(path)).text();
        expect(html, path).not.toContain("data-icon");
        const marks = html.match(/<svg/g) ?? [];
        expect(html.match(/<svg[^>]*aria-hidden="true"/g) ?? [], path).toHaveLength(marks.length);
      }
    });

    test("installs as an app whose shares never reach the server", async () => {
      const response = await call("/manifest.webmanifest");
      expect(response.headers.get("content-type")).toContain("application/manifest+json");
      const manifest = (await response.json()) as {
        icons: { src: string; sizes: string; purpose: string }[];
      };
      expect(manifest).toMatchObject({
        start_url: "/",
        scope: "/",
        display: "standalone",
        share_target: { action: "/.share", method: "POST", enctype: "multipart/form-data" },
      });
      // Every icon is there, at the size it says, and Android gets one to shape.
      expect(manifest.icons.map((icon) => icon.purpose)).toContain("maskable");
      for (const icon of manifest.icons) {
        const image = await call(icon.src);
        expect(image.headers.get("content-type"), icon.src).toBe("image/png");
        const header = new DataView(await image.arrayBuffer());
        expect(`${header.getUint32(16)}x${header.getUint32(20)}`, icon.src).toBe(icon.sizes);
      }
      // Every page links it, and installs the Service Worker that takes shares.
      const home = await (await call("/")).text();
      expect(home).toContain('<link rel="manifest" href="/manifest.webmanifest"/>');
      // In head/site.js, every page's one classic script, before the first paint.
      expect(home).toMatch(/<script src="\/\.assets\/site-[0-9a-z]+\.js"><\/script>/);
      expect(home.match(/<script src=/g)).toHaveLength(1);
      // Without the Service Worker, a share is turned back unread.
      const form = new FormData();
      form.set("text", "never stored");
      const lost = await call("/.share", { method: "POST", body: form, redirect: "manual" });
      expect(lost.status).toBe(303);
      expect(lost.headers.get("location")).toBe("/.share?lost");
      const page = await (await call("/.share")).text();
      expect(page).toContain('id="share"');
      expect(page).toMatch(/src="\/\.assets\/share-[0-9a-z]+\.js"/);
      expect(page).toContain('<meta name="robots" content="noindex"/>');
    });

    test("offers no notifications without VAPID keys", async () => {
      const ns = fresh("nopush");
      await sendText(ns, "here");
      expect((await json<{ push: unknown }>("/.well-known/kurobako")).push).toBeNull();
      const subscribe = await call(`/${ns}.push`, { method: "POST", body: "{}" });
      expect(subscribe.status).toBe(404);
    });

    test("publishes the project and production dependency licenses separately", async () => {
      const html = await (await call("/.licenses")).text();
      expect(html).toContain("AGPL-3.0-or-later");
      expect(html).toContain("Hono");
      expect(html).toContain("Highlight.js 11.12.0");
      expect(html).toContain("uQR 0.1.3");
      expect(html).toContain("ThumbHash 0.1.1");
      expect(html).toContain("Garage 2");
      expect(html).toContain("Full MIT license and notice");
      expect(html).not.toContain("%APP_VERSION%");
    });

    test("exposes the public config the client needs", async () => {
      const body = await json<PublicConfig>("/.well-known/kurobako");
      expect(body).toMatchObject({
        base: "",
        version: expect.any(String),
        protocolUrl: "/.protocol",
        clientUrl: "/k.mjs",
        maxItems: config.maxItems,
        sendsPerMinute: config.sendsPerMinute,
        inlineTextBytes: config.inlineTextBytes,
        live: { ping: "ping" },
      });
      expect(new RegExp(body.namespace.pattern).test("alpha")).toBe(true);
    });
  });

  describe("errors", () => {
    const browser = { accept: "text/html,application/xhtml+xml,*/*;q=0.8" };
    test("are a page for a person and JSON for a client", async () => {
      for (const path of ["/a/b/c/d", `/${fresh()}/1`]) {
        const page = await call(path, { headers: browser });
        expect(page.status).toBe(404);
        expect(page.headers.get("content-type")).toContain("text/html");
        expect(page.headers.get("vary")).toContain("Accept");
        expect(page.headers.get("content-security-policy")).toContain("default-src 'self'");
        const html = await page.text();
        expect(html).toContain("<h1>Not found</h1>");
        expect(html).toContain('<a class="button" href="/">Open a box</a>');

        const client = await call(path);
        expect(client.status).toBe(404);
        expect(await client.json()).toEqual({ error: expect.any(String) });
      }
    });
  });

  describe("admin dashboard", () => {
    const login = (key: string, ip: string) =>
      call("/.admin/login", {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": ip },
        body: JSON.stringify({ key }),
      });

    test("requires the key and locks out repeated failures", async () => {
      const loggedOut = await (await call("/.admin")).text();
      expect(loggedOut).toContain("<html");
      expect(loggedOut).not.toContain('id="admin-data"');
      expect(loggedOut).toContain('<div id="dashboard" hidden="">');
      expect((await call("/.admin/overview")).status).toBe(401);

      const ip = "203.0.113.150";
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect((await login("wrong-key", ip)).status).toBe(401);
      }
      expect((await login(adminKey, ip)).status).toBe(429);

      const ok = await login(adminKey, "198.51.100.77");
      expect(ok.status).toBe(200);
      const cookie = defined(ok.headers.get("set-cookie"), "a session cookie");
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("Secure");
      expect(cookie).toContain("SameSite=Strict");
      const session = cookie.split(";", 1)[0] ?? "";
      expect((await call("/.admin/overview", { headers: { cookie: session } })).status).toBe(200);
      // Logged in, the page comes open, with what the dashboard would ask for first.
      const page = await call("/.admin", { headers: { cookie: session } });
      expect(page.headers.get("cache-control")).toBe("no-store");
      const html = await page.text();
      expect(html).toMatch(/<form id="login-form"[^>]* hidden="">/);
      const embedded = /<script type="application\/json" id="admin-data">(.*?)<\/script>/s.exec(
        html,
      )?.[1];
      expect(JSON.parse(defined(embedded, "the embedded dashboard"))).toMatchObject({
        overview: { version: expect.any(String) },
        namespaces: { items: expect.any(Array), total: expect.any(Number) },
      });
      const forged = session.replace(/\.[^.]+$/, ".forged-signature");
      expect((await call("/.admin/overview", { headers: { cookie: forged } })).status).toBe(401);
    });

    test("logs in and out from the page's own forms, with no script", async () => {
      const form = (path: string, body: Record<string, string>, ip: string) =>
        call(path, {
          method: "POST",
          redirect: "manual",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            "cf-connecting-ip": ip,
          },
          body: new URLSearchParams(body).toString(),
        });
      // Logged out, the page is its form, and loads nothing of the dashboard.
      const page = await (await call("/.admin")).text();
      expect(page).toMatch(/<form id="login-form"[^>]*method="post" action="\/\.admin\/login"/);
      expect(page).not.toMatch(/\/admin-[0-9a-z]+\.js/);

      const wrong = await form("/.admin/login", { key: "wrong-key" }, "203.0.113.160");
      expect(wrong.status).toBe(401);
      expect(await wrong.text()).toContain(
        'class="status error" role="status" aria-live="polite">Wrong key.',
      );

      const right = await form("/.admin/login", { key: adminKey }, "203.0.113.161");
      expect(right.status).toBe(303);
      expect(right.headers.get("location")).toBe("/.admin");
      const session = defined(right.headers.get("set-cookie"), "a session").split(";", 1)[0] ?? "";
      expect(await (await call("/.admin", { headers: { cookie: session } })).text()).toContain(
        'id="admin-data"',
      );

      const out = await call("/.admin/logout", {
        method: "POST",
        redirect: "manual",
        headers: { "content-type": "application/x-www-form-urlencoded", cookie: session },
      });
      expect(out.status).toBe(303);
      expect(out.headers.get("location")).toBe("/.admin");
      expect(out.headers.get("set-cookie")).toContain("kurobako_admin=;");
    });
  });
};
