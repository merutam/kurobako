// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// On the way to another page. Firefox decides at the click whether to keep this one, so that Back
// brings it at once, and it keeps none with a connection open. So whoever has a connection ends it
// first, which takes a round trip, and only then does the page go.

import { marked } from "./back";

type Leaving = () => Promise<unknown>;
const listeners = new Set<Leaving>();
/** Without an answer, it goes anyway. */
const MOST_MS = 300;

export const goTo = async (address: string) => {
  const late = new Promise((resolve) => setTimeout(resolve, MOST_MS));
  await Promise.race([Promise.all([...listeners].map((ends) => ends())), late]);
  // Back from there leads to this page, and not to a window that was open over it.
  if (marked()) window.location.replace(address);
  else window.location.assign(address);
};

const clicked = (event: MouseEvent) => {
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element && event.target.closest("a[href]");
  if (!(link instanceof HTMLAnchorElement) || link.target === "_blank") return;
  // By the attribute: without a name of its own, its value is empty.
  if (link.hasAttribute("download")) return;
  event.preventDefault();
  void goTo(link.href);
};

/** `ends` is done when the page may go. */
export const onLeaving = (ends: Leaving) => {
  if (!listeners.size) document.addEventListener("click", clicked);
  listeners.add(ends);
  return () => {
    listeners.delete(ends);
    if (!listeners.size) document.removeEventListener("click", clicked);
  };
};
