// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors
//
// What starts with "/." is the server's (domain/routing.ts). A namespace's name has no dot, so what
// is about it is a suffix of its address, and what is under it is an item:
//
//   GET    /<ns>              the page
//   GET    /<ns>.json         the queue as JSON; .md as Markdown
//   POST   /<ns>              sends an item
//   PUT    /<ns>/<name>       sends a file under that name (`curl -T file /<ns>/`)
//   GET    /<ns>/<item>       its contents (/c too); /d downloads it. One with limited
//                             reads opens only by /c and /d
//   GET    /<ns>/<item>.json  its details and a share link
//   GET    /<ns>/<item>/s     a share link, as text (POST too)
//   POST   /<ns>/<item>/e     replaces a text
//   POST   /<ns>/<item>/n     renames it
//   DELETE /<ns>/<item>       deletes it
//   GET    /<ns>.log          who opened it; .log.json for JSON
//   GET    /<ns>.live         a WebSocket with every change
//
// /.mcp offers plain namespaces to assistants (http/mcp.ts).
// Encrypted namespaces live at /.e/<id>. <item> is a position (1 is the newest, 0 the
// oldest), an ID or a name.
import { Hono } from "hono";
import type { WebAssets } from "./assets";
import type { AppConfig } from "./config";
import { DomainError } from "./domain/errors";
import { logError } from "./domain/log";
import { ADMIN_PATH, INDEXED_PATHS, sitePath } from "./domain/routing";
import { accessGuard, accessRoutes } from "./http/access";
import { adminGuard, adminRoutes } from "./http/admin";
import { archiveRoutes } from "./http/archives";
import { createContents } from "./http/contents";
import { type AppContext, type AppEnv, createContext, jsonError } from "./http/context";
import { itemRoutes } from "./http/items";
import { mcpRoutes } from "./http/mcp";
import { missLimit } from "./http/misses";
import { namespaceRoutes } from "./http/namespaces";
import { shareRoutes } from "./http/shares";
import { siteRoutes } from "./http/site";
import { createUploads } from "./http/uploads";
import { viewRoutes } from "./http/views";
import type { Platform } from "./infrastructure/platform";
import { renderPage, type SiteView } from "./web/server/components/layout";
import { ErrorPage } from "./web/server/error";

export type { AppEnv };

/** A person following a link or typing an address, not curl or a page's fetch (they take anything). */
const wantsPage = (c: AppContext) =>
  c.req.method === "GET" && /\btext\/html\b/.test(c.req.header("accept") ?? "");

/** The error a client gets as JSON, as a page. */
const errorPage = async (site: SiteView, response: Response) => {
  const { error } = (await response.json()) as { error?: unknown };
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  headers.set("Content-Type", "text/html; charset=UTF-8");
  headers.set("Cache-Control", "no-store");
  headers.append("Vary", "Accept");
  const page = ErrorPage({ site, status: response.status, message: String(error ?? "Error.") });
  return new Response(renderPage(page), { status: response.status, headers });
};

/** Requests outside the base path match nothing. */
const OUTSIDE = "/\0";

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy":
    "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};

export const createApp = (config: AppConfig, assets: WebAssets, platform: Platform) => {
  // Routes are written from the site's root: base path and trailing slash are stripped here.
  const app = new Hono<AppEnv>({
    getPath: (request) => sitePath(config.basePath, new URL(request.url).pathname) ?? OUTSIDE,
  });
  const api = createContext(config, assets, platform);

  app.use("*", async (c, next) => {
    await next();
    // A WebSocket upgrade response cannot carry or change headers.
    if (c.res.status === 101) return;
    const failed = c.res.status >= 400 && c.res.headers.get("content-type")?.includes("json");
    const response =
      failed && wantsPage(c)
        ? await errorPage(api.siteView, c.res)
        : new Response(c.res.body, c.res);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (!response.headers.has(name)) response.headers.set(name, value);
    }
    if (!INDEXED_PATHS.includes(c.req.path)) response.headers.set("X-Robots-Tag", "noindex");
    // Its body is dropped after this, and Bun would then say it has 0 bytes. What streams (files,
    // backups) says its own size: the rest is short and already here.
    if (c.req.method === "HEAD" && response.body && !response.headers.has("content-length")) {
      const { byteLength } = await response.clone().arrayBuffer();
      response.headers.set("Content-Length", String(byteLength));
    }
    c.res = response;
  });

  // Middleware first, then fixed paths, items last: an item can have any name.
  // A private instance turns away whoever has no session before anything else.
  if (config.accessKey) app.use(accessGuard(api, config.accessKey));
  app.use(missLimit(api));
  // On /.admin/*, so it guards the admin backups in archives.ts too.
  if (config.adminKey) app.use(`${ADMIN_PATH}/*`, adminGuard(api, config.adminKey));

  const contents = createContents(api);
  const uploads = createUploads(api);
  if (config.accessKey) app.route("/", accessRoutes(api, config.accessKey));
  app.route("/", siteRoutes(api));
  app.route("/", mcpRoutes(api, uploads));
  if (config.adminKey) app.route("/", adminRoutes(api, config.adminKey));
  app.route("/", shareRoutes(api, contents));
  app.route("/", viewRoutes(api, contents));
  app.route("/", archiveRoutes(api));
  app.route("/", namespaceRoutes(api, uploads));
  app.route("/", itemRoutes(api, contents, uploads));

  app.notFound((c) => jsonError(c, 404, "Not found."));
  app.onError((error, c) => {
    if (error instanceof DomainError) return jsonError(c, error.status, error.message);
    logError("Request failed", error, { method: c.req.method, path: c.req.path });
    return jsonError(c, 500, "Internal error.");
  });

  return app;
};
