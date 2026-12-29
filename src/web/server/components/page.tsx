// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { stylesOf, TEXT_STYLES } from "../../../assets";
import { mark } from "../../client/shared/mark.js";
import { type FormatLinks, Formats } from "./formats";
import { assetUrl, entryOf, Head, ScriptData, Scripts, type SiteView } from "./layout";

/**
 * Every page but a box: HTML from the server, whole without a script, in the app's layout
 * (app/layout.css), with the side that the app draws (app/home.tsx).
 */
export const Page = ({
  site,
  title,
  description,
  markdown,
  canonical,
  className,
  entry = "home",
  scripts = [],
  config = false,
  data,
  noIndex = false,
  locked = false,
  text = false,
  children,
}: {
  site: SiteView;
  title: string;
  description?: string;
  /** Where the same is as Markdown. */
  markdown?: string;
  /** Its path, for a page search engines list: the site may answer at several addresses. */
  canonical?: string;
  className?: string;
  /** Of the app: what draws the side, and more on some pages. */
  entry?: string;
  /** Others, from client/pages. */
  scripts?: readonly string[];
  /** With what the server says of itself; without it, the script asks. */
  config?: boolean;
  data?: { id: string; value: unknown };
  noIndex?: boolean;
  /** Nothing can be sent before logging in. */
  locked?: boolean;
  /** Words and forms: its .main is a .text. */
  text?: boolean;
  children: Child;
}) => (
  <html lang="en" data-base={site.basePath}>
    <head>
      <Head site={site} title={title} />
      {description ? <meta name="description" content={description} /> : null}
      {canonical && site.publicUrl ? (
        <link rel="canonical" href={`${site.publicUrl}${site.basePath}${canonical}`} />
      ) : null}
      {markdown ? <link rel="alternate" type="text/markdown" href={markdown} /> : null}
      {noIndex ? <meta name="robots" content="noindex" /> : null}
      {[stylesOf(entry), ...(text ? [TEXT_STYLES] : [])].map((styles) => (
        <link rel="stylesheet" href={assetUrl(site, entryOf(site, styles).file)} />
      ))}
      <Scripts site={site} entries={[entry, ...scripts]} />
      {config ? <ScriptData id="config" value={site.publicConfig} /> : null}
      {data ? <ScriptData id={data.id} value={data.value} /> : null}
    </head>
    <body class={className}>
      <div class="shell">
        <div
          class="side"
          id="side"
          data-locked={locked ? "" : undefined}
          data-box-styles={assetUrl(site, entryOf(site, stylesOf("box")).file)}
        />
        {children}
      </div>
    </body>
  </html>
);

/**
 * A page's title: beside it, Koma on a phone (a desktop has it in the side), and where the page is
 * for a program.
 */
export const Titled = ({ title, formats }: { title: string; formats?: FormatLinks }) => (
  <div class="titled">
    {raw(mark(44))}
    <h1>{title}</h1>
    {formats ? <Formats links={formats} /> : null}
  </div>
);

/** A page of words and forms. */
export const TextPage = ({
  heading,
  low = false,
  formats,
  children,
  ...page
}: Omit<Parameters<typeof Page>[0], "title"> & {
  heading: string;
  title?: string;
  /** A few words and what to press: at a phone's foot, by the thumb. */
  low?: boolean;
  /** Where the same is for a program. */
  formats?: FormatLinks;
}) => (
  <Page title={`${heading} · Kurobako`} noIndex text {...page}>
    <main class={low ? "main text low" : "main text"}>
      <Titled title={heading} formats={formats} />
      {children}
    </main>
  </Page>
);

export type Section = { id: string; title: string; under: boolean };

/** A document: its text and what is on the page. */
export const DocumentPage = ({
  site,
  title,
  path,
  text,
  heading,
  sections,
  children,
}: {
  site: SiteView;
  title: string;
  path: string;
  /** Where the same is as Markdown. */
  text: string;
  heading: string;
  sections: readonly Section[];
  children: Child;
}) => (
  <Page site={site} title={title} markdown={text} canonical={path} text>
    <main class="main text docs">
      <div>
        <Titled title={heading} formats={{ md: text }} />
        {/* Where there is no room for the list at its side. */}
        <nav class="page-parts" aria-label="Sections">
          {sections
            .filter(({ under }) => !under)
            .map(({ id, title }) => (
              <a href={`#${id}`}>{title}</a>
            ))}
        </nav>
        {children}
        <p class="version">Kurobako {site.appVersion}</p>
      </div>
      {/* head/parts/on-this-page.js marks where one is. */}
      <nav class="toc" aria-label="On this page">
        <h2>On this page</h2>
        <ul>
          {sections.map(({ id, title, under }) => (
            <li class={under ? "under" : undefined}>
              <a href={`#${id}`}>{title}</a>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  </Page>
);
