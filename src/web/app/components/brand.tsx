// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import css from "./brand.module.css";
import { Mark } from "./mark";

/** The mark and the name. */
export const Brand = ({ href }: { href: string }) => (
  <a class={css.brand} href={href}>
    <Mark size={36} />
    Kurobako
  </a>
);
