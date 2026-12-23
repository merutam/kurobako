// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// "← back" on the pages the footer leads to (layout.tsx): to the page the reader
// was on, as it was. Without a page of this site before it, or without the
// Navigation API, the link goes where it says: home.
document.addEventListener("click", (event) => {
  if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const { navigation } = window;
  if (!event.target.closest?.("[data-back]") || !navigation?.currentEntry) return;
  // Past the sections (#api) visited here: those are entries of this same page.
  const previous = navigation
    .entries()
    .slice(0, navigation.currentEntry.index)
    .findLast((entry) => !entry.sameDocument);
  if (!previous) return;
  event.preventDefault();
  navigation.traverseTo(previous.key);
});
