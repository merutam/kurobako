// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// How what opens over the page comes and goes. A <dialog> that is no longer drawn is gone at once;
// here it stays a moment more, out of reach, to leave as it came (windows.css says how). One that
// takes another's place grows out of it instead, and the page behind does not flash.
import "../windows.css";

type Left = { dialog: HTMLDialogElement; size: DOMRect; scrolled: [Element, number][] };
/** What was closed in this same redraw. */
let left: Left[] = [];

const TIME = { duration: 200, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" };
/** Whether things may move: not for who asked their system for less of it. */
export const moves = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs `then` once nothing of its own moves any more. */
const settled = (node: Element, then: () => void) =>
  Promise.allSettled(node.getAnimations().map(({ finished }) => finished)).then(then);

const showOut = () => {
  const all = left;
  left = [];
  if (!moves()) return;
  for (const { dialog, size, scrolled } of all) {
    dialog.inert = true;
    dialog.ariaHidden = "true";
    dialog.classList.remove("instead");
    dialog.classList.add("leaving");
    // Its fields answer to no name: the ones of another window may have the same.
    for (const node of dialog.querySelectorAll("[aria-label]")) node.removeAttribute("aria-label");
    // What it showed may be elsewhere by now, as a sound that plays on.
    dialog.style.height = `${size.height}px`;
    dialog.setAttribute("open", "");
    const veil = document.createElement("div");
    veil.className = "veil";
    document.body.append(veil, dialog);
    for (const [node, top] of scrolled) node.scrollTop = top;
    void settled(veil, () => veil.remove());
    void settled(dialog, () => dialog.remove());
  }
};

/** Just before it is taken off the page. */
export const windowLeaves = (dialog: HTMLDialogElement) => {
  const scrolled: Left["scrolled"] = [];
  for (const node of dialog.querySelectorAll("*")) {
    if (node.scrollTop) scrolled.push([node, node.scrollTop]);
    if (node instanceof HTMLVideoElement) node.pause();
  }
  if (!left.length) queueMicrotask(showOut);
  left.push({ dialog, size: dialog.getBoundingClientRect(), scrolled });
};

/** Once it is open, before it is painted. */
export const windowEnters = (dialog: HTMLDialogElement) => {
  const before = left.find((one) => one.dialog.matches(".window") && dialog.matches(".window"));
  if (!before) return;
  left = [];
  if (!moves()) return;
  dialog.classList.add("instead");
  const { width, height } = dialog.getBoundingClientRect();
  dialog.animate(
    [
      { width: `${before.size.width}px`, height: `${before.size.height}px` },
      { width: `${width}px`, height: `${height}px` },
    ],
    TIME,
  );
};
