// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Installed, Chrome on Android has no address bar, yet its 56 px come and go in the units: with
// 1058 px to see, a box just opened has a dvh of 1115, and a page one comes back to from a plain text
// an svh of 1002. Only the window's own height was right every time, so it takes the place of the
// styles' --screen (app/tokens.css), which is right for the others.
(() => {
  if (!/Chrome\//.test(navigator.userAgent)) return;
  if (!window.matchMedia("(display-mode: standalone)").matches) return;
  const measure = () => {
    document.documentElement.style.setProperty("--screen", `${window.innerHeight}px`);
  };
  measure();
  for (const event of ["resize", "load", "pageshow"]) window.addEventListener(event, measure);
})();
