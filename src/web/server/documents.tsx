// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The same everywhere, so on Cloudflare ops/build.ts serves them as static assets.
import { raw } from "hono/html";
import type { StaticPage } from "../../assets";
import { CLIENTS_PATH, LICENSES_PATH, PROTOCOL_PATH } from "../../domain/routing";
import { renderPage, type SiteView } from "./components/layout";
import { DocumentPage, type Section } from "./components/page";
import clients from "./documents/clients.md" with { type: "text" };
import licenses from "./documents/licenses.md" with { type: "text" };
import protocol from "./documents/protocol.md" with { type: "text" };
import { markdownHtml } from "./markdown";

const SOURCES = {
  [PROTOCOL_PATH]: protocol,
  [CLIENTS_PATH]: clients,
  [LICENSES_PATH]: licenses,
};
export type DocumentPath = keyof typeof SOURCES;

/** As it is served at its address with .md: without its notice, its links under the base path. */
export const documentText = (path: DocumentPath, basePath: string) =>
  SOURCES[path].replace(/^\s*<!--[\s\S]*?-->\s*/, "").replace(/\]\(\/(?!\/)/g, `](${basePath}/`);

const plain = (html: string) =>
  html
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Its titles, each with an ID to go to: its own, or one made of its words. */
export const sectionsOf = (html: string) => {
  const taken = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(([, id]) => id));
  const sections: Section[] = [];
  const marked = html.replace(
    /<h([23])(?: id="([^"]+)")?>([\s\S]*?)<\/h\1>/g,
    (_, level: string, own: string | undefined, inside: string) => {
      const title = plain(inside);
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      let id = own ?? slug;
      for (let next = 2; !own && taken.has(id); next += 1) id = `${slug}-${next}`;
      taken.add(id);
      sections.push({ id, title, under: level === "3" });
      return `<h${level} id="${id}">${inside}</h${level}>`;
    },
  );
  return { html: marked, sections };
};

const Document = ({ site, path }: { site: SiteView; path: DocumentPath }) => {
  const source = documentText(path, site.basePath);
  const [, title = ""] = /^# (.+)\n/.exec(source) ?? [];
  const { html, sections } = sectionsOf(markdownHtml(source.replace(/^# .+\n/, "")));
  return (
    <DocumentPage
      site={site}
      title={`${title} · Kurobako`}
      path={path}
      text={`${site.basePath}${path}.md`}
      heading={title}
      sections={sections}
    >
      <div class="prose">{raw(html)}</div>
    </DocumentPage>
  );
};

export const ProtocolPage = ({ site }: { site: SiteView }) => (
  <Document site={site} path={PROTOCOL_PATH} />
);
export const ClientsPage = ({ site }: { site: SiteView }) => (
  <Document site={site} path={CLIENTS_PATH} />
);
export const LicensesPage = ({ site }: { site: SiteView }) => (
  <Document site={site} path={LICENSES_PATH} />
);

/** Each static page as files of dist/ (ops/build.ts). */
export const STATIC_PAGE_FILES: Record<StaticPage, (site: SiteView) => Record<string, string>> = {
  ".protocol": (site) => filesOf(PROTOCOL_PATH, <ProtocolPage site={site} />, site),
  ".clients": (site) => filesOf(CLIENTS_PATH, <ClientsPage site={site} />, site),
  ".licenses": (site) => filesOf(LICENSES_PATH, <LicensesPage site={site} />, site),
};
const filesOf = (path: DocumentPath, page: Parameters<typeof renderPage>[0], site: SiteView) => ({
  [`${path}.html`]: renderPage(page),
  [`${path}.md`]: documentText(path, site.basePath),
});
