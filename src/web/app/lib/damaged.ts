// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A browser stops at the first damaged part of a sound or a video, where other players skip it with
// a hiccup. This skips it too.

/** In seconds: the least to skip, and more each time that it does not get past. */
const STEP = 0.5;
const GROWTH = 1.5;
/** Each skip is a request or two: of a file damaged all over, not too many. */
const MOST_SKIPS = 60;

/** For one player: what to call when it stops with an error. Says whether it goes on. */
export const createSkipper = () => {
  let before = Number.NEGATIVE_INFINITY;
  let step = STEP;
  let skips = 0;
  return (media: HTMLMediaElement) => {
    // Firefox decodes ahead, so the damage may be a little after this.
    const { currentTime: at, duration, error } = media;
    // Any other error is not about a part of it: it did not come, or is of a kind not played here.
    if (error?.code !== MediaError.MEDIA_ERR_DECODE) return false;
    step = at - before <= step + STEP ? step * GROWTH : STEP;
    before = at;
    skips += 1;
    if (skips > MOST_SKIPS || !(at + step < duration)) return false;
    media.load();
    media.currentTime = at + step;
    media.play().catch(() => {});
    return true;
  };
};
