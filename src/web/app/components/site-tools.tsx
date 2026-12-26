// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import type { ComponentChildren } from "preact";
import type { Places } from "../lib/places";
import { KnownBoxes } from "./known-boxes";
import { Row, Rows } from "./row";
import { SiteLinks } from "./site-links";

export type SitePanel = "look" | "another";

/**
 * What every page offers besides sending: after its own rows, the theme, the other boxes and the
 * site's pages. In a desktop's side column, and in a phone's menu, which has the form for another
 * box at its foot.
 */
export const SiteTools = ({
  box,
  places,
  inMenu,
  onPage,
  onOpen,
  children,
  more,
}: {
  box?: string;
  places: Places;
  inMenu?: boolean;
  onPage: (page: SitePanel) => void;
  onOpen: (box: string) => void;
  children?: ComponentChildren;
  /** What only this place has, always after what every place has, which so keeps its order. */
  more?: ComponentChildren;
}) => (
  <div>
    <Rows>
      {children}
      <Row icon="look" onClick={() => onPage("look")}>
        Theme
      </Row>
      {!inMenu && (
        <Row icon="box" onClick={() => onPage("another")}>
          Open a box
        </Row>
      )}
      {more}
    </Rows>
    <KnownBoxes box={box} places={places} onOpen={onOpen} />
    {places.home && <SiteLinks home={places.home} />}
  </div>
);
