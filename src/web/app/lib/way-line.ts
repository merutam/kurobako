// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { onTheWay } from "./leaving";

/**
 * A thin line at the top while a page that is not a box is on its way (layout.css): the page keeps its
 * words, for who reads on and for bots. Over an open window too, so it is a popover.
 */
export const showWayLine = () => {
  const line = document.createElement("div");
  line.className = "way-line";
  line.popover = "manual";
  onTheWay((way) => {
    line.remove();
    if (!way || way.box) return;
    document.body.append(line);
    line.showPopover?.();
  });
};
