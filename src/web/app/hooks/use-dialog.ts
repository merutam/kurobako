// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { TargetedEvent } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { opened } from "../lib/back";
import { followKeyboard } from "../lib/keyboard";
import { windowEnters, windowLeaves } from "../lib/windows";

/** What makes a <dialog> modal for as long as it is drawn. */
export const useDialog = (onClose: () => void) => {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Before the next paint: what is typed right after the tap already lands inside.
  useLayoutEffect(() => {
    const before = document.activeElement;
    const ringed = before?.matches(":focus-visible");
    const dialog = ref.current;
    followKeyboard();
    dialog?.showModal();
    // Not its first field, which would bring up a phone's keyboard unasked.
    dialog?.focus();
    if (dialog) windowEnters(dialog);
    const closed = opened(() => close.current());
    return () => {
      closed();
      if (dialog) windowLeaves(dialog);
      // While it is open, nothing outside it takes the focus. Whoever drew it knows it is gone.
      dialog?.addEventListener("close", (event) => event.stopImmediatePropagation(), true);
      dialog?.close();
      // As it was: a click leaves no ring.
      if (!(before instanceof HTMLElement)) return;
      // The dialog gave it back already: WebKit with a ring, which focusing it again would not take.
      if (before.matches(":focus-visible") && !ringed) before.blur();
      before.focus({ focusVisible: ringed } as FocusOptions);
    };
  }, []);
  return {
    ref,
    tabIndex: -1,
    onCancel: (event: TargetedEvent<HTMLDialogElement>) => {
      // A file chooser left without choosing says "cancel" too.
      if (event.target !== ref.current) return;
      // Whoever opened it decides: an edit may ask first.
      event.preventDefault();
      onClose();
    },
    onClose,
  };
};
