// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useMemo } from "preact/hooks";
import { ADDRESS } from "../lib/markdown";
import { newTab } from "../lib/new-tab";
import css from "./linked.module.css";

/** A text as it was written, with the addresses in it as links. */
export const Linked = ({
  text,
  links = false,
}: {
  text: string;
  /** Whether they open by themselves; false where a tap does something else (tile.tsx). */
  links?: boolean;
}) => {
  const parts = useMemo(() => {
    const found = [];
    let from = 0;
    for (const { 0: address, index } of text.matchAll(ADDRESS)) {
      found.push(text.slice(from, index));
      found.push(
        links ? (
          <a class={css.link} href={address} {...newTab(address)}>
            {address}
          </a>
        ) : (
          <span class={css.link} data-href={address}>
            {address}
          </span>
        ),
      );
      from = index + address.length;
    }
    return [...found, text.slice(from)];
  }, [text, links]);
  return <>{parts}</>;
};
