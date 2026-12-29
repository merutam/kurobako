// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { CLIENTS_PATH, LICENSES_PATH, PROTOCOL_PATH } from "../../../domain/routing";
import css from "./site-links.module.css";

const PLACES = [
  ["About", "/#about"],
  ["Clients", CLIENTS_PATH],
  ["Protocol", PROTOCOL_PATH],
  ["Licenses", LICENSES_PATH],
] as const;
const SOURCE = "https://github.com/merutam/kurobako";

/** The site's other pages, and its source with the version this is. `home` is the first of them. */
export const SiteLinks = ({ home }: { home: string }) => {
  const site = home.slice(0, home.indexOf("/#"));
  const { version = "", versionTitle = "" } = document.documentElement.dataset;
  const here = window.location.pathname.slice(site.length);
  return (
    <nav class={css.links} aria-label="Site">
      {PLACES.map(([name, path]) => (
        <a
          key={path}
          href={site + path}
          aria-current={path.replace("#about", "") === here ? "page" : undefined}
        >
          {name}
        </a>
      ))}
      <a
        class={css.source}
        href={SOURCE}
        target="_blank"
        rel="noopener"
        title={`Version ${versionTitle}`}
      >
        Source {version}
      </a>
    </nav>
  );
};
