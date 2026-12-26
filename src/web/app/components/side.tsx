// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren, ComponentProps } from "preact";
import { useNarrow } from "../hooks/use-narrow";
import { Brand } from "./brand";
import { Dock } from "./dock";

/**
 * What every page has in its .side (layout.css): on a phone the bar at the foot, whose menu has the
 * rest; on a desktop the left column, with all of it.
 */
export const Side = ({
  home,
  dock,
  writes = true,
  onMenu,
  children,
}: {
  /** The site's first page; null where there is none. */
  home: string | null;
  /** null: nothing can be done here, so a phone has no bar. */
  dock: Omit<ComponentProps<typeof Dock>, "onMenu" | "writes"> | null;
  /** false: opened for reading only. */
  writes?: boolean;
  onMenu: () => void;
  children: ComponentChildren;
}) => {
  const narrow = useNarrow();
  if (narrow) return dock && <Dock {...dock} writes={writes} onMenu={onMenu} />;
  return (
    <>
      <Brand href={home} />
      {dock && writes && <Dock {...dock} writes onMenu={null} />}
      {children}
    </>
  );
};
