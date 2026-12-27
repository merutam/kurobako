// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { render } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";
import { Arriving } from "./components/arriving";
import { BoxPanel } from "./components/box-panel";
import { KnownBoxes } from "./components/known-boxes";
import { LookPicker } from "./components/look-picker";
import { SendingBar } from "./components/sending-bar";
import { Side } from "./components/side";
import { type SitePanel, SiteTools } from "./components/site-tools";
import { Writer } from "./components/writer";
import { useKeys } from "./hooks/use-keys";
import { useNarrow } from "./hooks/use-narrow";
import { useSending } from "./hooks/use-sending";
import { useUnnamed } from "./hooks/use-unnamed";
import { useWay } from "./hooks/use-way";
import { sitePlaces } from "./lib/site-places";

const go = (box: string) => sitePlaces.go?.(box);

/**
 * The side of the pages that are not a box, and what it opens: they work as a box still without a
 * name, which is asked for when something is sent, and then opened.
 */
export const Home = ({
  locked = false,
}: {
  /** Nothing can be sent before logging in. */
  locked?: boolean;
}) => {
  const narrow = useNarrow();
  const { limits, asking, actions, sentTo } = useUnnamed(locked);
  const [asked, setOver] = useState<SitePanel | "writer" | null>(null);
  const next = useWay();
  const over = next ? null : asked;
  useEffect(() => {
    if (!next) return;
    // The page's own words are the server's, outside of what is drawn here: they wait, hidden.
    const place = document.createElement("div");
    place.className = "arriving";
    document.querySelector(".shell")?.append(place);
    render(<Arriving box={next} />, place);
    return () => {
      render(null, place);
      place.remove();
    };
  }, [next]);
  const arrive = useCallback(async () => {
    const box = await sentTo();
    if (box) go(box);
  }, [sentTo]);
  const { draft, setDraft, send, sending, dock } = useSending({
    box: "",
    actions,
    limits,
    ready: Boolean(actions),
    listens: !over && !asking,
    onWriter: useCallback(() => setOver("writer"), []),
    onSent: arrive,
  });
  useKeys({ o: () => setOver("another") }, !over && !asking);
  const close = () => setOver(null);
  const tools = { places: sitePlaces, onPage: setOver, onOpen: go };
  return (
    <>
      <Side
        home={sitePlaces.home}
        dock={locked ? null : dock}
        onMenu={() => setOver("another")}
        player={
          over !== "writer" && (
            <SendingBar sending={sending} error={draft?.error} onOpen={() => setOver("writer")} />
          )
        }
      >
        <SiteTools {...tools} />
      </Side>
      {over === "another" && (
        <BoxPanel label="Open a box" encrypted onOpen={go} onClose={close}>
          {narrow && <SiteTools {...tools} inMenu />}
        </BoxPanel>
      )}
      {over === "look" && <LookPicker onBack={() => setOver(narrow ? "another" : null)} />}
      {over === "writer" && draft && actions && (
        <Writer
          draft={draft}
          limits={limits}
          sending={sending}
          onSend={send}
          onChange={(next) => {
            setDraft(next);
            if (next) return;
            close();
            // Given up; some of it may have been sent, to a box.
            void arrive();
          }}
          onClose={close}
        />
      )}
      {asking && !next && (
        <BoxPanel
          label="Send to which box?"
          action="Send"
          encrypted
          onOpen={asking.pick}
          onClose={asking.cancel}
        >
          <KnownBoxes places={sitePlaces} onOpen={asking.pick} />
        </BoxPanel>
      )}
    </>
  );
};
