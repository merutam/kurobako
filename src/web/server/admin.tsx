// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { ADMIN_PATH } from "../../domain/routing";
import { FileField } from "./components/file-field";
import type { SiteView } from "./components/layout";
import { TextPage } from "./components/page";
import { LoginForm } from "./login";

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
  <TextPage
    site={site}
    heading="Admin"
    low={!data}
    formats={data ? { json: `${site.basePath}${ADMIN_PATH}/overview` } : undefined}
    scripts={data ? ["admin"] : []}
    data={data ? { id: "admin-data", value: data } : undefined}
  >
    {/* Once logged in, the script puts the version here. */}
    <p class="intro" id="summary">
      {data ? "" : "Log in with this instance's admin key."}
    </p>
    {data ? <p id="status" class="status floating" role="status" aria-live="polite" /> : null}
    <LoginForm
      action={`${site.basePath}${ADMIN_PATH}/login`}
      label="Admin key"
      error={error}
      hidden={Boolean(data)}
    />

    <form id="logout-form" method="post" action={`${site.basePath}${ADMIN_PATH}/logout`} />
    <div id="dashboard" hidden={data ? undefined : true}>
      <p class="toolbar">
        <label for="server" hidden>
          Server
        </label>
        <select id="server" class="select" hidden />
        <span class="joined">
          <button id="refresh" class="button" type="button">
            Refresh
          </button>
          <select id="refresh-interval" class="select" aria-label="Auto-refresh">
            <option value="0">by hand</option>
            <option value="5" selected>
              every 5 s
            </option>
            <option value="30">every 30 s</option>
          </select>
        </span>
        <button id="logout" class="button" type="submit" form="logout-form">
          Log out
        </button>
      </p>

      <section aria-labelledby="system-title">
        <h2 id="system-title">System</h2>
        <div class="table-scroll">
          <table class="data-table stats-table">
            <tbody id="system-stats" />
          </table>
        </div>
      </section>

      <section id="logs" aria-labelledby="logs-title" hidden>
        <h2 id="logs-title">Requests, errors and logs</h2>
        <p id="logs-link" />
      </section>

      <section aria-labelledby="backup-title">
        <h2 id="backup-title">Backup</h2>
        <p class="hint">
          Every box as a zip or a tar. Items that delete when opened are left out. A backup larger
          than a request may be split in parts: see the clients page.
        </p>
        <p class="actions">
          <button id="backup-zip" class="button" type="button">
            Save zip
          </button>
          <button id="backup-tar" class="button" type="button">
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
              A backup of the instance or of a box (zip or tar).
            </p>
            <p class="actions">
              <button type="submit" class="button primary">
                Restore
              </button>
            </p>
          </fieldset>
        </form>
      </section>

      <section aria-labelledby="namespaces-title">
        <h2 id="namespaces-title">Boxes</h2>
        <input
          id="namespace-search"
          type="search"
          placeholder="Find a box"
          aria-label="Filter boxes"
        />
        <div class="table-scroll">
          <table class="data-table">
            <thead>
              <tr>
                <th>Box</th>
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
  </TextPage>
);
