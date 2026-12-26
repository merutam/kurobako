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

  const applyTheme = (value) => {
    if (value === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = value;
  };

  applyTheme(readTheme());
  // The app's (src/web/app/lib/look.ts), which writes it as JSON.
  try {
    const look = JSON.parse(localStorage.getItem("kurobako-look"));
    if (typeof look === "string") document.documentElement.dataset.look = look;
  } catch {}
})();
