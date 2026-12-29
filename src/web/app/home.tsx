// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useCallback, useState } from "preact/hooks";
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
import { type Turn, useUnnamed } from "./hooks/use-unnamed";
import { sitePlaces } from "./lib/site-places";

export type { Turn };

const go = (box: string) => sitePlaces.go?.(box);

/**
 * The side of the pages that are not a box, and what it opens: they work as a box still without a
 * name, which is asked for when something is sent, and become that box.
 */
export const Home = ({
  locked = false,
  becomes,
}: {
  /** Nothing can be sent before logging in. */
  locked?: boolean;
  becomes: Turn;
}) => {
  const narrow = useNarrow();
  const { limits, asking, leave } = useUnnamed(locked, becomes);
  const [over, setOver] = useState<SitePanel | "writer" | null>(null);
  const { draft, setDraft, send, sending, dock } = useSending({
    box: "",
    actions: null,
    leave,
    limits,
    ready: Boolean(leave),
    listens: !over && !asking,
    onWriter: useCallback(() => setOver("writer"), []),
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
      {over === "writer" && draft && (
        <Writer
          draft={draft}
          limits={limits}
          sending={sending}
          onSend={send}
          onChange={(next) => {
            setDraft(next);
            if (!next) close();
          }}
          onClose={close}
        />
      )}
      {asking && (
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
