// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { Choices } from "./choices";
import { BackLink, Heading } from "./layout";

export const MediaFeed = () => (
  <section id="media-feed" class="media-feed" aria-labelledby="media-feed-title" hidden>
    <BackLink id="media-feed-back" href=".">
      items
    </BackLink>
    <div class="media-feed-heading">
      <Heading level={1} id="media-feed-title" jp="写真と動画">
        Media
      </Heading>
      <span class="media-feed-options">
        <Choices
          id="media-view"
          label="view"
          name="Media view"
          choices={[
            ["list", "list"],
            ["grid", "grid"],
            ["details", "details"],
          ]}
          current="list"
        />
        <Choices
          id="media-filter"
          label="show"
          name="Filter media"
          choices={[
            ["all", "all"],
            ["images", "images"],
            ["videos", "videos"],
            ["audios", "audio"],
          ]}
          current="all"
        />
      </span>
    </div>
    <div id="media-feed-list" class="media-feed-list" />
  </section>
);
