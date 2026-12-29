// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import css from "./problem.module.css";

/** Why something did not work. */
export const Problem = ({ children }: { children: ComponentChildren }) => (
  <p class={`error ${css.problem}`} role="alert">
    {children}
  </p>
);
