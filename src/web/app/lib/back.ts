// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// Back closes what is open over the page. On a phone, Back (the gesture or the button) is how one
// leaves a window, but not every browser knows it: Firefox for Android goes to the page before, or
// out of Kurobako when there is none. So each thing open has a history entry of its own, at the same
// address and marked with how many are open. Back leaves that entry, and the topmost one closes;
// closed another way, its entry is stepped out of. From mado and yami (their back-closes.ts).
//
// Touch screens only: with a mouse, Back is about pages.

/** What closes each thing open, the topmost last. */
const layers: (() => void)[] = [];
let check = () => {};
/** Our own step back, until the browser has made it. */
let stepping = false;
let onStepped = () => {};
/** The page is becoming another (here.tsx): a step back now would undo that. */
let turning = false;

/** Says that something is open. What it gives back says that it is not any more. */
export const opened = (close: () => void) => {
  layers.push(close);
  check();
  return () => {
    layers.splice(layers.indexOf(close), 1);
    check();
  };
};

/** How many things the page's history says are open. */
export const marked = () => (window.history.state as { over?: number } | null)?.over ?? 0;

/** Done once no step back is on its way; none is taken until `resumesStepping`. */
export const stopsStepping = async () => {
  turning = true;
  if (stepping) {
    await new Promise<void>((resolve) => {
      onStepped = resolve;
    });
  }
};

export const resumesStepping = () => {
  turning = false;
  check();
};

/** Each page of the site calls it once. */
export const backCloses = () => {
  if (!matchMedia("(pointer: coarse)").matches) return;
  let timer = 0;
  const settle = () => {
    if (stepping || turning) return;
    const have = marked();
    for (let n = have + 1; n <= layers.length; n += 1) window.history.pushState({ over: n }, "");
    if (layers.length < have) {
      stepping = true;
      window.history.go(layers.length - have);
    }
  };
  // Later: one window may be taking another's place.
  check = () => {
    clearTimeout(timer);
    timer = window.setTimeout(settle);
  };
  window.addEventListener("popstate", () => {
    const own = stepping;
    stepping = false;
    onStepped();
    // One that asks before it closes stays, and gets an entry again.
    if (!own) for (const close of layers.slice(marked()).reverse()) close();
    check();
  });
  // Come back to, or reloaded, with an entry of something that is not open any more.
  window.addEventListener("pageshow", () => {
    stepping = false;
    check();
  });
};
