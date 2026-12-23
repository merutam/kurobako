// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { FileField } from "./components/file-field";
import { Heading, Layout, type SiteView } from "./components/layout";

/** With a session, the first answers are embedded so the dashboard draws at once. */
export const AdminPage = ({
  site,
  data,
  error = "",
}: {
  site: SiteView;
  data: { overview: unknown; namespaces: unknown } | null;
  error?: string;
}) => (
  <Layout
    site={site}
    title="Admin · Kurobako"
    scripts={data ? ["admin"] : []}
    data={data ? { id: "admin-data", value: data } : undefined}
    noIndex
  >
    <Heading level={1} jp="管理">
      Admin
    </Heading>
    {/* Once logged in, the script puts the version here. */}
    <p class="intro" id="summary">
      {data ? "" : "Log in with this instance's admin key."}
    </p>

    <p id="status" class={error ? "status error" : "status"} role="status" aria-live="polite">
      {error}
    </p>

    <form
      id="login-form"
      class="login-form"
      method="post"
      action={`${site.basePath}/k/a/login`}
      hidden={data ? true : undefined}
    >
      <fieldset>
        <legend>Log in</legend>
        <label for="key">Admin key</label>
        <input id="key" name="key" type="password" autocomplete="current-password" required />
        <p class="actions">
          <button type="submit" class="primary">
            Log in
          </button>
        </p>
      </fieldset>
    </form>

    <form id="logout-form" method="post" action={`${site.basePath}/k/a/logout`} />
    <div id="dashboard" hidden={data ? undefined : true}>
      <p class="toolbar">
        <label for="server" hidden>
          Server
        </label>
        <select id="server" hidden />
        <label for="refresh-interval">Auto-refresh</label>
        <select id="refresh-interval">
          <option value="0">Off</option>
          <option value="5" selected>
            5 s
          </option>
          <option value="30">30 s</option>
        </select>
        <button id="refresh" type="button">
          Refresh
        </button>
        <button id="logout" type="submit" form="logout-form">
          Log out
        </button>
      </p>

      <section class="stack" aria-labelledby="system-title">
        <Heading id="system-title" jp="システム">
          System
        </Heading>
        <div class="table-scroll">
          <table class="data-table stats-table">
            <tbody id="system-stats" />
          </table>
        </div>
      </section>

      <section id="logs" class="stack" aria-labelledby="logs-title" hidden>
        <Heading id="logs-title" jp="記録">
          Requests, errors and logs
        </Heading>
        <p id="logs-link" />
      </section>

      <section class="stack" aria-labelledby="backup-title">
        <Heading id="backup-title" jp="控え">
          Backup
        </Heading>
        <p class="hint">
          Every namespace as a zip or a tar. Items that delete when opened are left out. A backup
          larger than a request may be split in parts: see the clients page.
        </p>
        <p class="actions">
          <button id="backup-zip" type="button">
            Save zip
          </button>
          <button id="backup-tar" type="button">
            Save tar
          </button>
        </p>
        <form id="restore-form">
          <fieldset>
            <legend id="restore-legend">Restore</legend>
            <FileField
              id="restore-file"
              accept=".zip,.tar,application/zip,application/x-tar"
              labelledBy="restore-legend"
              describedBy="restore-hint"
            />
            <p id="restore-hint" class="hint">
              A backup of the instance or of a namespace (zip or tar).
            </p>
            <p class="actions">
              <button type="submit" class="primary">
                Restore
              </button>
            </p>
          </fieldset>
        </form>
      </section>

      <section class="stack" aria-labelledby="namespaces-title">
        <Heading id="namespaces-title" jp="名前空間">
          Namespaces
        </Heading>
        <p class="toolbar namespace-input">
          <span class="namespace-prefix" aria-hidden="true">
            $ grep
          </span>
          <input id="namespace-search" type="search" aria-label="Filter namespaces" />
        </p>
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Namespace</th>
                <th>Items</th>
                <th>Links</th>
              </tr>
            </thead>
            <tbody id="namespaces" />
          </table>
        </div>
        <p id="namespaces-pagination" class="pagination" />
      </section>
    </div>
  </Layout>
);
