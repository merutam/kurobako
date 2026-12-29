// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import css from "./app.module.css";
import { Backup } from "./components/backup";
import { BoxForm } from "./components/box-form";
import { BoxPanel } from "./components/box-panel";
import { BoxSettings } from "./components/box-settings";
import { BoxTools, type Page } from "./components/box-tools";
import { Button } from "./components/button";
import { Clone } from "./components/clone";
import { Editor } from "./components/editor";
import { ItemSheet } from "./components/item-sheet";
import { LookPicker } from "./components/look-picker";
import { MediaView } from "./components/media-view";
import { PlayerBar } from "./components/player";
import { Selection } from "./components/selection";
import { SendingBar } from "./components/sending-bar";
import { ShareBox } from "./components/share-box";
import { Side } from "./components/side";
import { Title } from "./components/title";
import { Visitors } from "./components/visitors";
import { inWallOrder, Wall } from "./components/wall";
import { Writer } from "./components/writer";
import { useBox } from "./hooks/use-box";
import { useCopied } from "./hooks/use-copied";
import { useKeys } from "./hooks/use-keys";
import { useNarrow } from "./hooks/use-narrow";
import { PlayerContext, usePlayer } from "./hooks/use-player";
import { useSending } from "./hooks/use-sending";
import { useTick } from "./hooks/use-tick";
import { show } from "./lib/item";
import { boxTitle, isEncrypted, type Places } from "./lib/places";
import type { SendSettings } from "./lib/send-settings";
import type { Item, Source } from "./sources/source";

/** What is over the wall: one thing at a time. */
type Over =
  | Page
  | "menu"
  | "writer"
  | { item: Item; asSheet?: boolean }
  | { edit: Item; text: string }
  | null;

/** What a reload would lose. An encrypted box is left out, with its draft: its name is its key. */
export type Kept = { box: string | null; text: string };
export type Start = Partial<Kept> & {
  files?: File[];
  /** How `text` and `files` go; otherwise as things do from this device. */
  settings?: SendSettings;
  /** They were sent already, before this was their box: they go by themselves. */
  goes?: boolean;
  /** The ID of an item to show, from a notification. */
  item?: string | null;
};

export const App = ({
  source,
  absent,
  places,
  title,
  start,
  onKeep,
}: {
  /** undefined while it is not known yet; null when there is none. */
  source: Source | null | undefined;
  /** Said when there is none. */
  absent: string;
  places: Places;
  /** Of what is not a box: a view of one. */
  title?: string;
  start?: Start;
  onKeep?: (kept: Kept) => void;
}) => {
  const [box, setBox] = useState(
    () => start?.box ?? (places.go ? null : (places.known()[0] ?? null)),
  );
  const [over, setOver] = useState<Over>(null);
  const { copied, copy: copyOf } = useCopied();
  const narrow = useNarrow();
  const { listing, problem, refresh, actions, abilities } = useBox(source, box);
  useTick(30_000);
  const player = usePlayer(
    box,
    useCallback((item: Item) => (box && isEncrypted(box) ? null : (item.filename ?? null)), [box]),
  );
  const limits = listing?.limits ?? null;
  const writes = Boolean(listing && actions && !listing.readOnly);
  /** The IDs of the items being chosen; null while none are. */
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  const { draft, setDraft, send, sending, dock } = useSending({
    box: box ?? "",
    actions,
    limits,
    first: start,
    ready: writes,
    listens: !over && !chosen,
    onWriter: useCallback(() => setOver("writer"), []),
    // Whatever else was opened meanwhile stays.
    onSent: useCallback((written: boolean) => {
      if (written) setOver((now) => (now === "writer" ? null : now));
    }, []),
  });
  useKeys({ o: () => setOver("another") }, Boolean(box) && !over && !chosen);
  const stopChoosing = useCallback(() => setChosen(null), []);
  useEffect(() => {
    // Of an encrypted box, not even what is being written: the reload would open another box.
    onKeep?.(box && isEncrypted(box) ? { box: null, text: "" } : { box, text: draft?.text ?? "" });
  }, [box, draft, onKeep]);
  /** Once the items are here: what was shared to this box, or the item a notification is about. */
  const started = useRef(false);
  useEffect(() => {
    if (!listing || started.current) return;
    started.current = true;
    const item = start?.item && listing.items.find(({ id }) => id === start.item);
    if (item) setOver({ item });
    else if (start?.files && !start.goes && !listing.readOnly) setOver("writer");
  }, [listing, start]);

  const copy = useCallback(
    async (item: Item, listed: string | null) => {
      const text = listed ?? actions?.read(item).then(({ text = "" }) => text);
      // A refused copy opens the item instead, to be copied by hand.
      if (!text || !(await copyOf(item, text))) setOver({ item });
    },
    [actions, copyOf],
  );

  /** Not inside an assistant, which can do nothing with an encrypted one. */
  const encrypts = Boolean(places.go);
  const openBox = (name: string) => {
    if (places.go) return places.go(name);
    places.remember(name);
    setBox(name);
    setOver(null);
    setChosen(null);
  };

  if (!box) {
    return (
      <main class={css.first}>
        <h1>Which box?</h1>
        <p>
          {absent || "Its name in Kurobako's address: casa for /casa. A new name makes a new box."}
        </p>
        <BoxForm encrypted={encrypts} only={encrypts} onOpen={openBox} />
      </main>
    );
  }
  const name = title ?? boxTitle(box);
  const close = () => setOver(null);
  /** On a phone these come from the menu. */
  const back = () => setOver(narrow ? "menu" : null);
  const items = listing?.items ?? [];
  const chooses = writes && Boolean(limits);
  const choose = (item: Item) =>
    setChosen((before) => {
      const after = new Set(before);
      if (!after.delete(item.id)) after.add(item.id);
      return after;
    });
  const tools = {
    box,
    listing,
    abilities,
    places,
    onPage: setOver,
    onOpen: openBox,
    onRefresh: () => {
      close();
      void refresh();
    },
    onSelect:
      chooses && items.length
        ? () => {
            close();
            setChosen(new Set());
          }
        : null,
  };
  // As it is now; one that is gone stays as it was until it is closed.
  const seen = over && typeof over === "object" && "item" in over ? over.item : null;
  const opened = seen && (listing?.items.find(({ id }) => id === seen.id) ?? seen);
  /** Its actions were asked for, not itself. */
  const asSheet = Boolean(over && typeof over === "object" && "item" in over && over.asSheet);
  /** A picture, or a video that can play here. One that opens once asks first, in the sheet. */
  const fills = (item: Item) =>
    show(item).kind === "image" || (abilities.opens && show(item).kind === "video");
  const heading = (
    <div class="top">
      <Title
        name={name}
        locked={isEncrypted(box)}
        listing={listing}
        coming={source !== null && !problem}
      />
    </div>
  );
  return (
    <div class="shell">
      <div class="side">
        <Side
          home={places.home}
          dock={dock}
          writes={!listing?.readOnly}
          onMenu={() => setOver("menu")}
          player={
            <>
              <PlayerBar player={player} onOpen={(item) => setOver({ item })} />
              {over !== "writer" && (
                <SendingBar
                  sending={sending}
                  error={draft?.error}
                  onOpen={() => setOver("writer")}
                />
              )}
            </>
          }
          instead={
            chosen && chooses && actions ? (
              <Selection
                items={items}
                chosen={items.filter(({ id }) => chosen.has(id))}
                remove={actions.remove}
                onChoose={(some) => setChosen(new Set(some.map(({ id }) => id)))}
                onClose={stopChoosing}
              />
            ) : undefined
          }
        >
          <BoxTools key={box} {...tools} />
        </Side>
      </div>
      {!narrow && heading}
      <main class={`main ${css.items}`}>
        <div>
          {/* A phone scrolls it with the items. */}
          {narrow && heading}
          {listing ? (
            <Wall
              items={listing.items}
              copied={copied}
              read={limits && actions ? actions.read : null}
              near={abilities.near}
              chosen={chooses ? chosen : null}
              onChoose={chooses ? choose : null}
              onCopy={copy}
              onOpen={(item) => setOver({ item })}
              onMore={(item) => setOver({ item, asSheet: true })}
            />
          ) : (
            source !== null && !problem && <p class={css.said}>Opening {name}</p>
          )}
          {source === null && <p class={css.said}>{absent}</p>}
          {problem && (
            <div class={css.said} role="alert">
              <p>{problem.message}</p>
              <Button onClick={refresh}>Try again</Button>
            </div>
          )}
        </div>
      </main>
      {over === "menu" && (
        <BoxPanel label={name} encrypted={encrypts} onOpen={openBox} onClose={close}>
          <BoxTools {...tools} inMenu />
        </BoxPanel>
      )}
      {over === "look" && <LookPicker onBack={back} />}
      {over === "another" && (
        <BoxPanel
          label="Open a box"
          encrypted={encrypts}
          way="menu"
          onOpen={openBox}
          onClose={back}
        />
      )}
      {over === "settings" && limits && <BoxSettings box={box} limits={limits} onBack={back} />}
      {over === "backup" && listing && (
        <Backup listing={listing} restore={abilities.restore} onBack={back} />
      )}
      {over === "log" && listing && actions && (
        <Visitors log={listing.links.log} load={actions.visitors} onBack={back} />
      )}
      {over === "clone" && listing && abilities.clone && (
        <Clone
          clone={abilities.clone}
          limited={listing.items.some((item) => show(item).kind === "once")}
          onOpen={openBox}
          onBack={back}
        />
      )}
      {over === "share" && listing && actions && (
        <ShareBox
          name={name}
          listing={listing}
          shareBox={actions.shareBox}
          views={actions.views}
          onBack={back}
        />
      )}
      {opened && actions && !asSheet && fills(opened) && (
        <MediaView
          item={opened}
          all={inWallOrder(listing?.items ?? [], narrow).filter(fills)}
          current={Boolean(limits)}
          writes={!listing?.readOnly}
          abilities={abilities}
          siteUrl={listing?.url ?? ""}
          actions={actions}
          onGo={(item) => setOver({ item })}
          onClose={close}
        />
      )}
      <div hidden ref={player.place} />
      {opened && actions && (asSheet || !fills(opened)) && (
        <PlayerContext.Provider value={player}>
          <ItemSheet
            key={opened.id}
            item={opened}
            copied={copied === opened.id}
            current={Boolean(limits)}
            writes={!listing?.readOnly}
            abilities={abilities}
            siteUrl={listing?.url ?? ""}
            actions={actions}
            onCopy={copy}
            onEdit={(item, text) => setOver({ edit: item, text })}
            onClose={close}
          />
        </PlayerContext.Provider>
      )}
      {over && typeof over === "object" && "edit" in over && actions && (
        <Editor item={over.edit} text={over.text} edit={actions.edit} onClose={close} />
      )}
      {over === "writer" && draft && actions && (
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
    </div>
  );
};
