// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { Heading, Layout, type SiteView } from "./components/layout";

const NOT_FOUND = ["Not found", "見つかりません"] as const;
const REFUSED = ["This did not open", "開けませんでした"] as const;

/**
 * What a person following a link sees where a client would get
 * `{"error": "…"}` (app.ts): the same words, and the footer's way home.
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
  const [title, jp] = status === 404 ? NOT_FOUND : REFUSED;
  return (
    <Layout site={site} title={`${title} · Kurobako`} scripts={[]} noIndex>
      <Heading level={1} jp={jp}>
        {title}
      </Heading>
      <p class="intro">
        {message === `${title}.` ? "Nothing is at this address. Check how it is typed." : message}
      </p>
      <p>
        <a href={`${site.basePath}/`}>Open a namespace</a>
      </p>
    </Layout>
  );
};
