// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

const installed = window.matchMedia("(display-mode: standalone)");

/**
 * For a link that leaves the page on screen. Installed, the site's own open in its place: a new
 * window has nothing behind it, so a phone's Back would close the app.
 */
export const newTab = (href: string) =>
  installed.matches && new URL(href, window.location.href).origin === window.location.origin
    ? {}
    : { target: "_blank", rel: "noopener noreferrer" };

/** Opens it as a link would, for what cannot be one. */
export const openLink = (href: string) => {
  const link = Object.assign(document.createElement("a"), { href, ...newTab(href) });
  // In the page, for who follows its links by its own way.
  document.body.append(link);
  link.click();
  link.remove();
};
