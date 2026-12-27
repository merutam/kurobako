// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A phone's keyboard comes up over the page, and most browsers do not tell the page's layout. How
// much of the foot it covers is `--keys`, and how far the browser moved the page up for it `--pan`:
// a window's foot, with its buttons, stays right over the keyboard (panel.module.css).

/** Less than this is an address bar on its way, and not a keyboard. */
const LEAST = 120;
let follows = false;

/** Whoever opens a window calls it; it starts once. */
export const followKeyboard = () => {
  const view = window.visualViewport;
  if (follows || !view) return;
  follows = true;
  const look = () => {
    const covered = window.innerHeight - view.height;
    // Zoomed in, what is seen is smaller too.
    const up = covered > LEAST && view.scale < 1.01;
    const { style } = document.documentElement;
    style.setProperty("--keys", up ? `${Math.max(0, covered - view.offsetTop)}px` : "0px");
    style.setProperty("--pan", up ? `${view.offsetTop}px` : "0px");
  };
  view.addEventListener("resize", look);
  view.addEventListener("scroll", look);
  look();
};
