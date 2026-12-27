// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import css from "./waiting.module.css";

/** As many as fill a phone. */
const CARDS = [0, 1, 2, 3, 4, 5];

/** The cards of a box that is still on its way: their shapes, and a word for who does not see them. */
export const Waiting = ({ name }: { name: string }) => (
  <>
    <p class={css.said} role="status">
      Opening {name}
    </p>
    <ul class={`wall ${css.wall}`} aria-hidden="true">
      {CARDS.map((card) => (
        <li key={card} />
      ))}
    </ul>
  </>
);
