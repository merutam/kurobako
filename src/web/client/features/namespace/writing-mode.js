// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// A form over the whole screen while writing, as social apps do, with its
// buttons in a bar on top. On a phone it opens as soon as the text is touched,
// and fits the part of the screen the keyboard leaves (the visual viewport),
// so neither the text nor the bar is ever under it; Back or [close] closes it.
// On a larger screen [expand] opens it, and [shrink] or Escape closes it.

const PHONE = "(pointer: coarse) and (max-width: 799px)";

/**
 * `editor` is createTextEditor's: it fills the screen while open. `close` and
 * `footer` are the send form's: its button to close, and what becomes the bar.
 * `onBack` takes Back over (an item's edit, which may have changes to lose).
 */
export const createWritingMode = ({
  form,
  part,
  textarea,
  editor,
  close = null,
  footer = null,
  onBack = null,
}) => {
  const expand = part("expand-toggle");
  const fieldset = form.querySelector("fieldset");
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
  const hold = () => {
    window.history.pushState({ writing: true }, "", window.location.href);
    pushed = true;
  };
  const show = (on) => {
    open = on;
    root.classList.toggle("writing", on);
    form.classList.toggle("writing", on);
    editor.setFill(on);
    expand.textContent = on ? "shrink" : "expand";
    if (close) close.hidden = !on || !phone.matches;
    if (footer) fieldset[on ? "prepend" : "append"](footer);
  };

  const enter = () => {
    if (open) return;
    follow();
    show(true);
    if (phone.matches) hold();
  };

  /** `back`: false when Back already took the history entry. */
  const leave = ({ back = true } = {}) => {
    if (!open) return;
    show(false);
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
    if (open) leave();
    else enter();
    textarea.focus();
  });
  close?.addEventListener("click", () => leave());
  window.addEventListener("popstate", () => {
    if (!pushed || window.history.state?.writing === true) return;
    pushed = false;
    if (onBack) onBack();
    else leave({ back: false });
  });
  form.addEventListener("keydown", (event) => {
    // On a phone, an edit's Escape cancels it, as Back does.
    if (event.key !== "Escape" || !open || event.defaultPrevented) return;
    if (onBack && phone.matches) return;
    // Escape closes an open popup first (the send settings).
    if (form.querySelector(":popover-open")) return;
    event.preventDefault();
    leave();
    if (!phone.matches) textarea.focus();
  });

  return {
    leave,
    /** Back is ours again, after `onBack` kept it open. */
    hold,
    isOpen: () => open,
    /** Open from the start where touching the text would open it. */
    begin() {
      if (phone.matches) enter();
    },
  };
};
