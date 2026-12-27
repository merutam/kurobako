// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { SiteView } from "./components/layout";
import { TextPage } from "./components/page";

/**
 * What a person following a link sees where a client would get
 * `{"error": "…"}` (app.ts): the same words, and a way on.
 */
export const ErrorPage = ({
  site,
  status,
  message,
}: {
  site: SiteView;
  status: number;
  message: string;
}) => {
  const heading = status === 404 ? "Not found" : "This did not open";
  return (
    <TextPage site={site} heading={heading} low>
      <p class="intro">
        {message === `${heading}.` ? "Nothing is at this address. Check how it is typed." : message}
      </p>
      <p>
        <a class="button" href={`${site.basePath}/`}>
          Open a box
        </a>
      </p>
    </TextPage>
  );
};
