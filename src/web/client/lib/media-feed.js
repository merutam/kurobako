// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The media feed's stand-in: most visits never open it, so its code
// (media-feed-page.js) loads the first time it shows, by a click, by Back or
// Forward, or from an address with ?media=.
import { h } from "../shared/dom.js";
import { choiceGroup, element, storage } from "./common.js";
import { viewImage } from "./image-viewer.js";
import { audioPlayer, itemSummary, videoPlayer } from "./items.js";

const asked = () => new URL(window.location.href).searchParams.has("media");

export const createMediaFeed = ({ sourceOf, onError }) => {
  let feed = null;
  let loading = null;
  let entries = [];

  const load = () => {
    loading ??= import("./media-feed-page.js").then(
      ({ createMediaFeedPage }) => {
        // Handed over, not imported there: shared modules would become a chunk every page waits for.
        feed = createMediaFeedPage(sourceOf, {
          h,
          choiceGroup,
          element,
          storage,
          viewImage,
          audioPlayer,
          itemSummary,
          videoPlayer,
        });
        feed.update(entries);
      },
      () => {
        // A deployment may have replaced the file: try again next time.
        loading = null;
        onError("Could not load the media view. Reload the page.");
      },
    );
    return loading;
  };

  if (asked()) void load();
  window.addEventListener("popstate", () => {
    if (!feed && asked()) void load();
  });

  return {
    open: async (entry) => {
      if (!feed) await load();
      feed?.open(entry);
    },
    update(next) {
      entries = next;
      feed?.update(next);
    },
  };
};
