// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The media feed's stand-in: its code (media-feed-page.js) loads apart, once
// the page is idle and has media to show. Not on the first click: a page open
// since before a deployment would ask for a file that is gone.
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
        loading = null;
      },
    );
    return loading;
  };
  const show = async () => {
    if (!feed) await load();
    if (!feed) onError("Could not load the media view. Reload the page.");
  };
  const whenIdle = window.requestIdleCallback ?? ((run) => setTimeout(run, 500));

  if (asked()) void show();
  window.addEventListener("popstate", () => {
    if (!feed && asked()) void show();
  });

  return {
    open: async (entry) => {
      await show();
      feed?.open(entry);
    },
    update(next) {
      entries = next;
      feed?.update(next);
      if (next.length && !loading) whenIdle(() => void load());
    },
  };
};
