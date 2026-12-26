// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useState } from "preact/hooks";
import type { Actions } from "../hooks/use-box";
import { useTask } from "../hooks/use-task";
import type { Listing } from "../sources/source";
import { Button } from "./button";
import { LinkCard } from "./link-card";
import { Panel } from "./panel";
import { Segments } from "./segments";
import css from "./share-box.module.css";

const WAYS = [
  ["box", "Read and send"],
  ["view", "View only"],
] as const;

export const ShareBox = ({
  name,
  listing: { url, viewUrl, readOnly, limits },
  shareBox,
  onBack,
}: {
  name: string;
  listing: Listing;
  shareBox: Actions["shareBox"];
  onBack: () => void;
}) => {
  const [way, setWay] = useState<"box" | "view">("box");
  const [view, setView] = useState(viewUrl ?? null);
  const { busy, error, run } = useTask();
  return (
    <Panel
      label={`Share ${name}`}
      onClose={onBack}
      foot={
        <Button wide onClick={onBack}>
          Back
        </Button>
      }
    >
      {!readOnly && (
        <Segments label="What the link allows" options={WAYS} value={way} onChange={setWay} />
      )}
      {way === "box" && !readOnly ? (
        <>
          <p class={css.about}>Whoever opens it can read, send and delete.</p>
          <LinkCard url={url} />
        </>
      ) : (
        <>
          <p class={css.about}>
            Shows what is here and what comes next, for reading only. The box's name is not told.
          </p>
          {view ? (
            <LinkCard url={view} />
          ) : (
            <Button
              main
              wide
              disabled={busy || !limits}
              onClick={() => run(async () => setView(await shareBox()))}
            >
              {busy ? "Making the link" : "Make a view-only link"}
            </Button>
          )}
          {!view && (
            <p class={css.about}>One made before stays as it is now, without what comes next.</p>
          )}
        </>
      )}
      {error && (
        <p class={css.error} role="alert">
          {error}
        </p>
      )}
    </Panel>
  );
};
