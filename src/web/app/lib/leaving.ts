// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// On the way to another page. Firefox decides at the click whether to keep this one, so that Back
// brings it at once, and it keeps none with a connection open. So whoever has a connection ends it
// first, which takes a round trip, and only then does the page go.

import { holdBack, marked } from "./back";

type Leaving = () => Promise<unknown>;
const listeners = new Set<Leaving>();
/** Without an answer, it goes anyway. */
const MOST_MS = 300;

/** Sooner than this the next page is here, and to show anything would only blink. */
const SOON_MS = 150;
/** It did not go after all: a download, or a connection given up. */
const GIVEN_UP_MS = 60_000;

/** Where to: the name of a box, or null for any other page. */
type Way = { box: string | null };
let way: Way | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const watchers = new Set<(way: Way | null) => void>();
const say = (next: Way | null) => {
  clearTimeout(timer);
  way = next;
  holdBack(Boolean(next));
  for (const watcher of watchers) watcher(next);
  if (next) timer = setTimeout(() => say(null), GIVEN_UP_MS);
};
/**
 * Until the next page answers, this one stays on screen as if nothing had been pressed, and an
 * installed app has no bar of the browser's to tell. So it says so itself.
 */
const setOut = (next: Way) => {
  clearTimeout(timer);
  timer = setTimeout(() => say(next), SOON_MS);
};
/** Calls back as one is on the way, and with null if it stays after all. */
export const onTheWay = (watcher: (way: Way | null) => void) => {
  watchers.add(watcher);
  watcher(way);
  return () => void watchers.delete(watcher);
};

const leave = async (address: string) => {
  const late = new Promise((resolve) => setTimeout(resolve, MOST_MS));
  await Promise.race([Promise.all([...listeners].map((ends) => ends())), late]);
  // Back from there leads to this page, and not to a window that was open over it.
  if (marked()) window.location.replace(address);
  else window.location.assign(address);
};

/** `box`: its name, when it goes to one. */
export const goTo = (address: string, box: string | null = null) => {
  setOut({ box });
  return leave(address);
};

/** What the browser saves, and the page stays. */
const isSaved = ({ pathname }: URL) => /\.(?:zip|tar)$|\/d$/.test(pathname);

const clicked = (event: MouseEvent) => {
  if (event.defaultPrevented) return;
  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element && event.target.closest("a[href]");
  if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.download) return;
  const to = new URL(link.href);
  const { origin, pathname, search } = window.location;
  // Another part of this page.
  if (to.hash && to.origin === origin && to.pathname === pathname && to.search === search) return;
  if (!isSaved(to)) setOut({ box: null });
  if (!listeners.size) return;
  event.preventDefault();
  if (isSaved(to)) return void leave(link.href);
  void goTo(link.href);
};

/** For the pages of the site: follows their links, and what to do while one is on the way. */
export const followLeaving = () => {
  document.addEventListener("click", clicked);
  // Kept as it was left, and shown again; or Back pressed before the other came.
  for (const event of ["pageshow", "popstate"]) window.addEventListener(event, () => say(null));
};

/** `ends` is done when the page may go. */
export const onLeaving = (ends: Leaving) => {
  listeners.add(ends);
  return () => void listeners.delete(ends);
};
