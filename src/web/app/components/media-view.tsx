// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kurobako contributors

import { useEffect, useState } from "preact/hooks";
import { formatBytes, formatExpiry } from "../../client/shared/format.js";
import type { Actions } from "../hooks/use-box";
import { useDialog } from "../hooks/use-dialog";
import { useLoaded } from "../hooks/use-loaded";
import { useSwipe } from "../hooks/use-swipe";
import { useTask } from "../hooks/use-task";
import { downloadOf } from "../lib/download";
import type { Abilities, Contents, Item } from "../sources/source";
import { Button } from "./button";
import { Icon } from "./icon";
import { ItemActions } from "./item-actions";
import css from "./media-view.module.css";
import { Panel } from "./panel";

/** Keyed by its item: what one brought is never shown as another's. */
const Media = ({ name, load }: { name: string; load: (() => Promise<Contents>) | null }) => {
  const { value, error } = useLoaded(load);
  const [broken, setBroken] = useState(false);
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
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <p class={css.said} role="status">
      {error ?? (value || !load ? `${name} cannot be shown here.` : "Opening")}
    </p>
  );
};

/**
 * A picture or a video on the whole screen, with nothing else but a few buttons by the thumb. The
 * others of the box are to its sides, in the order of the wall: by arrow, key or finger.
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
  const swipe = useSwipe(go, (way) => Boolean(beside(way)));
  useEffect(() => {
    if (more) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      // Its own keys: they move through the video.
      if (event.target instanceof HTMLVideoElement) return;
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
  const arrow = (way: 1 | -1) =>
    all.length > 1 && (
      <button
        type="button"
        aria-label={way > 0 ? "Next" : "Previous"}
        disabled={!beside(way)}
        onClick={() => go(way)}
      >
        <Icon name={way > 0 ? "next" : "previous"} />
      </button>
    );
  return (
    <>
      <dialog {...dialog} class={css.view} aria-label={name}>
        <div class={css.stage} {...swipe}>
          <Media key={item.id} name={name} load={current ? () => actions.read(item) : null} />
        </div>
        {saving.error && saved === item.id && (
          <p class={css.said} role="alert">
            {saving.error}
          </p>
        )}
        <div class={css.buttons}>
          {arrow(-1)}
          <button type="button" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
          {download?.href ? (
            <a
              href={download.href}
              target="_blank"
              rel="noopener noreferrer"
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
          {arrow(1)}
        </div>
      </dialog>
      {more && (
        <Panel
          label={name}
          onClose={() => setMore(false)}
          foot={
            <Button wide onClick={() => setMore(false)}>
              Back
            </Button>
          }
        >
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
