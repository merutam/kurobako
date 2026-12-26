// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// In a document's "On this page", the section being read (server/components/page.tsx).
document.addEventListener("DOMContentLoaded", () => {
  const links = [...document.querySelectorAll(".toc a")];
  const titles = links.map((link) => document.getElementById(link.hash.slice(1)));
  if (!links.length) return;
  const topOf = (title) => title?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY;
  /** A little under where a link leaves its title (scroll-padding-top in app/pages.css). */
  const LINE = 64;
  const sectionAt = () => {
    const { innerHeight, scrollY, location } = window;
    const passed = titles.findLastIndex((title) => topOf(title) < LINE);
    if (innerHeight + scrollY < document.documentElement.scrollHeight - 2) {
      return Math.max(passed, 0);
    }
    // At the end, the last ones cannot reach the top: the one asked for, or the last.
    const asked = links.findIndex(({ hash }) => hash === location.hash);
    return asked > passed ? asked : links.length - 1;
  };
  const mark = () => {
    const at = sectionAt();
    for (const [index, link] of links.entries()) {
      if (index === at) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  };
  window.addEventListener("scroll", mark, { passive: true });
  window.addEventListener("hashchange", mark);
  mark();
});
