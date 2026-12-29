// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { Hono } from "hono";
import { createViews, parseViewRequest } from "../application/views";
import { publicItem } from "../domain/model";
import { SHARED_PATH, VIEW_PATH } from "../domain/routing";
import { BoxPage } from "../web/server/box";
import { renderPage } from "../web/server/components/layout";
import { ErrorPage } from "../web/server/error";
import { LimitedPage } from "../web/server/limited";
import type { createContents } from "./contents";
import {
  type Api,
  type AppContext,
  type AppEnv,
  jsonError,
  jsonOf,
  readLimited,
  requestedLimit,
  writeVerifier,
} from "./context";
import { itemsMarkdown, SEALED_MARKDOWN } from "./items-markdown";
import { namespaceOf, SPACES } from "./namespaces";

const MAX_VIEW_BODY = 100_000;
const ENTRY_GONE = "Not in this view.";

export const viewRoutes = (api: Api, { serveItem }: ReturnType<typeof createContents>) => {
  const app = new Hono<AppEnv>();
  const { namespace, refuseWrite, config, visit, siteView, page, pageView, markdown, platform } =
    api;
  const views = createViews(api);
  /** Whole, as an item's shareUrl. */
  const viewUrl = (c: AppContext, token: string) =>
    `${platform.origin(c)}${config.basePath}${VIEW_PATH}/${token}`;
  for (const space of SPACES) {
    const { inNamespace } = namespaceOf(space);
    app.get(
      space.at("views"),
      inNamespace(async (c, ref) => {
        const refused = await refuseWrite(c, ref);
        if (refused) return refused;
        const status = await namespace(ref).viewsStatus(ref, await writeVerifier(c), visit(c));
        if (!status.items.length) c.set("miss", true);
        return c.json({
          items: status.items.map(publicItem),
          views: status.views.map((view) => ({
            ...view,
            url: viewUrl(c, view.token),
          })),
        });
      }),
    );
    app.post(
      space.at("views"),
      inNamespace(async (c, ref) => {
        const refused = await refuseWrite(c, ref);
        if (refused) return refused;
        const bytes = await readLimited(c, MAX_VIEW_BODY);
        if (!bytes) return jsonError(c, 413, "View index is too large.");
        const body = jsonOf(bytes);
        if (body === undefined) return jsonError(c, 400, "Invalid view JSON.");
        const request = parseViewRequest(body);
        if (!request) return jsonError(c, 400, "Invalid view entries.");
        const view = await namespace(ref).createView(
          ref,
          request.viewId,
          request.entries,
          request.previousToken,
          await writeVerifier(c),
          visit(c),
        );
        return c.json({ ...view, url: viewUrl(c, view.token) }, 201);
      }),
    );
  }

  /** Named by their links' tokens, never by their IDs in the box. */
  const listed = (view: NonNullable<Awaited<ReturnType<typeof views.describe>>>) =>
    view.entries.map(({ url, item, ...extra }) => ({
      id: url.slice(url.lastIndexOf("/") + 1),
      ...item,
      ...extra,
      ...(extra.envelope ? { viewId: view.viewId } : {}),
    }));

  /** The same shape as a namespace's, so clients read both alike. */
  app.get(`${VIEW_PATH}/:token{[^/.]+\\.json}`, async (c) => {
    c.header("Cache-Control", "no-store");
    const limit = requestedLimit(c);
    if (limit instanceof Response) return limit;
    const view = await views.describe(c.req.param("token").slice(0, -".json".length), visit(c), {
      summary: c.req.query("summary") !== undefined,
      limit,
    });
    if (!view) return jsonError(c, 404, "Shared view not found.");
    c.header("View-Active", String(view.active));
    return c.json(listed(view));
  });

  app.get(`${VIEW_PATH}/:token{[^/.]+\\.md}`, async (c) => {
    c.header("Cache-Control", "no-store");
    const limit = requestedLimit(c);
    if (limit instanceof Response) return limit;
    const token = c.req.param("token").slice(0, -".md".length);
    const view = await views.describe(token, visit(c), { limit });
    if (!view) return jsonError(c, 404, "Shared view not found.");
    if (view.entries.some(({ item }) => item.kind === "sealed")) {
      return jsonError(c, 404, SEALED_MARKDOWN);
    }
    const site = `${platform.origin(c)}${config.basePath}`;
    return markdown(
      c,
      itemsMarkdown("Shared view", listed(view), (id) => `${site}${SHARED_PATH}/${id}`),
    );
  });

  // As in a namespace: /.v/<token>/<item>, its /c, /d, .json and /s, <item>
  // being a position or the entry's own token.
  const entryOf = (c: AppContext) =>
    views.entry(
      c.req.param("token") ?? "",
      visit(c),
      (c.req.param("item") ?? "").replace(/\.json$/, ""),
    );

  app.get(`${VIEW_PATH}/:token{[^/.]+}/:item{.+\\.json}`, async (c) => {
    c.header("Cache-Control", "no-store");
    const found = await entryOf(c);
    if (!found) return jsonError(c, 404, ENTRY_GONE);
    return c.json({
      id: found.shareToken,
      ...found.item,
      position: found.position,
      shareUrl: `${platform.origin(c)}${config.basePath}${SHARED_PATH}/${found.shareToken}`,
      envelope: found.envelope,
      viewId: found.envelope ? found.viewId : undefined,
    });
  });

  for (const [suffix, inline] of [
    ["", true],
    ["/c", true],
    ["/d", false],
  ] as const) {
    app.get(`${VIEW_PATH}/:token{[^/.]+}/:item${suffix}`, async (c) => {
      const found = await entryOf(c);
      if (!found) return jsonError(c, 404, ENTRY_GONE);
      // Named after the entry's token, as on its share link.
      const response = await serveItem(c, found.ref, found.itemId, inline, {
        unnamed: () => found.shareToken,
        closed: suffix
          ? undefined
          : (item) => {
              const url = `${config.basePath}${VIEW_PATH}/${c.req.param("token")}/${found.shareToken}`;
              return page(c, renderPage(<LimitedPage site={siteView} item={item} url={url} />));
            },
      });
      return response ?? jsonError(c, 404, ENTRY_GONE);
    });
  }

  app.on(["GET", "POST"], `${VIEW_PATH}/:token{[^/.]+}/:item/s`, async (c) => {
    const found = await entryOf(c);
    if (!found) return jsonError(c, 404, ENTRY_GONE);
    return c.text(`${platform.origin(c)}${config.basePath}${SHARED_PATH}/${found.shareToken}\n`);
  });

  app.get(`${VIEW_PATH}/:token{[^/.]+}`, async (c) => {
    c.header("Cache-Control", "no-store");
    const view = await views.describe(c.req.param("token"), visit(c));
    // A browser gets a page, as a gone share link does.
    if (!view) {
      const message = "This shared view is gone, or the link is mistyped.";
      return c.html(renderPage(<ErrorPage site={siteView} status={404} message={message} />), 404);
    }
    const queue = { items: listed(view), revision: 0 };
    return pageView(
      c,
      renderPage(<BoxPage site={siteView} title="Shared view · Kurobako" queue={queue} />),
    );
  });
  return app;
};
