// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

// The app as a page inside Claude (an artifact). ops/build-claude.ts builds it.
import { render } from "preact";
import "../tokens.css";
import "../layout.css";
import { App, type Kept } from "../app";
import { applyLook, currentLook, followDay } from "../lib/look";
import { devicePlaces } from "../lib/places";
import { claudeSource } from "../sources/claude";
import type { Source } from "../sources/source";

applyLook(currentLook());
followDay();
const root = document.getElementById("app") as HTMLElement;
let kept: Kept | null = null;

const start = (saved: unknown) => {
  const { claude } = window;
  const draw = (source: Source | null | undefined) =>
    render(
      <App
        source={source}
        absent="Open this page in Claude, signed in, to see your boxes."
        places={devicePlaces}
        start={(saved ?? {}) as Partial<Kept>}
        onKeep={keep}
      />,
      root,
    );
  draw(claude ? undefined : null);
  claude?.use("mcp").then(
    (mcp) => draw(mcp && claudeSource(mcp)),
    () => draw(null),
  );
};
const keep = (state: Kept) => {
  kept = state;
};

// A new version reloads the open page: what was being written comes back.
const hot = window.claude?.hot;
hot?.snapshot(() => kept);
if (hot?.ready) hot.ready(start);
else start(hot?.data);
