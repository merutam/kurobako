// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A picture on the whole screen: the browser's full screen where it allows one
// (iPhones allow it for videos only), else a dialog over the page. A click or
// Esc closes it.
import { h } from "../shared/dom.js";

const inDialog = (shown, label) => {
  const dialog = h("dialog", { class: "image-viewer", "aria-label": label }, shown);
  dialog.addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
};

/** @param {HTMLImageElement} image */
export const viewImage = (image) => {
  const label = image.alt || "Image";
  const shown = h("img", {
    class: "image-viewer-picture",
    src: image.currentSrc || image.src,
    alt: image.alt,
  });
  if (!document.fullscreenEnabled) {
    inDialog(shown, label);
    return;
  }
  const viewer = h("div", { class: "image-viewer", role: "img", "aria-label": label }, shown);
  const left = () => {
    if (document.fullscreenElement === viewer) return;
    document.removeEventListener("fullscreenchange", left);
    viewer.remove();
    image.focus();
  };
  viewer.addEventListener("click", () => void document.exitFullscreen());
  document.addEventListener("fullscreenchange", left);
  document.body.append(viewer);
  viewer.requestFullscreen().catch(() => {
    document.removeEventListener("fullscreenchange", left);
    viewer.remove();
    inDialog(shown, label);
  });
};
