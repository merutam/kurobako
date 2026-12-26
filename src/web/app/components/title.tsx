// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useNarrow } from "../hooks/use-narrow";
import type { Listing } from "../sources/source";
import { Icon } from "./icon";
import { Mark } from "./mark";
import css from "./title.module.css";

/** Nothing here is to be pressed: it is out of the thumb's reach. */
export const Title = ({
  name,
  locked,
  listing,
}: {
  name: string;
  /** Encrypted. */
  locked: boolean;
  listing: Listing | null;
}) => {
  const narrow = useNarrow();
  const count = listing?.items.length ?? 0;
  const most = listing?.limits?.items;
  const about = listing && [
    most && !listing.shared ? `${count} of ${most}` : `${count} ${count === 1 ? "item" : "items"}`,
    count ? "tap one to copy it" : null,
    listing.readOnly && "view only",
    listing.status,
  ];
  return (
    <header class={css.title}>
      {/* A desktop has it in the side. */}
      {narrow && <Mark size={44} />}
      <div class={css.words}>
        {locked && <Icon name="lock" size={20} />}
        <h1>{name}</h1>
        {about && <p>{about.filter(Boolean).join(", ")}</p>}
      </div>
    </header>
  );
};
