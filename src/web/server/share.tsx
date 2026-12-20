// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Android's Share menu leads here; what was shared waits on the device (public/sw.js).
import { E2eeNotes } from "./components/e2ee-notes";
import { Heading, Layout, type SiteView } from "./components/layout";

export const SharePage = ({ site }: { site: SiteView }) => (
  <Layout site={site} title="Share · Kurobako" scripts={["share"]} config noIndex>
    <Heading level={1} id="page-title" jp="共有">
      Share
    </Heading>
    <p class="intro">Pick a namespace: it opens with this in its composer, ready to send.</p>
    <p id="status" class="status" role="status" aria-live="polite" />

    <section id="shared" class="stack" aria-labelledby="shared-title" hidden>
      <Heading id="shared-title" jp="共有するもの">
        Shared
      </Heading>
      <pre id="shared-text" class="shared-text" hidden />
      <ul id="shared-files" class="file-list" aria-label="Shared files" hidden />
    </section>

    <form
      id="share-form"
      class="stack page-section"
      aria-labelledby="share-to-title"
      novalidate
      hidden
    >
      <Heading id="share-to-title" jp="送り先">
        Send to
      </Heading>
      <fieldset>
        <ul id="recent" class="file-list recent-list" aria-label="Recent namespaces" hidden />
        <label id="share-target-label" for="share-target">
          Namespace
        </label>
        <div id="share-field" class="namespace-input">
          <span id="share-prefix" class="namespace-prefix" aria-hidden="true">
            /e#
          </span>
          <input
            id="share-target"
            type="text"
            placeholder="a long secret name"
            maxlength={256}
            autocomplete="off"
            autocapitalize="none"
            spellcheck={false}
            aria-describedby="share-hint status"
            required
          />
          <div class="e2ee-control">
            <input
              id="share-encrypted"
              type="checkbox"
              aria-label="Enable end-to-end encryption"
              aria-describedby="share-hint"
              checked
            />
            <button
              class="tertiary"
              type="button"
              aria-haspopup="dialog"
              command="show-modal"
              commandfor="share-e2ee-dialog"
              title="End-to-end encryption: items are encrypted before they reach the server."
            >
              E2EE
            </button>
          </div>
        </div>
        <p id="share-hint" class="hint">
          E2EE. Max 256 characters.
        </p>
        <p class="hint">The namespaces you send to are remembered on this device; × forgets one.</p>
        <div class="form-footer">
          <button id="discard" type="button">
            Discard
          </button>
          <button type="submit" class="primary">
            Open
          </button>
        </div>
      </fieldset>
    </form>
    <E2eeNotes id="share-e2ee-dialog" titleId="share-e2ee-title" />
  </Layout>
);
