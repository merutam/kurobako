// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { render } from "preact";
import { Home } from "./home";
import { backCloses } from "./lib/back";
import { followDay } from "./lib/look";

/** Into the page the server made. */
export const drawSide = () => {
  const side = document.getElementById("side") as HTMLElement;
  backCloses();
  followDay();
  render(<Home locked={side.dataset.locked !== undefined} />, side);
};
