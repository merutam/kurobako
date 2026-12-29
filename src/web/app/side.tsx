// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { render } from "preact";
import { Home, type Turn } from "./home";
import { backCloses } from "./lib/back";
import { followDay } from "./lib/look";

/** Into the page the server made. */
export const drawSide = () => {
  const side = document.getElementById("side") as HTMLElement;
  const draw = () =>
    render(<Home locked={side.dataset.locked !== undefined} becomes={becomes} />, side);
  const becomes: Turn = async (chosen) => {
    const { becomeBox } = await import("./here");
    await becomeBox(chosen, {
      styles: side.dataset.boxStyles ?? "",
      leaves: () => render(null, side),
      returns: draw,
    });
  };
  backCloses();
  followDay();
  draw();
};
