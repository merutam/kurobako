// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { Hono } from "hono";
import { createStats, STATS_TTL_MS } from "../application/stats";
import {
  ABOUT_TEXT_PATH,
  CLIENTS_PATH,
  HEALTH_PATH,
  LICENSES_PATH,
  PROTOCOL_PATH,
  SEALED_PATH,
  SHARE_PATH,
  STATS_PATH,
  WELL_KNOWN_PATH,
} from "../domain/routing";
import { BoxPage } from "../web/server/box";
import { renderPage } from "../web/server/components/layout";
import { ClientsPage, documentText, LicensesPage, ProtocolPage } from "../web/server/documents";
import { HomePage, homeText } from "../web/server/home";
import { SharePage } from "../web/server/share";
import type { Api, AppEnv } from "./context";

export const siteRoutes = (api: Api) => {
  const app = new Hono<AppEnv>();
  const { page, pageView, markdown, publicConfig, siteView, config } = api;
  // Rendered once, from the same source as their Markdown. On Cloudflare, ops/build.ts usually serves these documents as assets.
  const pages = {
    home: renderPage(<HomePage site={siteView} config={config} />),
    protocol: renderPage(<ProtocolPage site={siteView} />),
    clients: renderPage(<ClientsPage site={siteView} />),
    licenses: renderPage(<LicensesPage site={siteView} />),
    encrypted: renderPage(<BoxPage site={siteView} title="Kurobako" queue={null} />),
    share: renderPage(<SharePage site={siteView} />),
  };
  const stats = createStats(api);

  app.get("/", (c) => pageView(c, pages.home));
  app.get(PROTOCOL_PATH, (c) => page(c, pages.protocol));
  app.get(CLIENTS_PATH, (c) => page(c, pages.clients));
  app.get(LICENSES_PATH, (c) => page(c, pages.licenses));
  for (const path of [PROTOCOL_PATH, CLIENTS_PATH, LICENSES_PATH] as const) {
    app.get(`${path}.md`, (c) => markdown(c, documentText(path, config.basePath)));
  }
  app.get(ABOUT_TEXT_PATH, (c) => markdown(c, homeText(siteView, config)));
  // The secret name lives in the fragment, which never reaches the server.
  app.get(SEALED_PATH, (c) => pageView(c, pages.encrypted));

  app.get(HEALTH_PATH, (c) => c.json({ ok: true }));
  // sw.js takes the shared data first; this only runs when it is not installed yet.
  app.post(SHARE_PATH, (c) => c.redirect(`${config.basePath}${SHARE_PATH}?lost`, 303));
  app.get(SHARE_PATH, (c) => page(c, pages.share));
  app.get("/manifest.webmanifest", (c) => {
    const base = config.basePath;
    const icon = (name: string, size: number, purpose = "any") => ({
      src: `${base}/${name}`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose,
    });
    c.header("Cache-Control", "no-cache");
    c.header("Content-Type", "application/manifest+json");
    return c.body(
      JSON.stringify({
        id: `${base}/`,
        name: "Kurobako",
        short_name: "Kurobako",
        description: "An online clipboard to move text, photos and files between devices.",
        start_url: `${base}/`,
        scope: `${base}/`,
        display: "standalone",
        // The icons' own ground, so none shows as a square while the app opens.
        background_color: "#131312",
        theme_color: "#131312",
        icons: [
          icon("icon-192.png", 192),
          icon("icon-512.png", 512),
          icon("icon-maskable.png", 512, "maskable"),
        ],
        // sw.js answers this POST, so what is shared stays on the device.
        share_target: {
          action: `${base}${SHARE_PATH}`,
          method: "POST",
          enctype: "multipart/form-data",
          params: {
            title: "title",
            text: "text",
            url: "url",
            files: [{ name: "files", accept: ["*/*"] }],
          },
        },
      }),
    );
  });
  // At the domain's root too, so clients find it without knowing the base path.
  app.get(WELL_KNOWN_PATH, (c) => {
    c.header("Cache-Control", "no-store");
    c.header("Access-Control-Allow-Origin", "*");
    return c.json(publicConfig);
  });
  app.get(STATS_PATH, async (c) => {
    c.header(
      "Cache-Control",
      config.accessKey ? "no-store" : `public, max-age=${STATS_TTL_MS / 1000}`,
    );
    return c.json(await stats.current());
  });
  return app;
};
