// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useBox } from "../hooks/use-box";
import { useCopied } from "../hooks/use-copied";
import type { Source } from "../sources/source";
import { ItemSheet } from "./item-sheet";
import { Problem } from "./problem";

const nothing = () => {};

/** The one item a link is to, on its own page. */
export const SharedItem = ({ source, token }: { source: Source; token: string }) => {
  const { listing, problem, actions, abilities } = useBox(source, token);
  const { copied, copy } = useCopied();
  const item = listing?.items[0];
  if (problem) return <Problem>{problem.message}</Problem>;
  if (!item || !actions) return <p>Opening</p>;
  return (
    <ItemSheet
      page
      item={item}
      copied={copied === item.id}
      current
      writes={false}
      abilities={abilities}
      siteUrl={item.url}
      actions={actions}
      onCopy={copy}
      onEdit={nothing}
      onClose={nothing}
    />
  );
};
