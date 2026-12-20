// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { E2eeNotes } from "./components/e2ee-notes";
import { firstMediaId, ItemsSection, type ListedItem, viewRows } from "./components/items";
import { Heading, Layout, type SiteView } from "./components/layout";
import { MediaFeed } from "./components/media-feed";

type ViewPageData = {
  entries: ReadonlyArray<{ url: string; item: ListedItem }>;
};

/** Deleted with its namespace, or never made. */
export const GoneViewPage = ({ site }: { site: SiteView }) => (
  <Layout site={site} title="Shared view · Kurobako" scripts={[]} noIndex>
    <Heading level={1} jp="共有ビュー">
      Shared view
    </Heading>
    <p class="intro">This shared view is gone, or the link is mistyped.</p>
  </Layout>
);

export const SharedViewPage = ({
  site,
  view,
  url,
}: {
  site: SiteView;
  view: ViewPageData;
  url: string;
}) => {
  const sealed = view.entries.some(({ item }) => item.kind === "sealed");
  return (
    <Layout
      site={site}
      title="Shared view · Kurobako"
      scripts={["shared-view"]}
      config
      data={{ id: "view-data", value: view }}
      noIndex
      decrypting={sealed ? "Decrypting shared view…" : undefined}
    >
      <Heading level={1} jp="共有ビュー">
        Shared view
      </Heading>
      <p class="intro">
        New items appear here while this view is active; existing items stay live after it freezes.
      </p>
      <p class="intro page-meta">
        <span>read-only</span>
        <a href={`${url}/ls`}>as json</a>
      </p>
      <p id="view-status" class="status" role="status" aria-live="polite" />
      <MediaFeed />
      <ItemsSection
        rows={sealed ? null : viewRows(view.entries)}
        size={sealed ? 0 : view.entries.length}
        count={sealed ? "" : String(view.entries.length)}
        mediaId={
          sealed
            ? undefined
            : // The browser names a view's items by their link's token (see viewRows).
              firstMediaId(
                view.entries.map(({ url, item }) => ({ id: url.split("/").pop() ?? "", item })),
              )
        }
        known={!sealed}
      />
      <section class="page-section" aria-labelledby="clone-title">
        <Heading id="clone-title" jp="複製する">
          Clone into a new namespace
        </Heading>
        <p class="hint">
          Copies the items available now. The copy will not follow future changes; interrupted
          copies may be partial.
        </p>
        <form id="clone-form" class="stack">
          <label for="clone-name">New namespace</label>
          <div id="clone-field" class="namespace-input">
            <span class="namespace-prefix" aria-hidden="true">
              /
            </span>
            <input
              id="clone-name"
              type="text"
              placeholder="myns"
              maxlength={64}
              autocomplete="off"
              autocapitalize="none"
              spellcheck={false}
              aria-describedby="clone-hint view-status"
              required
            />
            <div class="e2ee-control">
              <input
                id="clone-encrypted"
                type="checkbox"
                aria-label="Enable end-to-end encryption"
                aria-describedby="clone-hint"
              />
              <button
                class="tertiary"
                type="button"
                aria-haspopup="dialog"
                command="show-modal"
                commandfor="clone-e2ee-dialog"
                title="End-to-end encryption: items are encrypted before they reach the server."
              >
                E2EE
              </button>
            </div>
          </div>
          <p id="clone-hint" class="hint">
            a-z, 0-9, _ and -. Max 64 characters.
          </p>
          <label class="checkbox-label">
            <input id="clone-limited" type="checkbox" /> Include read-limited items (each copy
            consumes one read)
          </label>
          <p class="actions">
            <button type="submit" class="primary">
              Clone
            </button>
          </p>
        </form>
        <E2eeNotes id="clone-e2ee-dialog" titleId="clone-e2ee-title" />
      </section>
    </Layout>
  );
};
