// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import css from "./keys.module.css";

/** What this device calls the key that goes with others. */
export const MOD = /Mac|iP/.test(navigator.userAgent) ? "⌘" : "Ctrl";

/**
 * The keys that do what a button does, on it: for the eyes alone, and only beside a mouse. Drawn by
 * the stylesheet, so that they are no part of the button's text.
 */
export const Keys = ({ mod, children }: { mod?: boolean; children: string }) => (
  <span class={css.keys} aria-hidden="true" data-keys={mod ? `${MOD} ${children}` : children} />
);
