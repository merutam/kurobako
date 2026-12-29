// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { StoredItem } from "../../domain/model";
import type { SiteView } from "./components/layout";
import { TextPage } from "./components/page";

/**
 * At the address of an item that opens a limited number of times: a preview or a script that follows
 * the link gets this page, and spends nothing.
 */
export const LimitedPage = ({
  site,
  item,
  url,
}: {
  site: SiteView;
  item: StoredItem;
  url: string;
}) => {
  const left = item.readsLeft;
  const times = left === undefined ? "once" : left === 1 ? "once more" : `${left} more times`;
  return (
    <TextPage site={site} heading="Limited item" low formats={{ json: `${url}.json` }}>
      {item.kind === "sealed" ? (
        <p>It opens {times}, and it is encrypted: open it from its box.</p>
      ) : (
        <>
          <p>It opens {times}, and is then deleted.</p>
          {/* A form, so that no browser fetches it ahead. */}
          <form class="toolbar" method="get" action={`${url}/c`}>
            <button class="button primary" type="submit">
              Open
            </button>
            <button class="button" type="submit" formaction={`${url}/d`}>
              Download
            </button>
          </form>
        </>
      )}
    </TextPage>
  );
};
