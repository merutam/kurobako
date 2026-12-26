// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import css from "./brand.module.css";

/**
 * The identity's mark and name: a box open at the top, turned 45°, Koma peeking over its edge and
 * the cursor on its right face. Drawn in the text's color.
 */
export const Brand = ({ href }: { href: string | null }) => {
  const inside = (
    <>
      <svg viewBox="0 0 120 120" width={36} height={36} aria-hidden="true">
        <g
          transform="translate(0 -4)"
          stroke="currentColor"
          stroke-width={7}
          stroke-linejoin="round"
        >
          {/* Without its back corner, which would show between the ears. */}
          <path d="M60 62L26 45L54 31H66L94 45Z" class={css.top} />
          <g transform="translate(42 12) scale(.6)" stroke="none">
            <path
              fill="currentColor"
              d="M10 96Q4 96 4 90L4 12Q4 4 10 8L28 22Q30 23.5 32 22L50 8Q56 4 56 12L56 90Q56 96 50 96Z"
            />
            {/* Over the lid's edge, not holes through to it. */}
            <path
              class={css.top}
              d="M15 41a3 3 0 0 1 6 0v12a3 3 0 0 1-6 0Z M39 41a3 3 0 0 1 6 0v12a3 3 0 0 1-6 0Z"
            />
          </g>
          <path d="M26 45L60 62V110L26 93Z" class={css.front} />
          <path d="M60 62L94 45V93L60 110Z" class={css.side} />
          <path d="M70 86.5L84 79.5V87.5L70 94.5Z" class={css.cursor} stroke-width="3" />
        </g>
      </svg>
      Kurobako
    </>
  );
  return href ? (
    <a class={css.brand} href={href}>
      {inside}
    </a>
  ) : (
    <p class={css.brand}>{inside}</p>
  );
};
