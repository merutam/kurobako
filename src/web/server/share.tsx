// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Android's Share menu leads here; what was shared waits on the device (public/sw.js).
import type { SiteView } from "./components/layout";
import { Page, Titled } from "./components/page";

/** Drawn by the app (app/entries/share.tsx). */
export const SharePage = ({ site }: { site: SiteView }) => (
  <Page site={site} title="Share · Kurobako" entry="share" config noIndex>
    <header class="top">
      <Titled>
        <h1>Share</h1>
      </Titled>
    </header>
    <main class="main low" id="share" />
  </Page>
);
