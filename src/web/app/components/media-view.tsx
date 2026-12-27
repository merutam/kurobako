// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { formatBytes, formatExpiry } from "../../client/shared/format.js";
import type { Actions } from "../hooks/use-box";
import { useDialog } from "../hooks/use-dialog";
import { useLoaded } from "../hooks/use-loaded";
import { useTask } from "../hooks/use-task";
import { createSkipper } from "../lib/damaged";
import { downloadOf } from "../lib/download";
import type { Gestures } from "../lib/gestures";
import { show } from "../lib/item";
import { newTab } from "../lib/new-tab";
import type { Abilities, Contents, Item } from "../sources/source";
import { Dots } from "./dots";
import { Icon } from "./icon";
import { ItemActions } from "./item-actions";
import css from "./media-view.module.css";
import { Panel } from "./panel";

/** Keyed by its item: what one brought is never shown as another's. */
const Media = ({ name, load }: { name: string; load: (() => Promise<Contents>) | null }) => {
  const { value, error } = useLoaded(load);
  const [broken, setBroken] = useState(false);
  const [skip] = useState(createSkipper);
  if (!broken && value?.image) {
    return (
      <img
        class={css.media}
        src={value.image}
        alt={name}
        draggable={false}
        onError={() => setBroken(true)}
      />
    );
  }
  if (!broken && value?.video) {
    return (
      // biome-ignore lint/a11y/useMediaCaption: whoever sent it sent no captions.
      <video
        class={`${css.media} ${css.video}`}
        src={value.video}
        controls
        autoPlay
        playsInline
        onError={({ currentTarget }) => skip(currentTarget) || setBroken(true)}
      />
    );
  }
  const opening = !error && !value && load;
  return (
    <p class={opening ? `${css.said} ${css.opening}` : css.said} role="status">
      {opening ? "Opening" : (error ?? `${name} cannot be shown here.`)}
    </p>
  );
};

/** What is beside is fetched ahead, up to this size. */
const MAX_AHEAD_BYTES = 10_000_000;

/**
 * A picture or a video on the whole screen, with nothing else but a few buttons by the thumb. The
 * others of the box are to its sides, in the order of the wall: by finger, key or dot.
 */
export const MediaView = ({
  item,
  all,
  current,
  writes,
  abilities,
  siteUrl,
  actions,
  onGo,
  onClose,
}: {
  item: Item;
  /** Every picture and video, as the wall has them. */
  all: Item[];
  /** Whether the server can read, share and delete through here. */
  current: boolean;
  /** false when the box was opened for reading only. */
  writes: boolean;
  abilities: Abilities;
  siteUrl: string;
  actions: Actions;
  onGo: (item: Item) => void;
  onClose: () => void;
}) => {
  const name = item.filename ?? "File";
  const dialog = useDialog(onClose);
  const [more, setMore] = useState(false);
  const saving = useTask();
  /** The ID of the item saved last: an error is about that one only. */
  const [saved, setSaved] = useState<string | null>(null);
  const download = downloadOf(item, abilities, siteUrl);
  const facts = [formatBytes(item.size), item.expiresAt && formatExpiry(item.expiresAt)];

  const at = all.findIndex(({ id }) => id === item.id);
  // One deleted meanwhile has no place any more, so no sides.
  const beside = (way: 1 | -1) => (at < 0 ? undefined : all[at + way]);
  const go = (way: 1 | -1) => {
    const to = beside(way);
    if (to) onGo(to);
  };
  useEffect(() => {
    // Through a connector each one takes its turn: only what is asked for.
    if (!current || !abilities.near) return;
    for (const next of [beside(1), beside(-1)]) {
      if (!next?.mime?.startsWith("image/") || next.size > MAX_AHEAD_BYTES) continue;
      actions.read(next).then(
        ({ image }) => {
          if (image) new Image().src = image;
        },
        () => {},
      );
    }
  }, [item.id]);
  const photo = show(item).kind === "image";
  const stage = useRef<HTMLDivElement>(null);
  const gestures = useRef<Gestures | null>(null);
  const now = useRef({ go, beside, photo });
  now.current = { go, beside, photo };
  useEffect(() => {
    import("../lib/gestures").then(
      ({ mountGestures }) => {
        if (!stage.current) return;
        gestures.current = mountGestures({
          stage: stage.current,
          isPhoto: () => now.current.photo,
          can: (way) => Boolean(now.current.beside(way)),
          go: (way) => now.current.go(way),
        });
      },
      // Without them there are still the dots and the keys.
      () => {},
    );
  }, []);
  useLayoutEffect(() => gestures.current?.reset(), [item.id]);
  // Before the next paint: a second key, right after the first, goes on from there.
  useLayoutEffect(() => {
    if (more) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Its own keys: they move through the video.
      if (event.target instanceof HTMLVideoElement) return;
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "+" || event.key === "=") gestures.current?.zoomBy(1.5);
      if (event.key === "-") gestures.current?.zoomBy(1 / 1.5);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  return (
    <>
      <dialog {...dialog} class={css.view} aria-label={name}>
        <div class={photo ? `${css.stage} ${css.photo}` : css.stage} ref={stage}>
          <Media key={item.id} name={name} load={current ? () => actions.read(item) : null} />
        </div>
        {saving.error && saved === item.id && (
          <p class={css.said} role="alert">
            {saving.error}
          </p>
        )}
        <div class={css.buttons}>
          <button type="button" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
          <div class={css.middle}>
            {all.length > 1 && <Dots item={item} all={all} onGo={onGo} />}
          </div>
          {download?.href ? (
            <a
              href={download.href}
              {...newTab(download.href)}
              aria-label={download.label}
              title={download.label}
            >
              <Icon name="down" />
            </a>
          ) : (
            download?.save && (
              <button
                type="button"
                aria-label="Download"
                disabled={saving.busy}
                onClick={() => {
                  setSaved(item.id);
                  saving.run(download.save);
                }}
              >
                <Icon name="down" />
              </button>
            )
          )}
          <button
            type="button"
            aria-label="More"
            aria-haspopup="dialog"
            onClick={() => setMore(true)}
          >
            <Icon name="more" />
          </button>
        </div>
      </dialog>
      {more && (
        <Panel label={name} onClose={() => setMore(false)} way="back">
          <p class={css.facts}>{facts.filter(Boolean).join(" · ")}</p>
          <ItemActions
            item={item}
            current={current}
            writes={writes}
            abilities={abilities}
            actions={actions}
            onRenamed={() => setMore(false)}
            onRemoved={onClose}
          />
        </Panel>
      )}
    </>
  );
};
