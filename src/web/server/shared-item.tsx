// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { readLimitedItem, type StoredItem, sharedItem } from "../../domain/model";
import { describePlain, kindOf } from "../client/shared/item.js";
import { Formats } from "./components/formats";
import { h } from "./components/html";
import type { SiteView } from "./components/layout";
import { Page, TextPage, Titled } from "./components/page";

/** What shows before any script, or without one: the text, or the medium itself. */
const contentOf = (item: StoredItem, text: string | null, url: string) => {
  if (item.kind === "sealed") return <p>Decrypting</p>;
  if (readLimitedItem(item)) {
    return (
      // Opening spends a read: a form, so neither link prefetching nor crawlers do.
      <noscript>
        <form id="open-limited-item" method="get" action={`${url}/d`}>
          <button type="submit">
            {item.readsLeft ? `Open (${item.readsLeft} left)` : "Open once"}
          </button>
        </form>
      </noscript>
    );
  }
  if (item.kind === "text") return text === null ? null : h("pre", {}, text);
  const info = describePlain(item);
  const { title } = info;
  const kind = kindOf(info);
  const media = { src: `${url}/c`, controls: true, preload: "metadata" };
  if (kind === "image") return h("img", { src: `${url}/c`, alt: title });
  if (kind === "video") return h("video", { ...media, playsinline: true });
  if (kind === "audio") return h("audio", media);
  return <a href={`${url}/d`}>{title}</a>;
};

/** One item, as the app opens it in a box (app/entries/shared-item.tsx). */
export const SharedItemPage = ({
  site,
  item,
  text,
  url,
}: {
  site: SiteView;
  item: StoredItem | null;
  /** When they are not inline in `item`. */
  text: string | null;
  url: string;
}) =>
  item ? (
    <Page
      site={site}
      title="Shared item · Kurobako"
      entry="shared-item"
      config
      data={{ id: "item-data", value: sharedItem(item) }}
      noIndex
    >
      <header class="top">
        <Titled>
          <h1>Shared item</h1>
        </Titled>
        <p class="intro">
          <Formats links={{ JSON: `${url}.json`, Markdown: `${url}.md` }} />
        </p>
      </header>
      <main class="main shared" id="item">
        {contentOf(item, text, url)}
      </main>
    </Page>
  ) : (
    <TextPage site={site} heading="Shared item" low>
      <p class="intro">This shared item is gone: deleted, expired or already read.</p>
    </TextPage>
  );
