// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import { useLoaded } from "../hooks/use-loaded";
import { copyText } from "../lib/clipboard";
import { Button } from "./button";
import css from "./link-card.module.css";

/** What draws the code comes with the first one: it is large, and few open this. */
const drawingOf = async (url: string) => {
  const { encode } = await import("../../client/vendor/uqr.js");
  const { size, data } = encode(url, { ecc: "M", border: 2 });
  const path = data
    .flatMap((row: boolean[], y: number) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return { size, path };
};

/** A link to give away: its QR code, and its address to copy. */
export const LinkCard = ({ url }: { url: string }) => {
  const [said, setSaid] = useState("Copy link");
  const { value: drawing } = useLoaded(() => drawingOf(url));
  return (
    <div class={css.card}>
      <svg
        class={css.code}
        viewBox={drawing && `0 0 ${drawing.size} ${drawing.size}`}
        shape-rendering="crispEdges"
        role="img"
        aria-label="QR code of the link"
      >
        <path d={drawing?.path} />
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
