// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The same everywhere, so on Cloudflare ops/build.ts serves them as static assets.
import { raw } from "hono/html";
import type { StaticPage } from "../../assets";
import { renderPage, type SiteView } from "./components/layout";
import { DocumentPage, type Section, Titled } from "./components/page";
import clientsHtml from "./documents/clients.html" with { type: "text" };
import licensesHtml from "./documents/licenses.html" with { type: "text" };
import protocolHtml from "./documents/protocol.html" with { type: "text" };

// Bun's types describe its HTML loader; the explicit text import yields strings, as in Wrangler.
const text = (value: unknown) => value as string;

/** Links rewritten, so the documents work under a base path. */
const body = (site: SiteView, html: string) =>
  raw(
    html
      .replace(/^\s*(?:<!--[\s\S]*?-->\s*)*/, "")
      .replace(/\b(href|src)="\/(?!\/)/g, `$1="${site.basePath}/`),
  );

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

const Document = ({ site, title, source }: { site: SiteView; title: string; source: string }) => {
  const { html, sections } = sectionsOf(source);
  return (
    <DocumentPage site={site} title={`${title} · Kurobako`} sections={sections}>
      <Titled>
        <h1>{title}</h1>
      </Titled>
      <div class="prose">{body(site, html)}</div>
    </DocumentPage>
  );
};

export const ProtocolPage = ({ site }: { site: SiteView }) => (
  <Document site={site} title="Protocol" source={text(protocolHtml)} />
);

export const ClientsPage = ({ site }: { site: SiteView }) => (
  <Document site={site} title="Clients" source={text(clientsHtml)} />
);

export const LicensesPage = ({ site }: { site: SiteView }) => (
  <Document site={site} title="Licenses" source={text(licensesHtml)} />
);

export const STATIC_PAGE_RENDERERS: Record<StaticPage, (site: SiteView) => string> = {
  "k/protocol": (site) => renderPage(<ProtocolPage site={site} />),
  "k/clients": (site) => renderPage(<ClientsPage site={site} />),
  "k/licenses": (site) => renderPage(<LicensesPage site={site} />),
};
