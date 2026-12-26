// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { encode } from "../../client/vendor/uqr.js";
import { copyText } from "../lib/clipboard";
import { Button } from "./button";
import css from "./link-card.module.css";

const drawingOf = (url: string) => {
  const { size, data } = encode(url, { ecc: "M", border: 2 });
  const path = data
    .flatMap((row: boolean[], y: number) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return { size, path };
};

/** A link to give away: its QR code, and its address to copy. */
export const LinkCard = ({ url }: { url: string }) => {
  const [said, setSaid] = useState("Copy link");
  const { size, path } = drawingOf(url);
  return (
    <div class={css.card}>
      <svg
        class={css.code}
        viewBox={`0 0 ${size} ${size}`}
        shape-rendering="crispEdges"
        role="img"
        aria-label="QR code of the link"
      >
        <path d={path} />
      </svg>
      <p class={css.url}>{url}</p>
      <Button
        main
        onClick={async () => setSaid((await copyText(url)) ? "Copied" : "Hold the link to copy it")}
      >
        {said}
      </Button>
    </div>
  );
};
