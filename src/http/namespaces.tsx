// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Plain at /<name>, encrypted at /.e/<id>. What is about the namespace is a suffix of its address
// (/ns.json, /ns.log), so that anything under it (/ns/log) is an item.

import type { Next } from "hono";
import { Hono } from "hono";
import {
  type NamespaceRef,
  namespacePath,
  plainName,
  publicItem,
  type SpaceKind,
  type StoredItem,
  sealedName,
  summaryItem,
} from "../domain/model";
import { SEALED_PATH } from "../domain/routing";
import { BoxPage, type ListedItem } from "../web/server/box";
import { renderPage } from "../web/server/components/layout";
import { LogPage } from "../web/server/log";
import {
  type Api,
  type AppContext,
  type AppEnv,
  declaredSize,
  jsonError,
  jsonOf,
  readLimited,
  requestedLimit,
} from "./context";
import { itemsMarkdown } from "./items-markdown";

const MAX_PUSH_BODY_BYTES = 4_000;

import type { createUploads } from "./uploads";

export type Space = {
  kind: SpaceKind;
  /** Its address: a name with a dot is never one. */
  prefix: string;
  /** Its address with a suffix: at("json") is /ns.json. */
  at: (suffix: string) => string;
  validName: (raw: string) => string | null;
};

const spaceAt = (root: string) => ({
  prefix: `${root}/:namespace{[^/.]+}`,
  at: (suffix: string) => `${root}/:namespace{[^/.]+\\.${suffix.replaceAll(".", "\\.")}}`,
});
export const SPACES: Space[] = [
  { kind: "sealed", ...spaceAt(SEALED_PATH), validName: sealedName },
  { kind: "plain", ...spaceAt(""), validName: plainName },
];

type NamespaceHandler = (
  c: AppContext,
  ref: NamespaceRef,
  next: Next,
) => Response | Promise<Response | undefined>;

export const namespaceOf = (space: Space) => {
  const resolve = (c: AppContext): NamespaceRef | null => {
    const name = space.validName((c.req.param("namespace") ?? "").replace(/\..*$/, ""));
    return name ? { space: space.kind, name } : null;
  };
  /** Namespace answers change with every send, so none is cached. */
  const inNamespace =
    (handler: NamespaceHandler, notFound = "Invalid namespace.") =>
    async (c: AppContext, next: Next) => {
      const ref = resolve(c);
      if (!ref) return jsonError(c, 404, notFound);
      c.header("Cache-Control", "no-store");
      return handler(c, ref, next);
    };
  return { resolve, inNamespace };
};

export const namespaceRoutes = (
  api: Api,
  { uploadFile, uploadPlain, uploadSealed }: ReturnType<typeof createUploads>,
) => {
  const app = new Hono<AppEnv>();
  const {
    namespace,
    visit,
    page,
    pageView,
    markdown,
    platform,
    refuseSend,
    refuseWrite,
    storageFull,
    config,
    siteView,
  } = api;
  for (const space of SPACES) {
    const { prefix, at } = space;
    const { resolve, inNamespace } = namespaceOf(space);

    if (space.kind === "plain") {
      app.get(prefix, async (c) => {
        const ref = resolve(c);
        if (!ref) return jsonError(c, 404, "Invalid namespace.");
        const { items, revision } = await namespace(ref).listState(visit(c));
        // The page has the items, so it would tell which names exist as their list does.
        if (!items.length) c.set("miss", true);
        const shown = items.map((item) => summaryItem(item) as ListedItem & { id: string });
        return pageView(
          c,
          renderPage(
            <BoxPage
              site={siteView}
              text={`${namespacePath(config.basePath, ref)}.md`}
              title={`/${ref.name} · Kurobako`}
              queue={{ items: shown, revision }}
            />,
          ),
        );
      });
    }

    app.get(
      at("json"),
      inNamespace(async (c, ref) => {
        const { items, revision } = await namespace(ref).listState(visit(c));
        c.header("Queue-Revision", String(revision));
        // A missing namespace answers the same, so this counts as a miss.
        if (!items.length) c.set("miss", true);
        const shape = c.req.query("summary") === undefined ? publicItem : summaryItem;
        const limit = requestedLimit(c);
        if (limit instanceof Response) return limit;
        return c.json(items.slice(0, limit).map((item) => shape(item)));
      }),
    );

    // An encrypted one's would say nothing: only who has its name can read it.
    if (space.kind === "plain") {
      app.get(
        at("md"),
        inNamespace(async (c, ref) => {
          const limit = requestedLimit(c);
          if (limit instanceof Response) return limit;
          const { items } = await namespace(ref).listState(visit(c));
          if (!items.length) c.set("miss", true);
          const url = `${platform.origin(c)}${namespacePath(config.basePath, ref)}`;
          const listed = items.slice(0, limit).map((item) => publicItem(item));
          return markdown(
            c,
            itemsMarkdown(`/${ref.name}`, listed, (id) => `${url}/${id}`),
          );
        }),
      );
    }

    app.post(
      prefix,
      inNamespace(async (c, ref) => {
        const refused = (await refuseSend(c)) ?? (await refuseWrite(c, ref));
        if (refused) return refused;
        const full = await storageFull(c, declaredSize(c));
        if (full) return full;
        return space.kind === "sealed" ? uploadSealed(c, ref) : uploadPlain(c, ref);
      }),
    );

    app.post(
      at("push"),
      inNamespace(async (c, ref) => {
        if (!config.push) return jsonError(c, 404, "This server sends no notifications.");
        const bytes = await readLimited(c, MAX_PUSH_BODY_BYTES);
        if (!bytes) return jsonError(c, 413, `The limit is ${MAX_PUSH_BODY_BYTES} bytes.`);
        const body = jsonOf(bytes);
        if (body === undefined) return jsonError(c, 400, "Send the subscription as JSON.");
        if (c.req.query("off") !== undefined) {
          const endpoint = (body as { endpoint?: unknown })?.endpoint;
          if (typeof endpoint !== "string") return jsonError(c, 400, "Send its endpoint.");
          await namespace(ref).unsubscribePush(endpoint);
          return c.json({ ok: true });
        }
        // Each send then costs a push message, so subscribing counts as a send.
        const refused = await refuseSend(c);
        if (refused) return refused;
        const result = (await namespace(ref).subscribePush(body, visit(c))) as
          | { ok: true }
          | { error: string }
          | null;
        if (!result) {
          return jsonError(
            c,
            404,
            "Nothing is here yet: send something, then turn notifications on.",
          );
        }
        if ("error" in result) return jsonError(c, 400, result.error);
        return c.json(result, 201);
      }),
    );

    /** Whoever opens an existing one is in it: only a missing namespace's is empty. */
    const accessLog = async (c: AppContext, ref: NamespaceRef) => {
      const entries = await namespace(ref).accessLog(visit(c));
      if (!entries.length) c.set("miss", true);
      return entries;
    };

    app.get(
      at("log"),
      inNamespace(async (c, ref) =>
        page(
          c,
          renderPage(
            <LogPage
              site={siteView}
              name={space.kind === "sealed" ? null : ref.name}
              jsonHref={`${namespacePath(config.basePath, ref)}.log.json`}
              entries={await accessLog(c, ref)}
            />,
          ),
        ),
      ),
    );

    app.get(
      at("log.json"),
      inNamespace(async (c, ref) => c.json(await accessLog(c, ref))),
    );

    // A WebSocket upgrade answer cannot carry headers, so no inNamespace.
    app.get(at("live"), async (c) => {
      const ref = resolve(c);
      if (!ref) return jsonError(c, 404, "Invalid namespace.");
      if (c.req.header("upgrade")?.toLowerCase() !== "websocket") {
        return jsonError(c, 426, "Expected a WebSocket upgrade.");
      }
      // Live has no snapshot to be empty, so an empty namespace is flagged here.
      if (!((await namespace(ref).list()) as StoredItem[]).length) c.set("miss", true);
      return platform.live(c, ref, visit(c));
    });
  }

  // `curl -T photo.jpg <ns>/` names it photo.jpg; without the slash, curl sends no name.
  const put = async (c: AppContext) => {
    const name = plainName(c.req.param("namespace") ?? "");
    if (!name) return jsonError(c, 404, "Invalid namespace.");
    c.header("Cache-Control", "no-store");
    const ref = { space: "plain", name } as const;
    const refused = (await refuseSend(c)) ?? (await refuseWrite(c, ref));
    if (refused) return refused;
    const full = await storageFull(c, declaredSize(c));
    if (full) return full;
    return uploadFile(c, ref, c.req.param("filename"));
  };
  app.put("/:namespace{[^/.]+}", put);
  app.put("/:namespace{[^/.]+}/:filename", put);
  return app;
};
