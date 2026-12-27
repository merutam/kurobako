// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

export type FormatLinks = Partial<Record<"JSON" | "Markdown", string>>;

/**
 * Where the same page is for a program, at its end: on every page that has one, so that who visits
 * the site learns its API. A box has them by its name (app/components/title.tsx).
 */
export const Formats = ({ links }: { links: FormatLinks }) => {
  const [first, second] = Object.entries(links);
  if (!first) return null;
  if (!second) return <a href={first[1]}>This page as {first[0]}</a>;
  return (
    <>
      This page as <a href={first[1]}>{first[0]}</a> or <a href={second[1]}>{second[0]}</a>
    </>
  );
};
