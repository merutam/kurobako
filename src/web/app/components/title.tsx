// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { FORMATS } from "../../client/shared/formats.js";
import { useNarrow } from "../hooks/use-narrow";
import { newTab } from "../lib/new-tab";
import type { Listing } from "../sources/source";
import { Icon } from "./icon";
import { Mark } from "./mark";
import css from "./title.module.css";

/**
 * Out of the thumb's reach: nothing here is needed to use a box. Its addresses for a program are, to
 * be learned by whoever visits it (server/components/formats.tsx is the other pages').
 */
export const Title = ({
  name,
  locked,
  listing,
  coming,
}: {
  name: string;
  /** Encrypted. */
  locked: boolean;
  listing: Listing | null;
  /** The listing is on its way, if it is not here. */
  coming: boolean;
}) => {
  const narrow = useNarrow();
  const count = listing?.items.length ?? 0;
  const most = listing?.limits?.items;
  const links = { json: listing?.links.json, md: listing?.links.markdown };
  const about = listing && [
    most && !listing.shared ? `${count} of ${most}` : `${count} ${count === 1 ? "item" : "items"}`,
    count ? "tap one to copy it" : null,
    listing.readOnly && "view only",
    listing.status,
  ];
  return (
    <header class="titled">
      {/* A desktop has it in the side. */}
      {narrow && <Mark size={44} />}
      <div class={css.words}>
        {locked && <Icon name="lock" size={20} />}
        <h1>{name}</h1>
        {about && <p>{about.filter(Boolean).join(", ")}</p>}
        {/* As tall and about as wide as what comes with the items, so that the name does not move. */}
        {!listing && coming && (
          <>
            <p class={css.coming} aria-hidden="true">
              0 of 20, tap one to copy it
            </p>
            <p class={`formats ${css.coming}`} aria-hidden="true">
              {FORMATS.map(
                ([format]) => !(locked && format === "md") && <span key={format}>.{format}</span>,
              )}
            </p>
          </>
        )}
        {listing && (
          <p class="formats">
            {FORMATS.map(([format, title]) => {
              const href = links[format];
              return (
                href && (
                  <a key={format} href={href} title={title} {...newTab(href)}>
                    .{format}
                  </a>
                )
              );
            })}
          </p>
        )}
      </div>
    </header>
  );
};
