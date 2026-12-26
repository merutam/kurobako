// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { render } from "preact";
import { Home } from "./home";

/** Into the page the server made. */
export const drawSide = () => {
  const side = document.getElementById("side") as HTMLElement;
  render(<Home locked={side.dataset.locked !== undefined} />, side);
};
