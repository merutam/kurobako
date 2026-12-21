// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { AppConfig } from "../../config";
import { ADMIN_PATH } from "../../domain/routing";
import { formatBytes, formatDuration } from "../client/shared/format.js";
import { E2eeNotes } from "./components/e2ee-notes";
import { KurobakoPlate } from "./components/icons";
import { Heading, Layout, type SiteView } from "./components/layout";

const number = new Intl.NumberFormat("en-US");

const lifetime = (seconds: number) =>
  seconds ? formatDuration(seconds) : "Never";

/** No per-request state, so the server renders it once. */
export const HomePage = ({
  site,
  config,
}: {
  site: SiteView;
  config: AppConfig;
}) => {
  const limits = [
    ["max-items", "Items per namespace", number.format(config.maxItems)],
    ["expiry", "Items expire after", lifetime(config.itemTtlMs / 1000)],
    ["max-file-size", "Maximum file size", formatBytes(config.maxFileBytes)],
    ["max-text-size", "Maximum text size", formatBytes(config.maxTextBytes)],
    [
      "sends-per-minute",
      "Sends per client per minute",
      number.format(config.sendsPerMinute),
    ],
  ] as const;
  const items = number.format(config.maxItems);
  const ttl = config.itemTtlMs / 1000;
  const keeps = ttl
    ? `${items} items, ${formatDuration(ttl)} each.`
    : `${items} items, kept until deleted.`;
  return (
    <Layout site={site} title="Kurobako" scripts={["home"]} config>
      <div class="home-hero">
        <div>
          <Heading level={1} id="page-title" jp="黒箱">
            Kurobako
          </Heading>
          <p class="intro">
            A box for text and files between your devices. Open the same name on
            the phone and on the computer. <em class="intro-aside">{keeps}</em>
          </p>
        </div>
        <KurobakoPlate />
      </div>

      <section class="stack" aria-labelledby="namespace-title">
        <Heading id="namespace-title" jp="名前で開く">
          Open a namespace
        </Heading>
        <form id="namespace-form">
          <fieldset>
            <div id="namespace-field" class="namespace-input">
              <span
                id="namespace-prefix"
                class="namespace-prefix"
                aria-hidden="true"
              >
                /e#
              </span>
              <input
                id="namespace"
                type="text"
                placeholder="a long secret name"
                maxlength={256}
                autocomplete="off"
                autocapitalize="none"
                spellcheck={false}
                aria-label="Namespace name"
                aria-describedby="namespace-hint name-strength home-status"
                required
              />
              <div class="e2ee-control">
                <input
                  id="encrypted"
                  type="checkbox"
                  aria-label="Enable end-to-end encryption"
                  aria-describedby="namespace-hint"
                  checked
                />
                <button
                  class="tertiary"
                  id="e2ee-help"
                  type="button"
                  aria-haspopup="dialog"
                  command="show-modal"
                  commandfor="e2ee-dialog"
                  title="End-to-end encryption: items are encrypted before they reach the server."
                >
                  E2EE
                </button>
              </div>
            </div>
            <p id="namespace-hint" class="hint">
              E2EE. Max 256 characters.
            </p>
            <p id="name-strength" class="hint" aria-live="polite" hidden />
            <p class="actions">
              <button id="random-name" type="button">
                Random name
              </button>
              {/* Enabled by the script: sent natively, a secret name would land in the URL. */}
              <button type="submit" class="primary" disabled>
                Open
              </button>
            </p>
            <p
              id="home-status"
              class="status"
              role="status"
              aria-live="polite"
            />
          </fieldset>
        </form>
      </section>
      <E2eeNotes id="e2ee-dialog" titleId="e2ee-title" />

      {/* Plain namespaces only, filled by the script: an encrypted one's name is its key. */}
      <section
        id="recent-section"
        class="stack page-section"
        aria-labelledby="recent-title"
        hidden
      >
        <Heading id="recent-title" jp="最近">
          Recent
        </Heading>
        <ol id="recent" class="recent-list" />
      </section>

      <section
        id="stats-section"
        class="stack page-section"
        aria-labelledby="about-title"
      >
        <Heading id="about-title" jp="この箱について">
          This instance
        </Heading>
        <div class="table-scroll">
          <table class="data-table">
            <tbody>
              {limits.map(([id, label, value]) => (
                <tr>
                  <th scope="row">{label}</th>
                  <td id={id}>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p class="page-meta">
          <a href={`${site.basePath}/stats.json`}>full statistics</a>
          {/* Only where an admin key is set: otherwise there is no dashboard. */}
          {config.adminKey ? (
            <a href={`${site.basePath}${ADMIN_PATH}`}>admin</a>
          ) : null}
        </p>
      </section>
    </Layout>
  );
};
