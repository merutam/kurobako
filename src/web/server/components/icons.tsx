// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

/**
 * The identity sheet's mark: a box open at the top, turned 45°, Koma peeking
 * over its edge and the accent's cursor on the right face. Native Hono JSX,
 * drawn in the text's color, its faces tinted from the ground it sits on
 * (`--logo-ground`): the page, or the home page's plate.
 */
export const KurobakoMark = ({ size = 32, weight = 7 }: { size?: number; weight?: number }) => (
  <svg class="site-logo" viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
    <g
      transform="translate(0 -4)"
      stroke="currentColor"
      stroke-width={weight}
      stroke-linejoin="round"
    >
      <path d="M60 62L26 45L60 28L94 45Z" class="logo-top" />
      <path
        transform="translate(42 12) scale(.6)"
        stroke="none"
        fill="currentColor"
        fill-rule="evenodd"
        d="M10 96Q4 96 4 90L4 12Q4 4 10 8L28 22Q30 23.5 32 22L50 8Q56 4 56 12L56 90Q56 96 50 96Z M15 41a3 3 0 0 1 6 0v12a3 3 0 0 1-6 0Z M39 41a3 3 0 0 1 6 0v12a3 3 0 0 1-6 0Z"
      />
      <path d="M26 45L60 62V110L26 93Z" class="logo-front" />
      <path d="M60 62L94 45V93L60 110Z" class="logo-side" />
      <path
        d="M69 89.5L83 82.5"
        class="logo-cursor"
        stroke-width={weight + 1.5}
        stroke-linecap="round"
      />
    </g>
  </svg>
);

/**
 * The same mark drawn large on its plate, the identity's one illustration:
 * the plate is the theme's chip color, the mark the theme's ink and accent.
 */
export const KurobakoPlate = () => (
  <figure class="plate" aria-hidden="true">
    <KurobakoMark size={118} weight={3.5} />
    <span class="plate-text" lang="ja">
      ここに置いておく
    </span>
  </figure>
);
