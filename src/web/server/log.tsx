// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { type AccessLogEntry, deviceOf, locationOf } from "../../domain/visits";
import { BackLink, Heading, Layout, type SiteView } from "./components/layout";

/** "2026-12-13T07:18:01.746Z" as "2026-12-13 07:18": the page says the zone once. */
const minuteOf = (iso: string) => iso.slice(0, 16).replace("T", " ");

const LogContent = ({
  title,
  backHref,
  jsonHref,
  entries,
}: {
  title: string;
  backHref: string | null;
  jsonHref: string;
  entries: AccessLogEntry[];
}) => (
  <>
    {/* Back to the namespace, by its name: an encrypted one's comes from the fragment. */}
    <BackLink
      href={backHref ?? "#"}
      id={backHref ? undefined : "log-back"}
      rowId={backHref ? undefined : "log-back-row"}
      hidden={backHref ? undefined : true}
    >
      <span id="log-title">{title}</span>
    </BackLink>
    <Heading level={1} jp="アクセス記録">
      Access log
    </Heading>
    <p class="intro page-meta">
      <span>
        {entries.length} IP{entries.length === 1 ? "" : "s"}, times in UTC
      </span>
      <a href={jsonHref}>as json</a>
    </p>
    {entries.length ? (
      <ol class="log-list">
        {entries.map((entry) => (
          <li class="log-entry">
            <p class="log-line">
              <code class="log-ip">{entry.ip}</code>
              {locationOf(entry) ? <span class="log-where">{locationOf(entry)}</span> : null}
              <span class="log-hits">
                {entry.hits} request{entry.hits === 1 ? "" : "s"}
              </span>
              <time class="log-seen" datetime={entry.lastSeenAt}>
                {minuteOf(entry.lastSeenAt)}
              </time>
            </p>
            <p class="log-line log-last">
              <span class="log-request">
                <span class="log-method">{entry.lastMethod}</span>{" "}
                <code class="log-path" title={entry.lastPath}>
                  {entry.lastPath}
                </code>
              </span>
              <span class="log-agent" title={entry.userAgent}>
                {deviceOf(entry.userAgent) || "—"}
              </span>
            </p>
          </li>
        ))}
      </ol>
    ) : (
      <p class="empty">No entries.</p>
    )}
  </>
);

export const LogPage = ({
  site,
  title,
  backHref,
  jsonHref,
  entries,
}: {
  site: SiteView;
  title: string;
  /** null for an encrypted namespace, whose address only the browser knows. */
  backHref: string | null;
  jsonHref: string;
  entries: AccessLogEntry[];
}) => (
  <Layout
    site={site}
    title={`${title} access log · Kurobako`}
    scripts={["log"]}
    back="none"
    // Its title comes from the page's fragment, so it waits like the namespace does.
    decrypting={backHref === null ? "Decrypting access log…" : undefined}
  >
    <LogContent title={title} backHref={backHref} jsonHref={jsonHref} entries={entries} />
  </Layout>
);
