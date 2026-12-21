// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The send form over the whole screen while writing, as social apps do. On a
// phone it opens as soon as the text is touched, and fits the part of the
// screen the keyboard leaves (the visual viewport), so the text is never
// under it; Back or [done] closes it. On a larger screen it opens with
// [expand] and closes with [done] or Escape.
import { element } from "../../lib/common.js";

const PHONE = "(pointer: coarse) and (max-width: 799px)";

/** `editor` is createTextEditor's: it fills the screen while open. */
export const createWritingMode = ({ form, textarea, editor }) => {
  const expand = element("#expand-toggle");
  const done = element("#writing-done");
  const root = document.documentElement;
  const phone = window.matchMedia(PHONE);
  let open = false;
  /** Whether Back is ours to close it with. */
  let pushed = false;

  const follow = () => {
    const view = window.visualViewport;
    root.style.setProperty("--writing-top", `${view?.offsetTop ?? 0}px`);
    root.style.setProperty("--writing-height", `${view?.height ?? window.innerHeight}px`);
  };

  const enter = () => {
    if (open) return;
    open = true;
    follow();
    root.classList.add("writing");
    form.classList.add("writing");
    editor.setFill(true);
    done.hidden = false;
    if (phone.matches) {
      window.history.pushState({ writing: true }, "", window.location.href);
      pushed = true;
    }
  };

  /** `back`: false when Back already took the history entry. */
  const leave = ({ back = true } = {}) => {
    if (!open) return;
    open = false;
    root.classList.remove("writing");
    form.classList.remove("writing");
    editor.setFill(false);
    done.hidden = true;
    if (pushed) {
      pushed = false;
      if (back) window.history.back();
    }
    // Closes the keyboard, which would open the screen again.
    if (phone.matches) textarea.blur();
    form.scrollIntoView({ block: "nearest" });
  };

  for (const type of ["resize", "scroll"]) {
    window.visualViewport?.addEventListener(type, () => {
      if (open) follow();
    });
  }
  textarea.addEventListener("focus", () => {
    if (phone.matches) enter();
  });
  expand.addEventListener("click", () => {
    enter();
    textarea.focus();
  });
  done.addEventListener("click", () => leave());
  // What a send says (sent, or why not) shows on the page.
  form.addEventListener("submit", () => leave());
  window.addEventListener("popstate", () => {
    if (pushed && window.history.state?.writing !== true) {
      pushed = false;
      leave({ back: false });
    }
  });
  form.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !open || event.defaultPrevented) return;
    // Escape closes an open popup first (the send settings).
    if (form.querySelector(":popover-open")) return;
    event.preventDefault();
    leave();
    if (!phone.matches) textarea.focus();
  });

  return { leave };
};
