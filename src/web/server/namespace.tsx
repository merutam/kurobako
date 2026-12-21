// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { AppConfig } from "../../config";
import {
  backupHint,
  expiryOptions,
  fileLimitText,
  maxFilesAtOnce,
  modeLabels,
  sealedFileLimit,
  textSizeText,
} from "../client/shared/limits.js";
import { FileField } from "./components/file-field";
import {
  firstMediaId,
  ItemsSection,
  type ListedItem,
  namespaceRows,
} from "./components/items";
import { Heading, Layout, type SiteView } from "./components/layout";
import { MediaFeed } from "./components/media-feed";

/** The limits are written in, so the page's script only checks against them. */
export const NamespacePage = ({
  site,
  name,
  queue,
  config,
}: {
  site: SiteView;
  name: string | null;
  queue: {
    items: ReadonlyArray<ListedItem & { id: string }>;
    revision: number;
  };
  config: Pick<
    AppConfig,
    | "maxItems"
    | "itemTtlMs"
    | "maxFileBytes"
    | "maxTextBytes"
    | "sendsPerMinute"
  >;
}) => {
  const { items } = queue;
  const { maxItems, maxTextBytes } = config;
  const plain = name !== null;
  const ttlSeconds = config.itemTtlMs / 1000;
  const fileLimit = plain
    ? config.maxFileBytes
    : sealedFileLimit(config.maxFileBytes);
  const path = plain ? `${site.basePath}/${name}` : "";
  return (
    <Layout
      site={site}
      title={plain ? `/${name} · Kurobako` : "Kurobako"}
      scripts={["namespace"]}
      config
      data={plain ? { id: "queue-data", value: queue } : undefined}
      decrypting={plain ? undefined : "Decrypting namespace…"}
    >
      <Heading level={1} id="page-title" jp="黒箱の中身">
        {plain ? `/${name}` : "Namespace"}
      </Heading>
      {/* Expiry is per item, so it shows on the items, not here. */}
      <p class="intro namespace-intro">
        <span id="mode-label">{plain ? modeLabels.plain : null}</span>
        <span id="page-links">
          {plain ? (
            <>
              <a href={`${path}/log`}>access log</a>
              <a href={`${path}/ls`}>as json</a>
            </>
          ) : null}
        </span>
        <button
          id="notify-toggle"
          type="button"
          class="tertiary"
          aria-pressed="false"
          hidden
        >
          notify: off
        </button>
      </p>
      <p id="status" class="status" role="status" aria-live="polite" />
      <MediaFeed />
      <section id="send-section" class="stack" aria-labelledby="send-title">
        <Heading id="send-title" jp="送る">
          Send
        </Heading>
        {/* forms.js decides how a send goes, by what it holds. */}
        {/* A send may be texts, files or both, which native validation cannot express. */}
        <form id="send-form" novalidate>
          <fieldset>
            {/* One frame: the tabs on top, the text or the files, the text's bar. */}
            <div class="composer">
              <div
                class="tabs composer-tabs"
                role="tablist"
                aria-label="What to send"
              >
                <span id="text-tabs" class="text-tabs">
                  <button
                    type="button"
                    role="tab"
                    aria-selected="true"
                    aria-controls="text-panel"
                    data-tab="0"
                    title="Click again, double-click or press F2 to rename"
                  >
                    text.md
                  </button>
                </span>
                <button
                  id="add-tab"
                  type="button"
                  class="tab-add"
                  aria-label="New text tab"
                  title="New text tab"
                >
                  +
                </button>
                <button
                  id="files-tab"
                  type="button"
                  role="tab"
                  aria-selected="false"
                  aria-controls="files-panel"
                >
                  files
                </button>
              </div>
              <div id="text-panel" role="tabpanel">
                <textarea
                  id="text"
                  rows={8}
                  aria-label="Text"
                  maxlength={maxTextBytes}
                  aria-describedby="text-limit"
                />
                <div id="markdown-preview" class="markdown-preview" hidden />
                <div class="editor-toolbar">
                  <select id="text-language" aria-label="Syntax highlighting">
                    <option value="">Plain text</option>
                    <option value="md" selected>
                      Markdown
                    </option>
                  </select>
                  <button
                    id="preview-toggle"
                    type="button"
                    class="tertiary"
                    aria-pressed="false"
                  >
                    preview
                  </button>
                  {/* A phone expands on its own when the text is touched (writing-mode.js). */}
                  <button id="expand-toggle" type="button" class="tertiary">
                    expand
                  </button>
                  <p id="text-limit" class="hint">
                    {textSizeText(0, maxTextBytes)}
                  </p>
                </div>
              </div>
              <div id="files-panel" role="tabpanel" hidden>
                <FileField
                  id="file"
                  multiple
                  zone
                  labelledBy="files-tab"
                  describedBy="file-limit"
                />
                <ul
                  id="file-list"
                  class="file-list"
                  aria-label="Files to send"
                  hidden
                />
                <p id="file-limit" class="hint">
                  {fileLimitText(maxFilesAtOnce(config), fileLimit)}
                </p>
              </div>
            </div>
            <div class="form-footer">
              <button
                id="send-settings"
                type="button"
                class="tertiary"
                popovertarget="settings-popup"
              >
                settings
                <span id="settings-state" />
              </button>
              {/* Anchored over its button where the browser can, centered elsewhere. */}
              <div
                id="settings-popup"
                class="settings-popup"
                // Explicit: Hono writes a bare popover as "true", which browsers read as manual.
                popover="auto"
                role="dialog"
                aria-labelledby="settings-title"
              >
                <Heading id="settings-title" jp="送る設定">
                  Send settings
                </Heading>
                <div class="ruled-rows">
                  <div class="ruled-row setting-row">
                    <label for="burn" class="setting-name">
                      Delete after first open
                      <small class="setting-why">
                        The first one to open it is the last.
                      </small>
                    </label>
                    <input id="burn" type="checkbox" />
                  </div>
                  <div class="ruled-row setting-row">
                    <label for="expires-in" class="setting-name">
                      Expires after
                    </label>
                    <select id="expires-in">
                      {expiryOptions(ttlSeconds).map(([label, value]) => (
                        <option value={value}>{label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p class="dialog-actions">
                  <button
                    type="button"
                    popovertarget="settings-popup"
                    popovertargetaction="hide"
                  >
                    done
                  </button>
                </p>
              </div>
              <p id="send-summary" class="hint" aria-live="polite" />
              <button id="writing-done" type="button" class="tertiary" hidden>
                done
              </button>
              <button id="cancel-edit" type="button" hidden>
                Cancel
              </button>
              {/* Enabled by the script: sent natively, the text would be lost in the URL. */}
              <button id="send-button" type="submit" class="primary" disabled>
                Send
              </button>
            </div>
          </fieldset>
        </form>
      </section>
      <ItemsSection
        rows={plain ? namespaceRows(path, items) : null}
        size={items.length}
        count={plain ? `${items.length}/${maxItems}` : ""}
        mediaId={
          plain
            ? firstMediaId(items.map((item) => ({ id: item.id, item })))
            : undefined
        }
        live
        known={plain}
      />
      {/* The code at the left, what it encodes beside it. */}
      <section class="page-section device-section" aria-labelledby="qr-title">
        <img
          id="qr"
          class="qr-code"
          width="150"
          height="150"
          alt="QR code linking to this page"
        />
        <div class="stack">
          <Heading id="qr-title" jp="別の端末で">
            Open on another device
          </Heading>
          <div class="copy-link">
            <input
              id="page-url"
              type="text"
              readOnly
              aria-label="Link to this page"
            />
            <button id="copy-link" type="button" aria-label="Copy link">
              copy
            </button>
          </div>
          <p>
            {/* An encrypted page knows whether it can write only once opened. */}
            <button
              id="create-view"
              type="button"
              class="tertiary"
              hidden={!plain}
            >
              create shared view
            </button>
          </p>
          <div id="view-link-row" class="copy-link" hidden>
            <input
              id="view-link"
              type="text"
              readOnly
              aria-label="Shared view link"
            />
            <button
              id="copy-view-link"
              type="button"
              aria-label="Copy shared view link"
            >
              copy
            </button>
          </div>
        </div>
      </section>
      <section class="page-section stack" aria-labelledby="backup-title">
        <Heading id="backup-title" jp="控え">
          Backup
        </Heading>
        {/* One row to save, one to restore: choosing the file restores it. */}
        <div class="ruled-rows">
          <div class="ruled-row">
            <p id="backup-hint">{backupHint(!plain)}</p>
            <button id="backup-zip" type="button">
              save zip
            </button>
            <button id="backup-tar" type="button">
              save tar
            </button>
          </div>
          <form id="restore-form" class="ruled-row">
            <p id="restore-hint">
              Restore a zip or tar; items already here are skipped.
            </p>
            <label class="button file-button">
              choose file…
              <input
                id="restore-file"
                class="visually-hidden"
                type="file"
                accept=".zip,.tar,application/zip,application/x-tar"
                aria-describedby="restore-hint"
                required
              />
            </label>
          </form>
        </div>
      </section>
    </Layout>
  );
};
