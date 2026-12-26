// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The home page's address opens the last plain box of this device (lib/recent.js keeps them), before
// anything shows. /#about is the page itself, as it is for who has no box yet, and for bots.
(() => {
  const base = document.documentElement.dataset.base ?? "";
  const { pathname, hash, origin } = window.location;
  if (pathname !== `${base}/` || hash) return;
  try {
    const [last] = JSON.parse(localStorage.getItem("kurobako-recent")) ?? [];
    const box = new URL(last.url);
    if (box.origin !== origin || box.hash || box.pathname === pathname) return;
    document.documentElement.hidden = true;
    window.location.replace(box.href);
  } catch {
    // No box, or no storage: the page shows.
  }
})();
