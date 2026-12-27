// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import type { Actions } from "../hooks/use-box";
import { useTask } from "../hooks/use-task";
import type { Listing, SharedView } from "../sources/source";
import { Button } from "./button";
import { LinkCard } from "./link-card";
import { Panel } from "./panel";
import { LinkRow, Row, Rows } from "./row";
import { Segments } from "./segments";
import css from "./share-box.module.css";

const WAYS = [
  ["box", "Read and send"],
  ["view", "View only"],
] as const;

const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const madeOn = ({ createdAt }: SharedView) => day.format(new Date(createdAt));
const counted = ({ items }: SharedView) => `${items} ${items === 1 ? "item" : "items"}`;

/**
 * The view-only links of a box. The server keeps them, so each opens here again on any device; the
 * last one made is the one that gets new items.
 */
const ViewLinks = ({
  items,
  current,
  shareBox,
  views: load,
}: {
  /** How many the box has. */
  items: number;
  /** Whether the server can make one through here. */
  current: boolean;
} & Pick<Actions, "shareBox" | "views">) => {
  /** null until they are known. */
  const [views, setViews] = useState<SharedView[] | null>(null);
  /** The address of the one on screen, when it is not the active one. */
  const [chosen, setChosen] = useState<string | null>(null);
  const { busy, error, run } = useTask();
  useEffect(() => {
    void run(async () => {
      try {
        setViews(await load());
      } catch (problem) {
        // One can still be made.
        setViews([]);
        throw problem;
      }
    });
  }, []);
  const make = () =>
    run(async () => {
      const url = await shareBox();
      const made = { url, createdAt: new Date().toISOString(), active: true, items };
      setChosen(null);
      setViews((before) => [made, ...(before ?? []).map((view) => ({ ...view, active: false }))]);
    });
  const shown = views?.find(({ url, active }) => (chosen ? url === chosen : active));
  // One whose items are all gone has nothing to show, and never will.
  const others = views?.filter((view) => view !== shown && (view.active || view.items > 0)) ?? [];
  return (
    <>
      {shown ? (
        <>
          <LinkCard key={shown.url} url={shown.url} />
          <p class={css.about}>
            Made on {madeOn(shown)}. {counted(shown)},{" "}
            {shown.active ? "and what comes next." : "frozen: what came later is not there."}
          </p>
          <Rows>
            <LinkRow icon="out" href={shown.url}>
              See its items
            </LinkRow>
            {shown.active && (
              <Row icon="share" note="freezes this one" disabled={busy || !current} onClick={make}>
                Make another link
              </Row>
            )}
          </Rows>
        </>
      ) : (
        views && (
          <Button main wide disabled={busy || !current} onClick={make}>
            {busy ? "Making the link" : "Make a view-only link"}
          </Button>
        )
      )}
      {others.length > 0 && (
        <section class={css.others} aria-label="Other links">
          <h3>Other links</h3>
          <Rows>
            {others.map((view) => (
              <Row
                key={view.url}
                icon="link"
                note={view.active ? "gets new items" : `${counted(view)}, frozen`}
                onClick={() => setChosen(view.url)}
              >
                {madeOn(view)}
              </Row>
            ))}
          </Rows>
        </section>
      )}
      {error && (
        <p class={css.error} role="alert">
          {error}
        </p>
      )}
    </>
  );
};

export const ShareBox = ({
  name,
  listing: { url, viewUrl, readOnly, limits, items },
  onBack,
  ...links
}: {
  name: string;
  listing: Listing;
  onBack: () => void;
} & Pick<Actions, "shareBox" | "views">) => {
  const [way, setWay] = useState<"box" | "view">("box");
  return (
    <Panel label={`Share ${name}`} onClose={onBack} way="menu">
      {!readOnly && (
        <Segments label="What the link allows" options={WAYS} value={way} onChange={setWay} />
      )}
      {way === "box" && !readOnly ? (
        <>
          <p class={css.about}>Whoever opens it can read, send and delete.</p>
          <LinkCard key={url} url={url} />
        </>
      ) : (
        <>
          <p class={css.about}>For reading only. It does not show the box's name.</p>
          {viewUrl ? (
            <LinkCard url={viewUrl} />
          ) : (
            <ViewLinks items={items.length} current={Boolean(limits)} {...links} />
          )}
        </>
      )}
    </Panel>
  );
};
