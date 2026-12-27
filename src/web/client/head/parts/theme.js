// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Classic, in <head>, so the saved theme applies before the first paint. No
// module, so it guards localStorage itself instead of importing common.js.
(() => {
  const storageKey = "kurobako-theme";
  const themes = ["auto", "light", "dark"];

  const readTheme = () => {
    try {
      const saved = localStorage.getItem(storageKey);
      return themes.includes(saved) ? saved : "auto";
    } catch {
      return "auto";
    }
  };

  // Not data-theme, which is Claude's to set on the page inside it (app/tokens.css).
  document.documentElement.dataset.mode = readTheme();
  // The app's (src/web/app/lib/look.ts), which writes it as JSON.
  try {
    const look = JSON.parse(localStorage.getItem("kurobako-look"));
    if (typeof look === "string") document.documentElement.dataset.look = look;
    // The ground of the page before this one, so that a phone's bars do not blink between them.
    const ground = JSON.parse(localStorage.getItem("kurobako-ground"));
    if (typeof ground === "string") {
      const meta = document.createElement("meta");
      meta.name = "theme-color";
      meta.content = ground;
      document.head.append(meta);
    }
  } catch {}
})();
