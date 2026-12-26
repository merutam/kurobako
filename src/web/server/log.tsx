// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { type AccessLogEntry, deviceOf, locationOf } from "../../domain/visits";
import type { SiteView } from "./components/layout";
import { TextPage } from "./components/page";

/** "2026-12-13T07:18:01.746Z" as "2026-12-13 07:18": the page says the zone once. */
const minuteOf = (iso: string) => iso.slice(0, 16).replace("T", " ");

export const LogPage = ({
  site,
  name,
  jsonHref,
  entries,
}: {
  site: SiteView;
  /** null for an encrypted box: only the browser knows it (client/pages/log.js). */
  name: string | null;
  jsonHref: string;
  entries: AccessLogEntry[];
}) => (
  <TextPage
    site={site}
    heading="Access log"
    {...(name === null ? { scripts: ["log"] } : { title: `/${name} access log · Kurobako` })}
  >
    <p class="intro">
      <a id="log-box" href={name === null ? undefined : `${site.basePath}/${name}`}>
        {name === null ? "An encrypted box" : `/${name}`}
      </a>
      , {entries.length} IP{entries.length === 1 ? "" : "s"}, times in UTC,{" "}
      <a href={jsonHref}>as JSON</a>
    </p>
    {entries.length ? (
      <ol class="log">
        {entries.map((entry) => (
          <li>
            <strong>{locationOf(entry) || "Unknown place"}</strong>
            <time datetime={entry.lastSeenAt}>{minuteOf(entry.lastSeenAt)}</time>
            <span title={entry.userAgent}>{deviceOf(entry.userAgent) || "Unknown device"}</span>
            <span>
              {entry.hits} request{entry.hits === 1 ? "" : "s"}
            </span>
            <code>{entry.ip}</code>
            <code title={entry.lastPath}>
              {entry.lastMethod} {entry.lastPath}
            </code>
          </li>
        ))}
      </ol>
    ) : (
      <p>Nobody yet.</p>
    )}
  </TextPage>
);
